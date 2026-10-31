import { transaction } from './db.js';
import { checkAuth } from './auth.js';
import { businessDateKey } from './billing.js';
import { positiveId, money, dateKey, textField, ValidationError, errorResponse } from './validation.js';

export function paymentHandlers(source) {
  return {
    async POST(request, { params }) {
      if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
      try {
        const id = positiveId((await params).id);
        const body = await request.json();
        const amount = money(body.amount);
        const description = textField(body.description ?? '');
        const paidAt = body.paid_at ? dateKey(body.paid_at) : businessDateKey();
        if (paidAt > businessDateKey()) throw new ValidationError('Un encaissement ne peut pas être daté dans le futur.');
        const cycleStart = body.cycle_start ? dateKey(body.cycle_start) : null;
        let payment;
        if (source === 'monthly') {
          const [, inserted] = await transaction(tx => [
            tx`SELECT id FROM chatbots WHERE id = ${id} FOR UPDATE`,
            tx`
            INSERT INTO payments (chatbot_id, year, month, amount, description, cycle_start, paid_at)
            SELECT id, ${Number(paidAt.slice(0, 4))}, ${Number(paidAt.slice(5, 7))}, ${amount}, ${description}, ${cycleStart},
              CASE WHEN ${!!body.paid_at} THEN ${`${paidAt}T12:00:00+01:00`}::timestamptz ELSE NOW() END
            FROM chatbots WHERE id = ${id} AND cancelled_at IS NULL AND monthly_price > 0 AND payment_type = 'monthly'
            RETURNING *
          `]);
          [payment] = inserted;
        } else {
          const [, inserted] = await transaction(tx => [
            tx`SELECT id FROM chatbots WHERE id = ${id} FOR UPDATE`,
            tx`
            INSERT INTO cash_payments (chatbot_id, amount, description, paid_at, cycle_start)
            SELECT id, ${amount}, ${description}, ${paidAt}, ${cycleStart}
            FROM chatbots WHERE id = ${id} AND cancelled_at IS NULL AND monthly_price > 0
            RETURNING *
          `]);
          [payment] = inserted;
        }
        if (!payment) throw new ValidationError('Abonnement introuvable, annulé, sans tarif ou type de paiement incompatible.', 409);
        return Response.json(source === 'monthly' ? { payment } : { cash_payment: payment }, { status: 201 });
      } catch (err) { return errorResponse(err); }
    },
    async DELETE(request, { params }) {
      if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
      try {
        const id = positiveId((await params).id);
        const paymentId = positiveId(new URL(request.url).searchParams.get(source === 'monthly' ? 'payment_id' : 'cash_id'));
        const [, deleted] = await transaction(tx => [
          tx`SELECT id FROM chatbots WHERE id = ${id} FOR UPDATE`,
          source === 'monthly'
            ? tx`DELETE FROM payments WHERE id = ${paymentId} AND chatbot_id = ${id} RETURNING id`
            : tx`DELETE FROM cash_payments WHERE id = ${paymentId} AND chatbot_id = ${id} RETURNING id`,
        ]);
        if (!deleted.length) throw new ValidationError('Paiement introuvable pour cet abonnement.', 404);
        return Response.json({ ok: true });
      } catch (err) { return errorResponse(err); }
    },
  };
}
