// All business dates use Africa/Douala, independent of browser/server timezone.
export const MONTHLY_CYCLE_DAYS = 30;
export const ANNUAL_CYCLE_DAYS = 365;
const DAY_MS = 86400000;
const cents = n => Math.round(Number(n || 0) * 100);
export function businessDateKey(value = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Douala', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(value));
  const get = type => parts.find(p => p.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export const toDateKey = businessDateKey;
export function formatBusinessDate(value, options = {}) {
  if (!value) return '—';
  return new Date(`${businessDateKey(value)}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'Africa/Douala', ...options });
}
const dayMs = value => Date.parse(`${businessDateKey(value)}T00:00:00Z`);
const addDays = (value, days) => new Date(dayMs(value) + days * DAY_MS).toISOString().slice(0, 10);
export const cycleStartDate = (start, index, days = MONTHLY_CYCLE_DAYS) => new Date(`${addDays(start, index * days)}T00:00:00Z`);
export const cycleEndDate = (start, index, days = MONTHLY_CYCLE_DAYS) => cycleStartDate(start, index + 1, days);

/** Fixed cycles anchored on the first actual payment. Receipts settle oldest
 * periods first, then advances. A subscription expires at J+30 unless the next
 * period is paid; partial payment does not extend coverage. Unpaid periods remain
 * due until settled. No historical row/cycle_start is moved or rewritten.
 * Integer cents avoid rounding drift. Payments without legacy cycle_start count.
 */
export function subscriptionStatus(subscription, payments = [], now = new Date()) {
  const today = businessDateKey(now);
  const price = cents(subscription.monthly_price);
  const once = subscription.payment_type === 'cash_once';
  const days = subscription.payment_type === 'cash_year' ? ANNUAL_CYCLE_DAYS : MONTHLY_CYCLE_DAYS;
  const rows = payments.filter(p => Number.isFinite(Number(p.amount)) && Number(p.amount) > 0)
    .map(p => ({ ...p, date: p.payment_date || businessDateKey(p.paid_at || p.cycle_start || subscription.subscription_start) }))
    .filter(p => p.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const totalPaid = rows.reduce((n, p) => n + cents(p.amount), 0);
  const firstPaymentDate = rows[0]?.date || null;
  const scheduled = !firstPaymentDate && subscription.subscription_start > today;
  const base = { firstPaymentDate, totalPaid: totalPaid / 100, scheduled, priceMissing: price <= 0, cycleDays: once ? null : days };
  if (once) {
    const full = price > 0 && totalPaid >= price;
    return { ...base, status: full ? 'paid' : totalPaid > 0 ? 'partial' : 'due', paidAmount: totalPaid / 100,
      reste: Math.max(0, price - totalPaid) / 100, totalDue: scheduled ? 0 : Math.max(0, price - totalPaid) / 100,
      overdueAmount: 0, unpaidCycles: full ? 0 : 1, cycleStart: null, cycleEnd: null, expiresAt: null,
      recentCycles: [], credit: Math.max(0, totalPaid - price) / 100 };
  }
  const anchor = firstPaymentDate || subscription.subscription_start;
  // Cancellation freezes outstanding periods at the cancellation date. Historical
  // receipts remain in revenue; reactivation resumes the original fixed cadence.
  const asOf = subscription.cancelled_at && businessDateKey(subscription.cancelled_at) < today ? businessDateKey(subscription.cancelled_at) : today;
  const maxCycleIndex = firstPaymentDate ? Math.max(0, Math.floor((dayMs(asOf) - dayMs(anchor)) / DAY_MS / days)) : 0;
  const fullCycles = price > 0 ? Math.floor(totalPaid / price) : 0;
  const paidThrough = firstPaymentDate && price > 0 ? addDays(anchor, fullCycles * days) : null;
  const covered = !!firstPaymentDate && price > 0 && fullCycles > maxCycleIndex;
  // At the first renewal date, the unpaid new cycle is immediately expired.
  let status = covered ? 'paid' : firstPaymentDate && maxCycleIndex > 0 ? 'overdue' : totalPaid > 0 ? 'partial' : 'due';
  const cycleIndex = covered ? maxCycleIndex : Math.min(fullCycles, maxCycleIndex);
  const cycleStart = addDays(anchor, cycleIndex * days);
  const cycleEnd = addDays(anchor, (cycleIndex + 1) * days);
  const paidAmount = price > 0 ? Math.min(price, Math.max(0, totalPaid - cycleIndex * price)) : totalPaid;
  const reste = covered ? 0 : Math.max(0, price - paidAmount);
  const totalDue = scheduled ? 0 : Math.max(0, (maxCycleIndex + 1) * price - totalPaid);
  // For a partial first period, J+30 remains the first expiration date.
  let expiresAt = firstPaymentDate ? addDays(anchor, Math.max(1, fullCycles) * days) : null;
  if (!firstPaymentDate && subscription.payment_type === 'cash_year' && subscription.subscription_end && subscription.subscription_end <= today) {
    status = 'overdue'; expiresAt = subscription.subscription_end;
  }
  const recentCycles = [];
  const lastIndex = Math.max(maxCycleIndex, fullCycles - 1);
  // Always include the oldest unpaid cycle, even after a long arrears interval.
  const indexes = new Set([cycleIndex]);
  for (let i = Math.max(0, lastIndex - 4); i <= lastIndex; i++) indexes.add(i);
  for (const i of [...indexes].sort((a, b) => b - a)) {
    const paid = price > 0 ? Math.min(price, Math.max(0, totalPaid - i * price)) : 0;
    const full = price > 0 && paid >= price;
    recentCycles.push({ index: i, cycleStart: addDays(anchor, i * days), cycleEnd: addDays(anchor, (i + 1) * days),
      paid: paid / 100, full, partial: paid > 0 && !full, isCurrent: i === maxCycleIndex,
      status: full ? 'paid' : maxCycleIndex > 0 && i <= maxCycleIndex ? 'overdue' : paid > 0 ? 'partial' : 'due' });
  }
  return { ...base, status, cycleIndex, maxCycleIndex, cycleStart, cycleEnd, expiresAt, paidThrough,
    paidAmount: paidAmount / 100, reste: reste / 100, totalDue: totalDue / 100,
    overdueAmount: Math.max(0, maxCycleIndex * price - totalPaid) / 100,
    unpaidCycles: Math.max(0, maxCycleIndex + 1 - fullCycles),
    credit: Math.max(0, totalPaid - (maxCycleIndex + 1) * price) / 100, recentCycles };
}
export function computeCycleStatus(start, price, payments, now = new Date(), days = MONTHLY_CYCLE_DAYS) {
  return subscriptionStatus({ subscription_start: start, monthly_price: price, payment_type: days === ANNUAL_CYCLE_DAYS ? 'cash_year' : 'monthly' }, payments, now);
}
export function getRecentCycles(start, price, payments, count = 6, now = new Date(), days = MONTHLY_CYCLE_DAYS) {
  return computeCycleStatus(start, price, payments, now, days).recentCycles.slice(0, count);
}
export function applyFirstCycleDeadline(cycle, end, now = new Date()) {
  if (!end || cycle.firstPaymentDate || cycle.status === 'paid') return cycle;
  return end <= businessDateKey(now) ? { ...cycle, status: 'overdue', expiresAt: end } : cycle;
}
