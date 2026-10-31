import { neon } from '@neondatabase/serverless';

let _sql = null;
function getConn() {
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
export function sql(strings, ...values) { return getConn()(strings, ...values); }
export function transaction(queries) { return getConn().transaction(queries, { isolationLevel: 'ReadCommitted' }); }

let ready = false;

// Runtime requests must never migrate production. Schema is provisioned separately.
export async function ensureTables() {
  if (ready) return;
  const [schema] = await sql`
    SELECT to_regclass('clients') AS clients, to_regclass('chatbots') AS chatbots,
      to_regclass('payments') AS payments, to_regclass('cash_payments') AS cash_payments,
      to_regclass('sent_notifications') AS sent_notifications,
      to_regclass('notification_reads') AS notification_reads
  `;
  if (!schema || Object.values(schema).some(value => !value)) {
    throw new Error('Schéma de base incomplet. Aucune migration automatique exécutée.');
  }
  ready = true;
}
