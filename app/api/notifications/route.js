import { sql, ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const rows = await sql`
      SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.subscription_end,
        cl.id AS client_id, cl.name AS client_name
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.subscription_end IS NOT NULL
        AND cb.subscription_end <= CURRENT_DATE + INTERVAL '7 days'
      ORDER BY cb.subscription_end ASC
    `;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const items = rows.map(r => {
      const end = new Date(r.subscription_end);
      const days = Math.round((end - today) / 86400000);
      return { ...r, days, status: days < 0 ? 'expired' : 'soon' };
    });
    return Response.json({ items });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
