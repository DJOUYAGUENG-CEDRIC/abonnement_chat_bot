import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { computeCycleStatus, applyFirstCycleDeadline, ANNUAL_CYCLE_DAYS } from '@/lib/billing';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();

    const clients = await sql`
      SELECT
        cl.id, cl.name, cl.phone, cl.notes, cl.created_at,
        cl.referred_by_id, cl.referred_by_name, ref.name AS referred_by_client_name
      FROM clients cl
      LEFT JOIN clients ref ON ref.id = cl.referred_by_id
      ORDER BY cl.name
    `;

    // Cancelled subscriptions are excluded here so client-list counts (active/paid/
    // overdue) only ever reflect chatbots still being billed; they still show up,
    // clearly marked, on the client's own detail page.
    const chatbots = await sql`
      SELECT id, client_id, payment_type, monthly_price,
        to_char(subscription_start,'YYYY-MM-DD') AS subscription_start,
        subscription_end,
        COALESCE((SELECT SUM(cp.amount) FROM cash_payments cp WHERE cp.chatbot_id = chatbots.id), 0) AS cash_paid_amount
      FROM chatbots
      WHERE cancelled_at IS NULL
    `;

    const monthlyIds = chatbots.filter(cb => cb.payment_type === 'monthly').map(cb => cb.id);
    const payments = monthlyIds.length > 0 ? await sql`
      SELECT chatbot_id, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
      FROM payments WHERE chatbot_id = ANY(${monthlyIds})
    ` : [];
    const paymentsByBot = {};
    for (const p of payments) (paymentsByBot[p.chatbot_id] ??= []).push(p);

    const yearlyIds = chatbots.filter(cb => cb.payment_type === 'cash_year').map(cb => cb.id);
    const yearlyCashPayments = yearlyIds.length > 0 ? await sql`
      SELECT chatbot_id, amount, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
      FROM cash_payments WHERE chatbot_id = ANY(${yearlyIds})
    ` : [];
    const cashByBot = {};
    for (const p of yearlyCashPayments) { (cashByBot[p.chatbot_id] ??= []).push(p); }

    // Every chatbot row is an active engagement until it's deleted — subscription_end is a
    // legacy, manually-edited field that isn't kept in sync with billing and must never be
    // used to decide whether a subscription still counts as active.
    const byClient = {};
    for (const cb of chatbots) {
      let status;
      if (cb.payment_type === 'monthly') {
        status = computeCycleStatus(cb.subscription_start, cb.monthly_price, paymentsByBot[cb.id] || []).status;
      } else if (cb.payment_type === 'cash_year') {
        status = applyFirstCycleDeadline(
          computeCycleStatus(cb.subscription_start, cb.monthly_price, cashByBot[cb.id] || [], new Date(), ANNUAL_CYCLE_DAYS),
          cb.subscription_end
        ).status;
      } else {
        const price = Number(cb.monthly_price) || 0;
        const paid = Number(cb.cash_paid_amount) || 0;
        status = (price > 0 ? paid >= price : paid > 0) ? 'paid' : (paid > 0 ? 'partial' : 'due');
      }
      const entry = byClient[cb.client_id] ??= { chatbot_count: 0, total_price: 0, active_chatbots: 0, paid_chatbots: 0, overdue_chatbots: 0, due_chatbots: 0 };
      entry.chatbot_count += 1;
      entry.total_price += Number(cb.monthly_price) || 0;
      entry.active_chatbots += 1;
      if (status === 'paid') entry.paid_chatbots += 1;
      else if (status === 'overdue') entry.overdue_chatbots += 1;
      else entry.due_chatbots += 1;
    }

    const result = clients.map(cl => ({
      ...cl,
      chatbot_count: byClient[cl.id]?.chatbot_count ?? 0,
      total_price: byClient[cl.id]?.total_price ?? null,
      active_chatbots: byClient[cl.id]?.active_chatbots ?? 0,
      paid_chatbots: byClient[cl.id]?.paid_chatbots ?? 0,
      overdue_chatbots: byClient[cl.id]?.overdue_chatbots ?? 0,
      due_chatbots: byClient[cl.id]?.due_chatbots ?? 0,
    }));

    return Response.json({ clients: result });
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
