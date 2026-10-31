import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { loadSubscriptions } from '@/lib/subscriptions';
import { subscriptionInput, positiveId, ValidationError, errorResponse } from '@/lib/validation';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const category = new URL(request.url).searchParams.get('category');
    if (category && !['chatbot', 'application'].includes(category)) throw new ValidationError('Catégorie invalide.');
    const { subscriptions } = await loadSubscriptions();
    return Response.json({ chatbots: subscriptions.filter(s => !category || s.category === category) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) { return errorResponse(err); }
}
export async function POST(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const body = await request.json();
    const clientId = positiveId(body.client_id);
    const s = subscriptionInput(body);
    const [chatbot] = await sql`
      INSERT INTO chatbots (client_id, name, url, github_url, category, subscription_start, subscription_end, monthly_price, payment_type)
      SELECT ${clientId}, ${s.name}, ${s.url}, ${s.github_url}, ${s.category}, ${s.subscription_start}, ${s.subscription_end}, ${s.monthly_price}, ${s.payment_type}
      WHERE EXISTS (SELECT 1 FROM clients WHERE id = ${clientId}) RETURNING *
    `;
    if (!chatbot) throw new ValidationError('Client introuvable.', 404);
    return Response.json({ chatbot }, { status: 201 });
  } catch (err) { return errorResponse(err); }
}
