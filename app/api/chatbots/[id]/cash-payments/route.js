import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function POST(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const { id } = await params;
    const { amount, description = '', paid_at, cycle_start = null } = await request.json();
    if (!amount || Number(amount) <= 0) {
      return Response.json({ error: 'Montant requis.' }, { status: 400 });
    }
    const date = paid_at || new Date().toISOString().split('T')[0];
    const [cp] = await sql`
      INSERT INTO cash_payments (chatbot_id, amount, description, paid_at, cycle_start)
      VALUES (${id}, ${amount}, ${description.trim()}, ${date}, ${cycle_start})
      RETURNING id, amount, description, paid_at, to_char(cycle_start,'YYYY-MM-DD') AS cycle_start
    `;
    return Response.json({ cash_payment: cp }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, { params }) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const { searchParams } = new URL(request.url);
    const cashId = searchParams.get('cash_id');
    if (!cashId) return Response.json({ error: 'cash_id requis.' }, { status: 400 });
    await sql`DELETE FROM cash_payments WHERE id = ${cashId}`;
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
