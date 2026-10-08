import { neon } from '@neondatabase/serverless';

let _sql = null;
function getConn() {
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
export function sql(strings, ...values) { return getConn()(strings, ...values); }

let ready = false;

export async function ensureTables() {
  if (ready) return;
  try {
    await sql`
      CREATE TABLE IF NOT EXISTS clients (
        id        SERIAL PRIMARY KEY,
        name      TEXT NOT NULL,
        phone     TEXT NOT NULL,
        notes     TEXT DEFAULT '',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS chatbots (
        id                 SERIAL PRIMARY KEY,
        client_id          INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        name               TEXT NOT NULL,
        url                TEXT DEFAULT '',
        subscription_start DATE NOT NULL DEFAULT CURRENT_DATE,
        subscription_end   DATE,
        monthly_price      NUMERIC(10,2) DEFAULT 0,
        created_at         TIMESTAMPTZ DEFAULT NOW(),
        updated_at         TIMESTAMPTZ DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS payments (
        id          SERIAL PRIMARY KEY,
        chatbot_id  INTEGER NOT NULL REFERENCES chatbots(id) ON DELETE CASCADE,
        year        INTEGER NOT NULL,
        month       INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
        amount      NUMERIC(10,2) DEFAULT 0,
        description TEXT DEFAULT '',
        paid_at     TIMESTAMPTZ DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS amount NUMERIC(10,2) DEFAULT 0`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS description TEXT DEFAULT ''`;
    await sql`ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_chatbot_id_year_month_key`;
    await sql`ALTER TABLE payments ADD COLUMN IF NOT EXISTS cycle_start DATE`;
    await sql`ALTER TABLE chatbots ADD COLUMN IF NOT EXISTS payment_type TEXT NOT NULL DEFAULT 'monthly'`;
    await sql`ALTER TABLE chatbots ADD COLUMN IF NOT EXISTS github_url TEXT DEFAULT ''`;
    await sql`ALTER TABLE chatbots ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'chatbot'`;
    await sql`ALTER TABLE chatbots ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ`;
    await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS referred_by_id INTEGER REFERENCES clients(id) ON DELETE SET NULL`;
    await sql`ALTER TABLE clients ADD COLUMN IF NOT EXISTS referred_by_name TEXT DEFAULT ''`;
    await sql`
      CREATE TABLE IF NOT EXISTS cash_payments (
        id         SERIAL PRIMARY KEY,
        chatbot_id INTEGER NOT NULL REFERENCES chatbots(id) ON DELETE CASCADE,
        amount     NUMERIC(10,2) NOT NULL,
        description TEXT DEFAULT '',
        paid_at    DATE NOT NULL DEFAULT CURRENT_DATE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;
    await sql`ALTER TABLE cash_payments ADD COLUMN IF NOT EXISTS cycle_start DATE`;
    await sql`
      CREATE TABLE IF NOT EXISTS sent_notifications (
        id                SERIAL PRIMARY KEY,
        chatbot_id        INTEGER NOT NULL REFERENCES chatbots(id) ON DELETE CASCADE,
        notif_type        TEXT NOT NULL,
        subscription_end  DATE NOT NULL,
        sent_at           TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(chatbot_id, notif_type, subscription_end)
      )
    `;
    // Notifications are now keyed off the computed billing cycle rather than the
    // legacy manually-edited subscription_end field, so a lapsed cycle that gets
    // paid then re-lapses a period later can notify again.
    await sql`ALTER TABLE sent_notifications ADD COLUMN IF NOT EXISTS cycle_start DATE`;
    await sql`ALTER TABLE sent_notifications ALTER COLUMN subscription_end DROP NOT NULL`;
    await sql`ALTER TABLE sent_notifications DROP CONSTRAINT IF EXISTS sent_notifications_chatbot_id_notif_type_subscription_end_key`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_sent_notif_cycle ON sent_notifications(chatbot_id, notif_type, cycle_start)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_chatbots_client ON chatbots(client_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_payments_chatbot ON payments(chatbot_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_payments_year_month ON payments(year, month)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_payments_cycle_start ON payments(chatbot_id, cycle_start)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_cash_payments_chatbot ON cash_payments(chatbot_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_cash_payments_cycle_start ON cash_payments(chatbot_id, cycle_start)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_clients_referred_by ON clients(referred_by_id)`;
    await sql`CREATE INDEX IF NOT EXISTS idx_sent_notifications_chatbot ON sent_notifications(chatbot_id)`;
  } catch (err) {
    const msg = err.message ?? '';
    if (!msg.includes('already exists') && !msg.includes('duplicate key')) throw err;
  }
  ready = true;
}
