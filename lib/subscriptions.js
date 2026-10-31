import { sql, ensureTables } from './db.js';
import { subscriptionStatus, businessDateKey } from './billing.js';

// Every screen and reminder reads the same snapshot. No writes or implicit DDL.
export async function loadSubscriptions(now = new Date()) {
  await ensureTables();
  const [data] = await sql`
    SELECT
      COALESCE((SELECT json_agg(s) FROM (
        SELECT cb.id, cb.client_id, cb.name, cb.url, cb.github_url, cb.category,
          cb.monthly_price, cb.payment_type, cb.cancelled_at, cb.created_at, cb.updated_at,
          to_char(cb.subscription_start, 'YYYY-MM-DD') AS subscription_start,
          to_char(cb.subscription_end, 'YYYY-MM-DD') AS subscription_end,
          cl.name AS client_name, cl.phone AS client_phone
        FROM chatbots cb JOIN clients cl ON cl.id = cb.client_id ORDER BY cl.name, cb.name
      ) s), '[]'::json) AS subscriptions,
      COALESCE((SELECT json_agg(p) FROM (
        SELECT id, chatbot_id, amount, description, paid_at,
          to_char(paid_at AT TIME ZONE 'Africa/Douala', 'YYYY-MM-DD') AS payment_date,
          to_char(cycle_start, 'YYYY-MM-DD') AS cycle_start, 'monthly' AS source
        FROM payments
        UNION ALL
        SELECT id, chatbot_id, amount, description, paid_at::timestamptz,
          to_char(paid_at, 'YYYY-MM-DD'), to_char(cycle_start, 'YYYY-MM-DD'), 'cash'
        FROM cash_payments
      ) p), '[]'::json) AS receipts
  `;
  const payments = data.receipts;
  const grouped = new Map();
  for (const payment of payments) {
    const key = String(payment.chatbot_id);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(payment);
  }
  const subscriptions = data.subscriptions.map(cb => {
    const all = grouped.get(String(cb.id)) || [];
    return { ...cb, payments: all.filter(p => p.source === 'monthly'), cash_payments: all.filter(p => p.source === 'cash'),
      cash_paid_amount: all.filter(p => p.source === 'cash' && p.payment_date <= businessDateKey(now)).reduce((n, p) => n + Number(p.amount), 0),
      cycle: subscriptionStatus(cb, all, now) };
  });
  return { subscriptions, payments };
}

export function pendingSubscriptions(subscriptions) {
  return subscriptions.filter(s => !s.cancelled_at && !s.cycle.scheduled && s.cycle.status !== 'paid')
    .map(s => ({ ...s, chatbot_id: s.id, chatbot_name: s.name, cycle_status: s.cycle.status,
      paid_amount: s.cycle.paidAmount, reste: s.cycle.reste, total_due: s.cycle.totalDue,
      cycle_start: s.cycle.cycleStart, cycle_end: s.cycle.expiresAt }))
    .sort((a, b) => Number(b.cycle_status === 'overdue') - Number(a.cycle_status === 'overdue') || (a.cycle_end || '').localeCompare(b.cycle_end || ''));
}

export function upcomingSubscriptions(subscriptions, now = new Date()) {
  const today = businessDateKey(now);
  return subscriptions.filter(s => !s.cancelled_at && s.cycle.status === 'paid' && s.cycle.expiresAt)
    .map(s => ({ ...s, days: Math.round((Date.parse(s.cycle.expiresAt) - Date.parse(today)) / 86400000) }))
    .filter(s => s.days > 0 && s.days <= 7).sort((a, b) => a.days - b.days);
}
