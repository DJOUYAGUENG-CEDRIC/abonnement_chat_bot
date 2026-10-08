import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { computeCycleStatus, applyFirstCycleDeadline, toDateKey, ANNUAL_CYCLE_DAYS } from '@/lib/billing';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    // Every chatbot row is an active engagement until it's deleted — subscription_end is a
    // legacy, manually-edited field that isn't kept in sync with billing and must never be
    // used to decide whether a subscription still counts as active. A cancelled subscription
    // (client stopped paying, admin cancelled it) is excluded from every count and reminder
    // below, but its record and payment history are kept, not deleted.
    const [{ count: totalClients }] = await sql`SELECT COUNT(*) AS count FROM clients`;
    const [{ count: totalChatbots }] = await sql`SELECT COUNT(*) AS count FROM chatbots WHERE cancelled_at IS NULL`;
    const [{ count: cashFixedCount }] = await sql`
      SELECT COUNT(*) AS count FROM chatbots WHERE payment_type IN ('cash_once', 'cash_year') AND cancelled_at IS NULL
    `;

    const monthlyBots = await sql`
      SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.url, cb.monthly_price,
        to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start,
        cl.id AS client_id, cl.name AS client_name, cl.phone AS client_phone
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.payment_type = 'monthly' AND cb.cancelled_at IS NULL
      ORDER BY cl.name, cb.name
    `;
    const monthlyIds = monthlyBots.map(cb => cb.chatbot_id);
    const cyclePayments = monthlyIds.length > 0 ? await sql`
      SELECT chatbot_id, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
      FROM payments WHERE chatbot_id = ANY(${monthlyIds})
    ` : [];
    const paymentsByBot = {};
    for (const p of cyclePayments) { (paymentsByBot[p.chatbot_id] ??= []).push(p); }

    let paidThisMonth = 0;
    const pendingList = [];
    for (const cb of monthlyBots) {
      const cycle = computeCycleStatus(cb.subscription_start, cb.monthly_price, paymentsByBot[cb.chatbot_id] || []);
      if (cycle.status === 'paid') { paidThisMonth++; continue; }
      pendingList.push({
        ...cb, payment_type: 'monthly', paid_amount: cycle.paidAmount, cycle_status: cycle.status,
        cycle_start: toDateKey(cycle.cycleStart), cycle_end: toDateKey(cycle.cycleEnd),
        reste: cycle.reste,
      });
    }

    const cashOnceBots = await sql`
      SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.url, cb.monthly_price, cb.payment_type,
        to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start,
        cl.id AS client_id, cl.name AS client_name, cl.phone AS client_phone
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.payment_type = 'cash_once' AND cb.cancelled_at IS NULL
      ORDER BY cl.name, cb.name
    `;
    const cashOnceIds = cashOnceBots.map(cb => cb.chatbot_id);
    const cashOncePays = cashOnceIds.length > 0 ? await sql`
      SELECT chatbot_id, amount FROM cash_payments WHERE chatbot_id = ANY(${cashOnceIds})
    ` : [];
    const cashOncePaidByBot = {};
    for (const p of cashOncePays) cashOncePaidByBot[p.chatbot_id] = (cashOncePaidByBot[p.chatbot_id] || 0) + Number(p.amount);

    for (const cb of cashOnceBots) {
      const price = Number(cb.monthly_price) || 0;
      const paid = cashOncePaidByBot[cb.chatbot_id] || 0;
      const full = price > 0 ? paid >= price : paid > 0;
      if (full) continue;
      pendingList.push({
        ...cb, paid_amount: paid, cycle_status: paid > 0 ? 'partial' : 'due', reste: Math.max(price - paid, 0),
      });
    }

    // cash_year subscriptions bill on the same rolling-cycle engine as monthly ones,
    // just with a 365-day period instead of 30 — so a renewal is required (and reminders
    // fire again) once the current annual cycle lapses, instead of staying "paid" forever
    // just because the client paid once in the past.
    const yearlyBots = await sql`
      SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.url, cb.monthly_price, cb.payment_type,
        to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start,
        to_char(cb.subscription_end,'YYYY-MM-DD') AS subscription_end,
        cl.id AS client_id, cl.name AS client_name, cl.phone AS client_phone
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.payment_type = 'cash_year' AND cb.cancelled_at IS NULL
      ORDER BY cl.name, cb.name
    `;
    const yearlyIds = yearlyBots.map(cb => cb.chatbot_id);
    const yearlyPays = yearlyIds.length > 0 ? await sql`
      SELECT chatbot_id, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
      FROM cash_payments WHERE chatbot_id = ANY(${yearlyIds})
    ` : [];
    const yearlyPaymentsByBot = {};
    for (const p of yearlyPays) { (yearlyPaymentsByBot[p.chatbot_id] ??= []).push(p); }

    for (const cb of yearlyBots) {
      const cycle = applyFirstCycleDeadline(
        computeCycleStatus(cb.subscription_start, cb.monthly_price, yearlyPaymentsByBot[cb.chatbot_id] || [], now, ANNUAL_CYCLE_DAYS),
        cb.subscription_end
      );
      if (cycle.status === 'paid') continue;
      pendingList.push({
        ...cb, paid_amount: cycle.paidAmount, cycle_status: cycle.status,
        cycle_start: toDateKey(cycle.cycleStart), cycle_end: toDateKey(cycle.cycleEnd),
        reste: cycle.reste,
      });
    }

    // Surface the most urgent items first: expired/overdue subscriptions must never
    // get buried under merely-not-yet-due ones in the dashboard reminder list.
    const STATUS_PRIORITY = { overdue: 0, partial: 1, due: 2 };
    pendingList.sort((a, b) => {
      const pa = STATUS_PRIORITY[a.cycle_status] ?? 3;
      const pb = STATUS_PRIORITY[b.cycle_status] ?? 3;
      if (pa !== pb) return pa - pb;
      return (a.cycle_end || '').localeCompare(b.cycle_end || '');
    });
    const overdueCount = pendingList.filter(i => i.cycle_status === 'overdue').length;

    const [{ total: totalPayments }] = await sql`SELECT COALESCE(SUM(amount),0) AS total FROM payments`;
    const [{ total: totalCash }] = await sql`SELECT COALESCE(SUM(amount),0) AS total FROM cash_payments`;
    const revenueTotal = Number(totalPayments) + Number(totalCash);

    const [{ total: curPayments }] = await sql`SELECT COALESCE(SUM(amount),0) AS total FROM payments WHERE year=${year} AND month=${month}`;
    const [{ total: curCash }] = await sql`
      SELECT COALESCE(SUM(amount),0) AS total FROM cash_payments
      WHERE EXTRACT(YEAR FROM paid_at)=${year} AND EXTRACT(MONTH FROM paid_at)=${month}
    `;
    const revenueThisMonth = Number(curPayments) + Number(curCash);

    const minYM = year * 12 + month - 11;
    const mpay = await sql`
      SELECT year, month, COALESCE(SUM(amount),0) AS revenue
      FROM payments WHERE amount>0 AND (year*12+month)>=${minYM}
      GROUP BY year, month
    `;
    const mcash = await sql`
      SELECT EXTRACT(YEAR FROM paid_at)::int AS year, EXTRACT(MONTH FROM paid_at)::int AS month,
             COALESCE(SUM(amount),0) AS revenue
      FROM cash_payments
      WHERE (EXTRACT(YEAR FROM paid_at)::int*12+EXTRACT(MONTH FROM paid_at)::int)>=${minYM}
      GROUP BY 1,2
    `;
    const mpaid = await sql`
      SELECT year, month, COUNT(DISTINCT chatbot_id)::int AS paid_count
      FROM payments WHERE (year*12+month)>=${minYM}
      GROUP BY year, month
    `;

    const map = {};
    for (let i = 11; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      const y = d.getFullYear(), m = d.getMonth() + 1;
      map[`${y}-${m}`] = { year: y, month: m, revenue: 0, paid_count: 0 };
    }
    for (const r of [...mpay, ...mcash]) {
      const k = `${r.year}-${r.month}`;
      if (map[k]) map[k].revenue += Number(r.revenue);
    }
    for (const r of mpaid) {
      const k = `${r.year}-${r.month}`;
      if (map[k]) map[k].paid_count = Number(r.paid_count);
    }
    const revenueByMonth = Object.values(map).sort((a,b) => (a.year*12+a.month)-(b.year*12+b.month));

    return Response.json({
      totalClients: Number(totalClients),
      totalChatbots: Number(totalChatbots),
      cashFixedCount: Number(cashFixedCount),
      paidThisMonth: Number(paidThisMonth),
      pendingCount: pendingList.length,
      overdueCount,
      pendingList,
      revenueTotal,
      revenueThisMonth,
      revenueByMonth,
      currentYear: year,
      currentMonth: month,
    });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
