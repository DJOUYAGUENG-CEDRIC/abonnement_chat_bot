import { sql, ensureTables } from '@/lib/db';
import { sendExpirationDigest } from '@/lib/email';

export async function GET(request) {
  const auth = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  }
  try {
    await ensureTables();
    const rows = await sql`
      SELECT cb.id AS chatbot_id, cb.name AS chatbot_name, cb.subscription_end,
        cl.id AS client_id, cl.name AS client_name
      FROM chatbots cb
      JOIN clients cl ON cl.id = cb.client_id
      WHERE cb.subscription_end IS NOT NULL
        AND cb.subscription_end <= CURRENT_DATE + INTERVAL '7 days'
    `;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const candidates = rows.map(r => {
      const end = new Date(r.subscription_end);
      const days = Math.round((end - today) / 86400000);
      return { ...r, days, notif_type: days < 0 ? 'expired' : 'expiring_soon' };
    });

    const toSend = [];
    for (const c of candidates) {
      const existing = await sql`
        SELECT id FROM sent_notifications
        WHERE chatbot_id = ${c.chatbot_id} AND notif_type = ${c.notif_type} AND subscription_end = ${c.subscription_end}
      `;
      if (existing.length === 0) toSend.push(c);
    }

    let emailResult = null;
    let persisted = 0;
    if (toSend.length > 0) {
      emailResult = await sendExpirationDigest(toSend);
      const emailSucceeded = emailResult && !emailResult.skipped && !emailResult.error;
      if (emailSucceeded) {
        for (const c of toSend) {
          await sql`
            INSERT INTO sent_notifications (chatbot_id, notif_type, subscription_end)
            VALUES (${c.chatbot_id}, ${c.notif_type}, ${c.subscription_end})
            ON CONFLICT (chatbot_id, notif_type, subscription_end) DO NOTHING
          `;
        }
        persisted = toSend.length;
      }
    }

    return Response.json({ checked: candidates.length, pending: toSend.length, recorded: persisted, emailResult });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
