import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const validCategories = ['chatbot', 'application'];
    const catFilter = validCategories.includes(category) ? category : null;

    const chatbots = catFilter ? await sql`
      SELECT
        cb.id, cb.name, cb.url, cb.github_url, cb.category, cb.monthly_price, cb.payment_type,
        cb.subscription_start, cb.subscription_end,
        cb.client_id, cl.name AS client_name, cl.phone AS client_phone,
        COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) AS paid_amount,
        COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) >= cb.monthly_price AS paid_this_month,
        COALESCE((
          SELECT SUM(cp.amount) FROM cash_payments cp WHERE cp.chatbot_id = cb.id
        ), 0) AS cash_paid_amount
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.category = ${catFilter}
      ORDER BY cl.name, cb.name
    ` : await sql`
      SELECT
        cb.id, cb.name, cb.url, cb.github_url, cb.category, cb.monthly_price, cb.payment_type,
        cb.subscription_start, cb.subscription_end,
        cb.client_id, cl.name AS client_name, cl.phone AS client_phone,
        COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) AS paid_amount,
        COALESCE((
          SELECT SUM(p.amount) FROM payments p
          WHERE p.chatbot_id = cb.id AND p.year = ${year} AND p.month = ${month}
        ), 0) >= cb.monthly_price AS paid_this_month,
        COALESCE((
          SELECT SUM(cp.amount) FROM cash_payments cp WHERE cp.chatbot_id = cb.id
        ), 0) AS cash_paid_amount
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      ORDER BY cl.name, cb.name
    `;
    return Response.json({ chatbots });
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
      RETURNING *
    `;
    return Response.json({ chatbot }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
