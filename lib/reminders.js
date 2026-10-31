import { loadSubscriptions, pendingSubscriptions, upcomingSubscriptions } from './subscriptions.js';
import { businessDateKey } from './billing.js';

export async function collectReminders() {
  const now = new Date();
  const { subscriptions } = await loadSubscriptions(now);
  const today = businessDateKey(now);
  const pending = pendingSubscriptions(subscriptions).map(s => {
    const once = s.payment_type === 'cash_once' || !s.cycle_end;
    const expired = s.cycle_status === 'overdue';
    return { chatbot_id: s.id, chatbot_name: s.name, client_id: s.client_id, client_name: s.client_name,
      cycle_start: s.cycle.cycleStart, cycle_end: once ? null : s.cycle_end,
      days: once ? null : Math.round((new Date(s.cycle_end) - new Date(today)) / 86400000),
      notif_type: once ? 'unpaid_balance' : expired ? 'expired' : 'expiring_soon',
      status: once ? 'unpaid' : expired ? 'expired' : 'soon', amount_due: s.total_due };
  });
  return [...pending, ...upcomingSubscriptions(subscriptions, now).map(s => ({
    chatbot_id: s.id, chatbot_name: s.name, client_id: s.client_id, client_name: s.client_name,
    cycle_start: s.cycle.expiresAt, cycle_end: s.cycle.expiresAt, days: s.days,
    notif_type: 'expiring_soon', status: 'soon', amount_due: Number(s.monthly_price),
  }))].map(item => ({
    ...item,
    // A stable key lets the UI remember one specific alert without affecting
    // email delivery records or subscription/payment data.
    notification_key: `${item.chatbot_id}:${item.notif_type}:${item.cycle_start || 'unstarted'}`,
  }));
}
