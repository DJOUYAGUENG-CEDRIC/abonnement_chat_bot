import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function POST(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { id } = await params;
    const { year, month, amount = 0, description = '' } = await request.json();
    if (!year || !month) {
      return Response.json({ error: 'Année et mois requis.' }, { status: 400 });
    }
    if (!amount || Number(amount) <= 0) {
      return Response.json({ error: 'Montant requis.' }, { status: 400 });
    }
    const [payment] = await sql`
      INSERT INTO payments (chatbot_id, year, month, amount, description)
      VALUES (${id}, ${year}, ${month}, ${amount}, ${description.trim()})
      RETURNING *
    `;
    return Response.json({ payment }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const paymentId = searchParams.get('payment_id');
    if (!paymentId) return Response.json({ error: 'payment_id requis.' }, { status: 400 });
    const { id } = await params;
    await sql`DELETE FROM payments WHERE id = ${paymentId} AND chatbot_id = ${id}`;
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
