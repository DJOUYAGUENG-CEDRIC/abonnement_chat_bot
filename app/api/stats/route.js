import { sql } from '@/lib/db';
import { checkAuth } from '@/lib/auth';
import { loadSubscriptions, pendingSubscriptions, upcomingSubscriptions } from '@/lib/subscriptions';
import { computeFinancials } from '@/lib/finance';
import { dateKey, positiveId, ValidationError, errorResponse } from '@/lib/validation';

export async function GET(request) {
  if (!checkAuth(request)) return Response.json({ error: 'Non autorisé.' }, { status: 401 });
  try {
    const params = new URL(request.url).searchParams;
    const filters = Object.fromEntries(['start', 'end', 'category', 'payment_type', 'client_id'].map(k => [k, params.get(k) || '']));
    if (filters.start) dateKey(filters.start);
    if (filters.end) dateKey(filters.end);
    if (filters.start && filters.end && filters.start > filters.end) throw new ValidationError('Période invalide.');
    if (filters.category && !['chatbot', 'application'].includes(filters.category)) throw new ValidationError('Catégorie invalide.');
    if (filters.payment_type && !['monthly', 'cash_year', 'cash_once'].includes(filters.payment_type)) throw new ValidationError('Type invalide.');
    if (filters.client_id) positiveId(filters.client_id);
    const now = new Date();
    const { subscriptions, payments } = await loadSubscriptions(now);
    const clients = await sql`SELECT id, name FROM clients ORDER BY name`;
    const active = subscriptions.filter(s => !s.cancelled_at);
    const pendingList = pendingSubscriptions(subscriptions);
    return Response.json({
      ...computeFinancials(subscriptions, payments, now, filters), clients,
      totalClients: clients.length, totalChatbots: active.length,
      cancelledCount: subscriptions.length - active.length,
      cashFixedCount: active.filter(s => s.payment_type !== 'monthly').length,
      paidThisMonth: active.filter(s => s.payment_type === 'monthly' && s.cycle.status === 'paid').length,
      paidCount: active.filter(s => s.cycle.status === 'paid').length,
      pendingCount: pendingList.length,
      overdueCount: pendingList.filter(s => s.cycle_status === 'overdue').length,
      unpricedCount: active.filter(s => Number(s.monthly_price) <= 0).length,
      outstandingTotal: pendingList.reduce((n, s) => n + s.total_due, 0), pendingList,
      upcomingList: upcomingSubscriptions(subscriptions, now),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) { return errorResponse(err); }
}
