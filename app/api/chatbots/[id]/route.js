import { sql, transaction } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { subscriptionInput, positiveId, ValidationError, errorResponse } from '@/lib/validation';

export async function PUT(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const id = positiveId((await params).id);
    const s = subscriptionInput(await request.json());
    // Prevent retroactive repricing/reclassification of paid history. The guard
    // is part of the UPDATE itself, rather than a vulnerable read-then-write.
    const [, updated] = await transaction(tx => [
      tx`SELECT id FROM chatbots WHERE id = ${id} FOR UPDATE`,
      tx`
      UPDATE chatbots SET name = ${s.name}, url = ${s.url}, github_url = ${s.github_url}, category = ${s.category},
        subscription_start = ${s.subscription_start}, subscription_end = ${s.subscription_end},
        monthly_price = ${s.monthly_price}, payment_type = ${s.payment_type}, updated_at = NOW()
      WHERE id = ${id} AND (
        ((monthly_price = ${s.monthly_price} OR COALESCE(monthly_price, 0) = 0) AND payment_type = ${s.payment_type} AND subscription_start = ${s.subscription_start}::date)
        OR (NOT EXISTS (SELECT 1 FROM payments WHERE chatbot_id = ${id}) AND NOT EXISTS (SELECT 1 FROM cash_payments WHERE chatbot_id = ${id}))
      ) RETURNING *
    `]);
    const [chatbot] = updated;
    if (!chatbot) throw new ValidationError('Abonnement introuvable ou modification du tarif, du type ou du début interdite après un encaissement pour préserver l’historique.', 409);
    return Response.json({ chatbot });
  } catch (err) { return errorResponse(err); }
}
export async function PATCH(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const id = positiveId((await params).id);
    const { cancelled } = await request.json();
    if (typeof cancelled !== 'boolean') throw new ValidationError('État d’annulation invalide.');
    const [chatbot] = await sql`
      UPDATE chatbots SET cancelled_at = CASE WHEN ${cancelled} THEN COALESCE(cancelled_at, NOW()) ELSE NULL END, updated_at = NOW()
      WHERE id = ${id} RETURNING id, client_id, name, cancelled_at
    `;
    if (!chatbot) throw new ValidationError('Abonnement introuvable.', 404);
    return Response.json({ chatbot });
  } catch (err) { return errorResponse(err); }
}
export async function DELETE(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const id = positiveId((await params).id);
    const [, removed] = await transaction(tx => [
      tx`SELECT id FROM chatbots WHERE id = ${id} FOR UPDATE`,
      tx`
      DELETE FROM chatbots WHERE id = ${id}
      AND NOT EXISTS (SELECT 1 FROM payments WHERE chatbot_id = ${id})
      AND NOT EXISTS (SELECT 1 FROM cash_payments WHERE chatbot_id = ${id}) RETURNING id
    `]);
    const [deleted] = removed;
    if (!deleted) throw new ValidationError('Suppression impossible : abonnement introuvable ou paiements présents. Utilisez l’annulation pour conserver les encaissements.', 409);
    return Response.json({ ok: true });
  } catch (err) { return errorResponse(err); }
}
