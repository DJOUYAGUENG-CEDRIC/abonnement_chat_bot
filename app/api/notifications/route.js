import { ensureTables } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { collectReminders } from '@/lib/reminders';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    await ensureTables();
    const items = await collectReminders();
    return Response.json({ items });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
