import { sql, transaction } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { loadSubscriptions } from '@/lib/subscriptions';
import { positiveId, clientInput, ValidationError, errorResponse } from '@/lib/validation';

export async function GET(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const id = positiveId((await params).id);
    const { subscriptions } = await loadSubscriptions();
    const [client] = await sql`
      SELECT cl.*, ref.name AS referred_by_client_name FROM clients cl
      LEFT JOIN clients ref ON ref.id = cl.referred_by_id WHERE cl.id = ${id}
    `;
    if (!client) throw new ValidationError('Client introuvable.', 404);
    const referredClients = await sql`SELECT id, name FROM clients WHERE referred_by_id = ${id} ORDER BY name`;
    return Response.json({ client, referredClients, chatbots: subscriptions.filter(s => String(s.client_id) === String(id)) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) { return errorResponse(err); }
}
export async function PUT(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const id = positiveId((await params).id);
    const { name, phone, notes, referred_by_id, referred_by_name } = clientInput(await request.json());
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
    return errorResponse(err);
  }
}

export async function DELETE(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const id = positiveId((await params).id);
    const [, , removed] = await transaction(tx => [
      tx`SELECT id FROM clients WHERE id = ${id} FOR UPDATE`,
      tx`SELECT id FROM chatbots WHERE client_id = ${id} ORDER BY id FOR UPDATE`,
      tx`
      DELETE FROM clients WHERE id = ${id}
      AND NOT EXISTS (SELECT 1 FROM chatbots cb JOIN payments p ON p.chatbot_id = cb.id WHERE cb.client_id = ${id})
      AND NOT EXISTS (SELECT 1 FROM chatbots cb JOIN cash_payments p ON p.chatbot_id = cb.id WHERE cb.client_id = ${id}) RETURNING id
    `]);
    const [deleted] = removed;
    if (!deleted) throw new ValidationError('Suppression impossible : client introuvable ou encaissements présents. Annulez les abonnements pour conserver l’historique.', 409);
    return Response.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
