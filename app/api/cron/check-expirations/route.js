import { sql, ensureTables } from '@/lib/db';
import { sendExpirationDigest } from '@/lib/email';
import { collectReminders } from '@/lib/reminders';

export async function GET(request) {
  const auth = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  }
  try {
    await ensureTables();
    const candidates = await collectReminders();

    const toSend = [];
    for (const c of candidates) {
      const existing = await sql`
        SELECT id FROM sent_notifications
        WHERE chatbot_id = ${c.chatbot_id} AND notif_type = ${c.notif_type}
          AND cycle_start IS NOT DISTINCT FROM ${c.cycle_start}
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
            INSERT INTO sent_notifications (chatbot_id, notif_type, cycle_start)
            VALUES (${c.chatbot_id}, ${c.notif_type}, ${c.cycle_start})
            ON CONFLICT (chatbot_id, notif_type, cycle_start) DO NOTHING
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
