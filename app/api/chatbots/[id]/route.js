import { sql } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function PUT(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { id } = await params;
    const { name, url = '', github_url = '', category = 'chatbot', subscription_start, subscription_end = null, monthly_price = 0, payment_type = 'monthly' } = await request.json();
    if (!name?.trim() || !subscription_start) {
      return Response.json({ error: 'Nom et date de début requis.' }, { status: 400 });
    }
    const validTypes = ['monthly', 'cash_once', 'cash_year'];
    const ptype = validTypes.includes(payment_type) ? payment_type : 'monthly';
    const validCategories = ['chatbot', 'application'];
    const cat = validCategories.includes(category) ? category : 'chatbot';
    const [chatbot] = await sql`
      UPDATE chatbots
      SET name = ${name.trim()}, url = ${url.trim()}, github_url = ${cat === 'chatbot' ? github_url.trim() : ''}, category = ${cat},
          subscription_start = ${subscription_start}, subscription_end = ${subscription_end},
          monthly_price = ${monthly_price}, payment_type = ${ptype}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, client_id, name, url, github_url, category, payment_type, monthly_price,
        to_char(subscription_start,'YYYY-MM-DD') AS subscription_start,
        to_char(subscription_end,'YYYY-MM-DD') AS subscription_end,
        created_at, updated_at
    `;
    if (!chatbot) return Response.json({ error: 'Chatbot introuvable.' }, { status: 404 });
    return Response.json({ chatbot });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

/** Cancel or reactivate a subscription without deleting its history — for a
 *  client who stopped paying and isn't coming back, instead of erasing the
 *  chatbot and its payment record. */
export async function PATCH(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { id } = await params;
    const { cancelled } = await request.json();
    const cancelledAt = cancelled ? new Date().toISOString() : null;
    const [chatbot] = await sql`
      UPDATE chatbots
      SET cancelled_at = ${cancelledAt}, updated_at = NOW()
      WHERE id = ${id}
      RETURNING id, client_id, name, cancelled_at
    `;
    if (!chatbot) return Response.json({ error: 'Chatbot introuvable.' }, { status: 404 });
    return Response.json({ chatbot });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { id } = await params;
    await sql`DELETE FROM chatbots WHERE id = ${id}`;
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
