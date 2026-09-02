import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { toDateKey } from '@/lib/billing';

export async function POST(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { id } = await params;
    const { cycle_start, amount = 0, description = '' } = await request.json();
    if (!cycle_start) {
      return Response.json({ error: 'Cycle de facturation requis.' }, { status: 400 });
    }
    if (!amount || Number(amount) <= 0) {
      return Response.json({ error: 'Montant requis.' }, { status: 400 });
    }
    const csKey = toDateKey(cycle_start);
    const [y, m] = csKey.split('-');
    const [payment] = await sql`
      INSERT INTO payments (chatbot_id, year, month, amount, description, cycle_start)
      VALUES (${id}, ${Number(y)}, ${Number(m)}, ${amount}, ${description.trim()}, ${csKey})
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
