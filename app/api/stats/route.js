import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    const [{ count: totalClients }] = await sql`SELECT COUNT(*) AS count FROM clients`;
    const [{ count: totalChatbots }] = await sql`
      SELECT COUNT(*) AS count FROM chatbots
      WHERE subscription_end IS NULL OR subscription_end >= CURRENT_DATE
    `;
    const [{ count: cashFixedCount }] = await sql`
      SELECT COUNT(*) AS count FROM chatbots
      WHERE payment_type IN ('cash_once', 'cash_year')
        AND (subscription_end IS NULL OR subscription_end >= CURRENT_DATE)
    `;
    const [{ count: paidThisMonth }] = await sql`
      SELECT COUNT(*) AS count FROM chatbots cb
      WHERE cb.payment_type = 'monthly'
        AND (cb.subscription_end IS NULL OR cb.subscription_end >= CURRENT_DATE)
        AND COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) >= cb.monthly_price
    `;

    const pendingList = await sql`
      SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.url,
        cb.subscription_start, cb.subscription_end, cb.monthly_price,
        cl.id AS client_id, cl.name AS client_name, cl.phone AS client_phone,
        COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) AS paid_amount
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE (cb.subscription_end IS NULL OR cb.subscription_end >= CURRENT_DATE)
        AND cb.payment_type = 'monthly'
        AND COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) < cb.monthly_price
      ORDER BY cl.name, cb.name
    `;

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
