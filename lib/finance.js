import { businessDateKey } from './billing.js';

const round = n => Math.round((n + Number.EPSILON) * 100) / 100;
const sum = rows => round(rows.reduce((total, row) => total + Number(row.amount), 0));

/** Cash receipts, never the legacy billing year/month. Cancelled subscriptions
 * still contribute their historical receipts. No forecast is counted as revenue. */
export function computeFinancials(subscriptions, payments, now = new Date(), filters = {}) {
  const today = businessDateKey(now);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const byId = new Map(subscriptions.map(s => [String(s.id), s]));
  const receipts = payments.filter(p => Number.isFinite(Number(p.amount)) && Number(p.amount) > 0)
    .map(p => ({ ...p, amount: Number(p.amount), date: p.payment_date || businessDateKey(p.paid_at), subscription: byId.get(String(p.chatbot_id)) }))
    .filter(p => p.subscription && p.date <= today);
  const start = filters.start || `${year}-${String(month).padStart(2, '0')}-01`;
  const end = filters.end || today;
  const matches = s => (!filters.category || s.category === filters.category)
    && (!filters.payment_type || s.payment_type === filters.payment_type)
    && (!filters.client_id || String(s.client_id) === String(filters.client_id));
  const matchingReceipts = receipts.filter(p => matches(p.subscription));
  const selected = matchingReceipts.filter(p => p.date >= start && p.date <= end);
  const split = (key, labels = {}) => {
    const buckets = new Map();
    for (const p of selected) {
      const id = String(p.subscription[key]);
      const entry = buckets.get(id) || { id, label: labels[id] || (key === 'client_id' ? p.subscription.client_name : id), amount: 0, count: 0 };
      entry.amount = round(entry.amount + p.amount); entry.count++;
      buckets.set(id, entry);
    }
    return [...buckets.values()].sort((a, b) => b.amount - a.amount);
  };
  const revenueByMonth = [];
  for (let offset = 11; offset >= 0; offset--) {
    const d = new Date(Date.UTC(year, month - 1 - offset, 1));
    const prefix = d.toISOString().slice(0, 7);
    const rows = matchingReceipts.filter(p => p.date.startsWith(prefix));
    revenueByMonth.push({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, revenue: sum(rows), paid_count: rows.length });
  }
  const active = subscriptions.filter(s => !s.cancelled_at && matches(s));
  return {
    revenueTotal: sum(matchingReceipts),
    revenueToday: sum(matchingReceipts.filter(p => p.date === today)),
    revenueThisMonth: sum(matchingReceipts.filter(p => p.date.startsWith(today.slice(0, 7)))),
    revenueThisYear: sum(matchingReceipts.filter(p => p.date.startsWith(String(year)))),
    revenueByMonth, currentYear: year, currentMonth: month,
    period: { start, end, revenue: sum(selected), paymentCount: selected.length, clientCount: new Set(selected.map(p => p.subscription.client_id)).size },
    revenueByCategory: split('category', { chatbot: 'Chatbots', application: 'Applications' }),
    revenueByType: split('payment_type', { monthly: 'Mensuel', cash_year: 'Annuel', cash_once: 'Paiement unique' }),
    revenueByClient: split('client_id'),
    // Commercial run rates, deliberately separated from actual receipts.
    monthlyRecurringRevenue: round(active.filter(s => s.payment_type === 'monthly').reduce((n, s) => n + Number(s.monthly_price || 0), 0)),
    annualRecurringRevenue: round(active.filter(s => s.payment_type === 'cash_year').reduce((n, s) => n + Number(s.monthly_price || 0), 0)),
    receipts: selected.map(p => ({ id: `${p.source}-${p.id}`, date: p.date, amount: p.amount, description: p.description,
      client_id: p.subscription.client_id, client_name: p.subscription.client_name, subscription_name: p.subscription.name,
      category: p.subscription.category, payment_type: p.subscription.payment_type })).sort((a, b) => b.date.localeCompare(a.date)),
  };
}
