// All date math here is done in pure UTC-day space, deliberately decoupled from
// the server's local timezone (dev machine and production can run in different
// zones — e.g. Vercel runs in UTC). Never mix in `new Date(x)` / `toISOString()`
// on values that came from a DB driver's local-timezone date parsing; always
// go through parseDateInput() first.

const DAY_MS = 86400000;

/** Rolling cycle length (days) per payment type. Both monthly and cash_year
 *  subscriptions are billed on the same rolling-cycle engine, anchored on
 *  each chatbot's own subscription_start — only the period length differs. */
export const MONTHLY_CYCLE_DAYS = 30;
export const ANNUAL_CYCLE_DAYS = 365;

/** Parse any date-ish input (Date object, 'YYYY-MM-DD' string, or full ISO string)
 *  into a UTC-midnight timestamp (ms since epoch) representing that calendar day. */
function parseDateInput(d) {
  if (typeof d === 'string') {
    const m = d.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  }
  if (d instanceof Date) {
    // DB drivers commonly parse SQL DATE columns using local-timezone midnight;
    // local getters recover the calendar day that was actually intended.
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const dt = new Date(d);
  return Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

/** Format a UTC-day timestamp (ms) back to a 'YYYY-MM-DD' string. */
function formatUTCDate(ms) {
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Start (UTC-day ms) of the Nth cycle (0-indexed) after subscriptionStart. */
function cycleStartMs(subscriptionStartMs, index, cycleDays) {
  return subscriptionStartMs + index * cycleDays * DAY_MS;
}

export function cycleStartDate(subscriptionStart, index, cycleDays = MONTHLY_CYCLE_DAYS) {
  return new Date(cycleStartMs(parseDateInput(subscriptionStart), index, cycleDays));
}

export function cycleEndDate(subscriptionStart, index, cycleDays = MONTHLY_CYCLE_DAYS) {
  return new Date(cycleStartMs(parseDateInput(subscriptionStart), index + 1, cycleDays));
}

function walkCycles(subscriptionStartMs, price, payments, maxCycleIndex, cycleDays) {
  const priceNum = Number(price) || 0;

  const paidByCycle = {};
  for (const p of payments || []) {
    if (!p.cycle_start) continue;
    const key = formatUTCDate(parseDateInput(p.cycle_start));
    paidByCycle[key] = (paidByCycle[key] || 0) + Number(p.amount);
  }

  const perCycle = new Map();
  let carry = 0;
  let activeIndex = maxCycleIndex;
  let activePaid = 0;
  let found = false;

  for (let i = 0; i <= maxCycleIndex; i++) {
    const key = formatUTCDate(cycleStartMs(subscriptionStartMs, i, cycleDays));
    const raw = paidByCycle[key] || 0;
    const effective = raw + carry;
    const full = priceNum > 0 ? effective >= priceNum : effective > 0;
    if (full) {
      carry = priceNum > 0 ? effective - priceNum : 0;
      perCycle.set(i, { paid: effective, full: true, partial: false });
    } else {
      perCycle.set(i, { paid: effective, full: false, partial: effective > 0 });
      if (!found) { activeIndex = i; activePaid = effective; found = true; }
      carry = 0;
    }
  }

  if (!found) { activeIndex = maxCycleIndex; activePaid = perCycle.get(activeIndex)?.paid ?? priceNum; }
  return { perCycle, activeIndex, activePaid, found };
}

/**
 * Determine the current billing status of a rolling-cycle subscription
 * (monthly: 30-day cycles, cash_year: 365-day cycles).
 * payments: array of { cycle_start, amount }.
 */
export function computeCycleStatus(subscriptionStart, price, payments, now = new Date(), cycleDays = MONTHLY_CYCLE_DAYS) {
  const startMs = parseDateInput(subscriptionStart);
  const todayMs = parseDateInput(now);
  const priceNum = Number(price) || 0;
  const daysSinceStart = Math.floor((todayMs - startMs) / DAY_MS);
  const maxCycleIndex = Math.max(0, Math.floor(daysSinceStart / cycleDays));

  const { activeIndex, activePaid, found } = walkCycles(startMs, priceNum, payments, maxCycleIndex, cycleDays);

  const reste = Math.max(priceNum - activePaid, 0);

  let status;
  if (!found) status = 'paid';
  else if (activeIndex < maxCycleIndex) status = 'overdue';
  else status = activePaid > 0 ? 'partial' : 'due';

  return {
    status, // 'paid' | 'partial' | 'due' | 'overdue'
    cycleIndex: activeIndex,
    maxCycleIndex,
    cycleStart: new Date(cycleStartMs(startMs, activeIndex, cycleDays)),
    cycleEnd: new Date(cycleStartMs(startMs, activeIndex + 1, cycleDays)),
    paidAmount: activePaid,
    reste,
  };
}

/** Last n cycles (most recent first) up to and including the current one. */
export function getRecentCycles(subscriptionStart, price, payments, count = 6, now = new Date(), cycleDays = MONTHLY_CYCLE_DAYS) {
  const startMs = parseDateInput(subscriptionStart);
  const todayMs = parseDateInput(now);
  const priceNum = Number(price) || 0;
  const daysSinceStart = Math.floor((todayMs - startMs) / DAY_MS);
  const maxCycleIndex = Math.max(0, Math.floor(daysSinceStart / cycleDays));

  const { perCycle } = walkCycles(startMs, priceNum, payments, maxCycleIndex, cycleDays);

  const cycles = [];
  const from = Math.max(0, maxCycleIndex - count + 1);
  for (let i = maxCycleIndex; i >= from; i--) {
    const cs = new Date(cycleStartMs(startMs, i, cycleDays));
    const ce = new Date(cycleStartMs(startMs, i + 1, cycleDays));
    const c = perCycle.get(i) || { paid: 0, full: false, partial: false };
    cycles.push({ index: i, cycleStart: cs, cycleEnd: ce, paid: c.paid, full: c.full, partial: c.partial, isCurrent: i === maxCycleIndex });
  }
  return cycles;
}

/** Format a Date/string as 'YYYY-MM-DD', UTC-safe. */
export function toDateKey(d) {
  return formatUTCDate(parseDateInput(d));
}

/**
 * cash_year subscriptions bill on a 365-day rolling cycle from subscription_start
 * by default, but the admin can still set a shorter, one-off subscription_end for
 * the very first period (e.g. a negotiated short trial before the annual cadence
 * kicks in). When that explicit first deadline has passed without payment, honor
 * it — the admin's own date is a stronger signal than the default 365-day grace
 * period. This only ever escalates cycle 0 from due/partial to overdue; it never
 * touches later cycles (which already follow the regular 365-day cadence) and
 * never downgrades an already-resolved status.
 */
export function applyFirstCycleDeadline(cycle, subscriptionEnd, now = new Date()) {
  if (!subscriptionEnd || cycle.cycleIndex !== 0 || cycle.status === 'paid' || cycle.status === 'overdue') return cycle;
  if (toDateKey(subscriptionEnd) < toDateKey(now)) return { ...cycle, status: 'overdue' };
  return cycle;
}
