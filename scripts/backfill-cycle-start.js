// One-off migration: attach existing "payments" rows to their 30-day billing cycle
// (cycle_start), computed from each chatbot's subscription_start. Safe to re-run —
// only touches rows where cycle_start IS NULL.
//
// All date columns are fetched as plain 'YYYY-MM-DD' text (to_char) to sidestep
// any timezone-dependent Date parsing by the DB driver.
//
// Usage: node scripts/backfill-cycle-start.js [--apply]
//   (no flag)  -> dry run, prints what would change
//   --apply    -> actually writes the updates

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
  return Date.UTC(+m[1], +m[2] - 1, +m[3]);
}
function utcToYmd(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-${String(d.getUTCDate()).padStart(2,'0')}`;
}

async function main() {
  const apply = process.argv.includes('--apply');
  const sql = neon(process.env.DATABASE_URL);

  const chatbots = await sql`
    SELECT id, to_char(subscription_start, 'YYYY-MM-DD') AS subscription_start, payment_type
    FROM chatbots WHERE payment_type = 'monthly'
  `;
  const chatbotById = new Map(chatbots.map(c => [c.id, c]));

  const rows = await sql`
    SELECT id, chatbot_id, year, month, amount
    FROM payments
    WHERE cycle_start IS NULL
    ORDER BY chatbot_id, year, month
  `;

  console.log(`Found ${rows.length} payment rows without cycle_start.`);
  let updated = 0, skipped = 0;

  for (const row of rows) {
    const cb = chatbotById.get(row.chatbot_id);
    if (!cb) { skipped++; continue; }

    const refMs = Date.UTC(row.year, row.month - 1, 1);
    const startMs = ymdToUTC(cb.subscription_start);
    const daysDiff = Math.floor((refMs - startMs) / DAY_MS);
    const index = Math.max(0, Math.floor(daysDiff / CYCLE_DAYS));
    const csIso = utcToYmd(startMs + index * CYCLE_DAYS * DAY_MS);

    console.log(`payment #${row.id} (chatbot ${row.chatbot_id}, sub_start=${cb.subscription_start}, ${row.year}-${row.month}, ${row.amount} FCFA) -> cycle_start=${csIso}`);

    if (apply) {
      await sql`UPDATE payments SET cycle_start = ${csIso} WHERE id = ${row.id}`;
    }
    updated++;
  }

  console.log(`\n${apply ? 'Applied' : 'Would apply'} ${updated} update(s), skipped ${skipped} (chatbot not found or not monthly).`);
  if (!apply) console.log('Dry run only — re-run with --apply to write changes.');
}

main().catch(err => { console.error(err); process.exit(1); });
