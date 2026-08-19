import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    const clients = await sql`
      SELECT
        cl.id, cl.name, cl.phone, cl.notes, cl.created_at,
        cl.referred_by_id, cl.referred_by_name, ref.name AS referred_by_client_name,
        COUNT(cb.id)::int AS chatbot_count,
        SUM(cb.monthly_price)::numeric AS total_price,
        COUNT(CASE WHEN cb.id IS NOT NULL AND (cb.subscription_end IS NULL OR cb.subscription_end >= CURRENT_DATE) THEN 1 END)::int AS active_chatbots,
        COUNT(CASE WHEN cb.id IS NOT NULL AND (cb.subscription_end IS NULL OR cb.subscription_end >= CURRENT_DATE)
          AND (
            (cb.payment_type = 'monthly' AND COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}), 0) >= cb.monthly_price)
            OR
            (cb.payment_type IN ('cash_once', 'cash_year') AND COALESCE((SELECT SUM(cp.amount) FROM cash_payments cp WHERE cp.chatbot_id = cb.id), 0) >= cb.monthly_price)
          )
          THEN 1 END)::int AS paid_chatbots
      FROM clients cl
      LEFT JOIN chatbots cb ON cb.client_id = cl.id
      LEFT JOIN clients ref ON ref.id = cl.referred_by_id
      GROUP BY cl.id, ref.name
      ORDER BY cl.name
    `;
    return Response.json({ clients });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { name, phone, notes = '', referred_by_id = null, referred_by_name = '' } = await request.json();
    if (!name?.trim() || !phone?.trim()) {
      return Response.json({ error: 'Nom et téléphone requis.' }, { status: 400 });
    }
    const refId = referred_by_id ? Number(referred_by_id) : null;
    const [client] = await sql`
      INSERT INTO clients (name, phone, notes, referred_by_id, referred_by_name)
      VALUES (${name.trim()}, ${phone.trim()}, ${notes.trim()}, ${refId}, ${refId ? '' : referred_by_name.trim()})
      RETURNING *
    `;
    return Response.json({ client }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
