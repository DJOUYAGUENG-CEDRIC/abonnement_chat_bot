import { ensureTables, sql } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { collectReminders } from '@/lib/reminders';
import { positiveId, textField, ValidationError, errorResponse } from '@/lib/validation';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const items = await collectReminders();
    if (items.length === 0) return Response.json({ items });
    const chatbotIds = [...new Set(items.map(item => item.chatbot_id))];
    const reads = await sql`
      SELECT chatbot_id, notif_type, cycle_key
      FROM notification_reads
      WHERE chatbot_id = ANY(${chatbotIds})
    `;
    const readKeys = new Set(reads.map(read => `${read.chatbot_id}:${read.notif_type}:${read.cycle_key}`));
    return Response.json({ items: items.map(item => ({ ...item, is_read: readKeys.has(item.notification_key) })) });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError('Objet JSON requis.');
    const chatbotId = positiveId(body.chatbot_id);
    const notifType = textField(body.notif_type, true);
    const cycleKey = textField(body.cycle_key, true);
    if (!['unpaid_balance', 'expired', 'expiring_soon'].includes(notifType) || cycleKey.length > 32) {
      throw new ValidationError('Notification invalide.');
    }
    const [read] = await sql`
      INSERT INTO notification_reads (chatbot_id, notif_type, cycle_key, read_at)
      VALUES (${chatbotId}, ${notifType}, ${cycleKey}, NOW())
      ON CONFLICT (chatbot_id, notif_type, cycle_key)
      DO UPDATE SET read_at = EXCLUDED.read_at
      RETURNING chatbot_id, notif_type, cycle_key, read_at
    `;
    return Response.json({ read });
  } catch (err) { return errorResponse(err); }
}
