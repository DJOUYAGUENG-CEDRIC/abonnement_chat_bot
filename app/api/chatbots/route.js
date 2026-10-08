import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { computeCycleStatus, applyFirstCycleDeadline, ANNUAL_CYCLE_DAYS } from '@/lib/billing';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const validCategories = ['chatbot', 'application'];
    const catFilter = validCategories.includes(category) ? category : null;

    const chatbots = catFilter ? await sql`
      SELECT
        cb.id, cb.name, cb.url, cb.github_url, cb.category, cb.monthly_price, cb.payment_type, cb.cancelled_at,
        to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start,
        to_char(cb.subscription_end,'YYYY-MM-DD') AS subscription_end,
        cb.client_id, cl.name AS client_name, cl.phone AS client_phone,
        COALESCE((SELECT SUM(cp.amount) FROM cash_payments cp WHERE cp.chatbot_id = cb.id), 0) AS cash_paid_amount
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.category = ${catFilter}
      ORDER BY cl.name, cb.name
    ` : await sql`
      SELECT
        cb.id, cb.name, cb.url, cb.github_url, cb.category, cb.monthly_price, cb.payment_type, cb.cancelled_at,
        to_char(cb.subscription_start,'YYYY-MM-DD') AS subscription_start,
        to_char(cb.subscription_end,'YYYY-MM-DD') AS subscription_end,
        cb.client_id, cl.name AS client_name, cl.phone AS client_phone,
        COALESCE((SELECT SUM(cp.amount) FROM cash_payments cp WHERE cp.chatbot_id = cb.id), 0) AS cash_paid_amount
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      ORDER BY cl.name, cb.name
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
    for (const p of yearlyCashPayments) (cashByBot[p.chatbot_id] ??= []).push(p);

    const result = chatbots.map(cb => {
      if (cb.payment_type === 'monthly') {
        return { ...cb, cycle: computeCycleStatus(cb.subscription_start, cb.monthly_price, paymentsByBot[cb.id] || []) };
      }
      if (cb.payment_type === 'cash_year') {
        const cycle = applyFirstCycleDeadline(
          computeCycleStatus(cb.subscription_start, cb.monthly_price, cashByBot[cb.id] || [], new Date(), ANNUAL_CYCLE_DAYS),
          cb.subscription_end
        );
        return { ...cb, cycle };
      }
      return cb;
    });

    return Response.json({ chatbots: result });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { client_id, name, url = '', github_url = '', category = 'chatbot', subscription_start, subscription_end = null, monthly_price = 0, payment_type = 'monthly' } = await request.json();
    if (!client_id || !name?.trim() || !subscription_start) {
      return Response.json({ error: 'Client, nom et date de début requis.' }, { status: 400 });
    }
    const validTypes = ['monthly', 'cash_once', 'cash_year'];
    const ptype = validTypes.includes(payment_type) ? payment_type : 'monthly';
    const validCategories = ['chatbot', 'application'];
    const cat = validCategories.includes(category) ? category : 'chatbot';
    const [chatbot] = await sql`
      INSERT INTO chatbots (client_id, name, url, github_url, category, subscription_start, subscription_end, monthly_price, payment_type)
      VALUES (${client_id}, ${name.trim()}, ${url.trim()}, ${cat === 'chatbot' ? github_url.trim() : ''}, ${cat}, ${subscription_start}, ${subscription_end}, ${monthly_price}, ${ptype})
      RETURNING id, client_id, name, url, github_url, category, payment_type, monthly_price,
        to_char(subscription_start,'YYYY-MM-DD') AS subscription_start,
        to_char(subscription_end,'YYYY-MM-DD') AS subscription_end,
        created_at, updated_at
    `;
    return Response.json({ chatbot }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
