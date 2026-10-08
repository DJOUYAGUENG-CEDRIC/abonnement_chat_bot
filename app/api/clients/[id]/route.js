import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { computeCycleStatus, applyFirstCycleDeadline, ANNUAL_CYCLE_DAYS } from '@/lib/billing';

export async function GET(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { id } = await params;

    const [client] = await sql`
      SELECT cl.*, ref.name AS referred_by_client_name
      FROM clients cl
      LEFT JOIN clients ref ON ref.id = cl.referred_by_id
      WHERE cl.id = ${id}
    `;
    if (!client) return Response.json({ error: 'Client introuvable.' }, { status: 404 });

    const referredClients = await sql`
      SELECT id, name FROM clients WHERE referred_by_id = ${id} ORDER BY name
    `;

    const chatbots = await sql`
      SELECT id, client_id, name, url, github_url, category, payment_type, monthly_price, cancelled_at,
        to_char(subscription_start,'YYYY-MM-DD') AS subscription_start,
        to_char(subscription_end,'YYYY-MM-DD') AS subscription_end,
        created_at, updated_at
      FROM chatbots WHERE client_id = ${id} ORDER BY created_at ASC
    `;

    const chatbotsWithPayments = await Promise.all(chatbots.map(async (cb) => {
      const payments = await sql`
        SELECT id, amount, description, paid_at, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
        FROM payments
        WHERE chatbot_id = ${cb.id}
        ORDER BY paid_at DESC
      `;
      const cash_payments = await sql`
        SELECT id, amount, description, paid_at, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
        FROM cash_payments
        WHERE chatbot_id = ${cb.id}
        ORDER BY paid_at DESC
      `;
      let cycle = null;
      if (cb.payment_type === 'monthly') {
        cycle = computeCycleStatus(cb.subscription_start, cb.monthly_price, payments);
      } else if (cb.payment_type === 'cash_year') {
        cycle = applyFirstCycleDeadline(
          computeCycleStatus(cb.subscription_start, cb.monthly_price, cash_payments, new Date(), ANNUAL_CYCLE_DAYS),
          cb.subscription_end
        );
      }
      return { ...cb, payments, cash_payments, cycle };
    }));

    return Response.json({ client, referredClients, chatbots: chatbotsWithPayments });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function PUT(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { id } = await params;
    const { name, phone, notes = '', referred_by_id = null, referred_by_name = '' } = await request.json();
    if (!name?.trim() || !phone?.trim()) {
      return Response.json({ error: 'Nom et téléphone requis.' }, { status: 400 });
    }
    const refId = referred_by_id && Number(referred_by_id) !== Number(id) ? Number(referred_by_id) : null;
    const [client] = await sql`
      UPDATE clients
      SET name = ${name.trim()}, phone = ${phone.trim()}, notes = ${notes.trim()},
          referred_by_id = ${refId}, referred_by_name = ${refId ? '' : referred_by_name.trim()},
          updated_at = NOW()
      WHERE id = ${id}
      RETURNING *
    `;
    if (!client) return Response.json({ error: 'Client introuvable.' }, { status: 404 });
    return Response.json({ client });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { id } = await params;
    await sql`DELETE FROM clients WHERE id = ${id}`;
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
