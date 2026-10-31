import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { loadSubscriptions } from '@/lib/subscriptions';
import { clientInput, errorResponse } from '@/lib/validation';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { subscriptions } = await loadSubscriptions();
    const clients = await sql`
      SELECT cl.*, ref.name AS referred_by_client_name FROM clients cl
      LEFT JOIN clients ref ON ref.id = cl.referred_by_id ORDER BY cl.name
    `;
    return Response.json({ clients: clients.map(cl => {
      const active = subscriptions.filter(s => String(s.client_id) === String(cl.id) && !s.cancelled_at);
      return { ...cl, chatbot_count: active.length, active_chatbots: active.length,
        total_price: active.reduce((n, s) => n + Number(s.monthly_price || 0), 0),
        paid_chatbots: active.filter(s => s.cycle.status === 'paid').length,
        overdue_chatbots: active.filter(s => s.cycle.status === 'overdue').length,
        due_chatbots: active.filter(s => ['due', 'partial'].includes(s.cycle.status)).length,
        total_due: active.reduce((n, s) => n + s.cycle.totalDue, 0) };
    }) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) { return errorResponse(err); }
}
export async function POST(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { name, phone, notes, referred_by_id, referred_by_name } = clientInput(await request.json());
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
    return errorResponse(err);
  }
}
