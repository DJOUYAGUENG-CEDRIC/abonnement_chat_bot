const fs = require('fs');
const path = require('path');
const { neon } = require('@neondatabase/serverless');

function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env.local');
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split('\n')) {
    const m = line.match(/^([A-Z_]+)=(.*)$/);
    if (m) process.env[m[1]] = m[2].trim();
  }
}
loadEnv();

const DAY_MS = 86400000;
const CYCLE_DAYS = 30;
function ymdToUTC(str) {
  const m = String(str).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return Date.UTC(+m[1], +m[2]-1, +m[3]);
}
function utcToYmd(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;
}
function todayUTC() {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
}

function computeStatus(subStartYmd, price, payments, todayMs) {
  const startMs = ymdToUTC(subStartYmd);
  const priceNum = Number(price) || 0;
  const maxCycleIndex = Math.max(0, Math.floor((todayMs - startMs) / DAY_MS / CYCLE_DAYS));
  const paidByCycle = {};
  for (const p of payments || []) {
    if (!p.cycle_start) continue;
    const key = utcToYmd(ymdToUTC(p.cycle_start));
    paidByCycle[key] = (paidByCycle[key]||0) + Number(p.amount);
  }
  let carry = 0, activeIndex = maxCycleIndex, activePaid = 0, found = false, lastEffective = 0;
  for (let i = 0; i <= maxCycleIndex; i++) {
    const key = utcToYmd(startMs + i*CYCLE_DAYS*DAY_MS);
    const raw = paidByCycle[key] || 0;
    const effective = raw + carry;
    lastEffective = effective;
    const full = priceNum > 0 ? effective >= priceNum : effective > 0;
    if (full) { carry = priceNum > 0 ? effective - priceNum : 0; }
    else { activeIndex = i; activePaid = effective; found = true; carry = 0; break; }
  }
  if (!found) { activeIndex = maxCycleIndex; activePaid = lastEffective; }
  let status;
  if (!found) status = 'paid';
  else if (activeIndex < maxCycleIndex) status = 'overdue';
  else status = activePaid > 0 ? 'partial' : 'due';
  return { status, activeIndex, maxCycleIndex, activePaid, cycleStart: utcToYmd(startMs + activeIndex*CYCLE_DAYS*DAY_MS) };
}

async function main() {
  const sql = neon(process.env.DATABASE_URL);
  const chatbots = await sql`
    SELECT cb.id, cb.name, to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start, cb.monthly_price, cl.name AS client_name
    FROM chatbots cb JOIN clients cl ON cl.id = cb.client_id
    WHERE cb.payment_type = 'monthly' AND (cb.subscription_end IS NULL OR cb.subscription_end >= CURRENT_DATE)
    ORDER BY cl.name, cb.name
  `;
  const payments = await sql`SELECT chatbot_id, year, month, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start FROM payments ORDER BY chatbot_id, paid_at`;
  const paymentsByBot = {};
  for (const p of payments) { (paymentsByBot[p.chatbot_id] ??= []).push(p); }

  const now = new Date();
  const year = now.getFullYear(), month = now.getMonth()+1;
  const todayMs = todayUTC();

  console.log('client'.padEnd(28), 'chatbot'.padEnd(28), 'old(month)'.padEnd(12), 'new(cycle)'.padEnd(10), 'cycleStart'.padEnd(12), 'paidNow');
  for (const cb of chatbots) {
    const pays = paymentsByBot[cb.id] || [];
    const oldPaidThisMonth = pays.filter(p=>Number(p.year)===year&&Number(p.month)===month).reduce((s,p)=>s+Number(p.amount),0) >= Number(cb.monthly_price);
    const r = computeStatus(cb.subscription_start, cb.monthly_price, pays, todayMs);
    console.log(
      cb.client_name.padEnd(28),
      cb.name.padEnd(28),
      (oldPaidThisMonth?'PAYÉ':'en attente').padEnd(12),
      r.status.padEnd(10),
      r.cycleStart.padEnd(12),
      r.activePaid
    );
  }
}
main().catch(e=>{console.error(e);process.exit(1);});
