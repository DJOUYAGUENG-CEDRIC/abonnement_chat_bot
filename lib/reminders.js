import { sql } from '@/lib/db';
import { computeCycleStatus, applyFirstCycleDeadline, toDateKey, ANNUAL_CYCLE_DAYS } from '@/lib/billing';

/** Every subscription that isn't fully paid — the exact same set shown in the
 *  dashboard's "À régler" list — so the bell/email reminders are never a subset
 *  of what the dashboard already flags. Driven entirely by the rolling billing
 *  cycle (monthly: 30-day, cash_year: 365-day), never by the legacy, manually-
 *  edited subscription_end field, which isn't kept in sync with actual payments.
 *  cash_once has no cycle/deadline, so it's reported as a plain unpaid balance. */
export async function collectReminders() {
  const now = new Date();

  const monthlyBots = await sql`
    SELECT cb.id AS chatbot_id, cb.name AS chatbot_name,
      to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start, cb.monthly_price,
      cl.id AS client_id, cl.name AS client_name
    FROM chatbots cb JOIN clients cl ON cl.id = cb.client_id
    WHERE cb.payment_type = 'monthly' AND cb.cancelled_at IS NULL
  `;
  const monthlyIds = monthlyBots.map(cb => cb.chatbot_id);
  const monthlyPayments = monthlyIds.length > 0 ? await sql`
    SELECT chatbot_id, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
    FROM payments WHERE chatbot_id = ANY(${monthlyIds})
  ` : [];
  const paymentsByBot = {};
  for (const p of monthlyPayments) { (paymentsByBot[p.chatbot_id] ??= []).push(p); }

  const yearlyBots = await sql`
    SELECT cb.id AS chatbot_id, cb.name AS chatbot_name,
      to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start, cb.monthly_price,
      to_char(cb.subscription_end,'YYYY-MM-DD') AS subscription_end,
      cl.id AS client_id, cl.name AS client_name
    FROM chatbots cb JOIN clients cl ON cl.id = cb.client_id
    WHERE cb.payment_type = 'cash_year' AND cb.cancelled_at IS NULL
  `;
  const yearlyIds = yearlyBots.map(cb => cb.chatbot_id);
  const yearlyPayments = yearlyIds.length > 0 ? await sql`
    SELECT chatbot_id, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
    FROM cash_payments WHERE chatbot_id = ANY(${yearlyIds})
  ` : [];
  const yearlyPaymentsByBot = {};
  for (const p of yearlyPayments) { (yearlyPaymentsByBot[p.chatbot_id] ??= []).push(p); }

  const cashOnceBots = await sql`
    SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.monthly_price,
      cl.id AS client_id, cl.name AS client_name
    FROM chatbots cb JOIN clients cl ON cl.id = cb.client_id
    WHERE cb.payment_type = 'cash_once' AND cb.cancelled_at IS NULL
  `;
  const cashOnceIds = cashOnceBots.map(cb => cb.chatbot_id);
  const cashOncePays = cashOnceIds.length > 0 ? await sql`
    SELECT chatbot_id, amount FROM cash_payments WHERE chatbot_id = ANY(${cashOnceIds})
  ` : [];
  const cashOncePaidByBot = {};
  for (const p of cashOncePays) cashOncePaidByBot[p.chatbot_id] = (cashOncePaidByBot[p.chatbot_id] || 0) + Number(p.amount);

  const items = [];
  const considerCyclable = (bots, paymentsMap, cycleDays, honorFirstDeadline = false) => {
    for (const cb of bots) {
      let cycle = computeCycleStatus(cb.subscription_start, cb.monthly_price, paymentsMap[cb.chatbot_id] || [], now, cycleDays);
      if (honorFirstDeadline) cycle = applyFirstCycleDeadline(cycle, cb.subscription_end, now);
      if (cycle.status === 'paid') continue;
      const daysToEnd = Math.round((cycle.cycleEnd - now) / 86400000);
      items.push({
        chatbot_id: cb.chatbot_id, chatbot_name: cb.chatbot_name, client_id: cb.client_id, client_name: cb.client_name,
        cycle_start: toDateKey(cycle.cycleStart), cycle_end: toDateKey(cycle.cycleEnd),
        days: daysToEnd, notif_type: cycle.status === 'overdue' ? 'expired' : 'expiring_soon',
        status: cycle.status === 'overdue' ? 'expired' : 'soon',
      });
    }
  };
  considerCyclable(monthlyBots, paymentsByBot, undefined);
  considerCyclable(yearlyBots, yearlyPaymentsByBot, ANNUAL_CYCLE_DAYS, true);

  for (const cb of cashOnceBots) {
    const price = Number(cb.monthly_price) || 0;
    const paid = cashOncePaidByBot[cb.chatbot_id] || 0;
    const full = price > 0 ? paid >= price : paid > 0;
    if (full) continue;
    items.push({
      chatbot_id: cb.chatbot_id, chatbot_name: cb.chatbot_name, client_id: cb.client_id, client_name: cb.client_name,
      cycle_start: null, cycle_end: null, days: null, notif_type: 'unpaid_balance', status: 'unpaid',
    });
  }

  const RANK = { expired: 0, unpaid: 1, soon: 2 };
  return items.sort((a, b) => {
    const diff = RANK[a.status] - RANK[b.status];
    return diff !== 0 ? diff : (a.days ?? 0) - (b.days ?? 0);
  });
}
