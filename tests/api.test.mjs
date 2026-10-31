// DB module is replaced before importing application modules. Tests cannot open
// a production connection; every query is captured against synthetic fixtures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = pathToFileURL(path.resolve('.') + path.sep);
const dbUrl = new URL('lib/db.js', root).href;
const queries = [];
let fixtures = { subscriptions: [], receipts: [] };
let mutationResult = [];
let clients = [];
globalThis.__testQuery = (strings, values) => {
  const query = strings.join('?');
  queries.push({ query, values });
  if (/json_agg/.test(query)) return [fixtures];
  if (/SELECT cl\.\*/.test(query)) return clients;
  if (/SELECT id, name FROM clients WHERE referred_by_id/.test(query)) return [];
  if (/SELECT id, name FROM clients ORDER/.test(query)) return clients;
  return mutationResult;
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('@/')) return next(new URL(specifier.slice(2) + '.js', root).href, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    if (url === dbUrl) return { format:'module', shortCircuit:true, source:`
      export const ensureTables = async () => {};
      export const sql = async (strings, ...values) => globalThis.__testQuery(strings, values);
      export const transaction = async callback => {
        const tx = (strings, ...values) => ({strings,values});
        return callback(tx).map(q => globalThis.__testQuery(q.strings,q.values));
      };
    ` };
    return next(url, context);
  },
});
process.env.ADMIN_PASSWORD = 'local-test-password';
const cookie = `admin_token=${Buffer.from(process.env.ADMIN_PASSWORD).toString('base64')}`;
const request = (url, method = 'GET', body, authenticated = true) => new Request(`http://localhost${url}`, {
  method, headers: authenticated ? { cookie, 'Content-Type':'application/json' } : {},
  ...(body === undefined ? {} : { body:JSON.stringify(body) }),
});
const context = { params:Promise.resolve({ id:'1' }) };
const stats = await import('../app/api/stats/route.js');
const bots = await import('../app/api/chatbots/route.js');
const detail = await import('../app/api/clients/[id]/route.js');
const clientList = await import('../app/api/clients/route.js');
const botDetail = await import('../app/api/chatbots/[id]/route.js');
const monthly = await import('../app/api/chatbots/[id]/payments/route.js');
const cash = await import('../app/api/chatbots/[id]/cash-payments/route.js');
const notifications = await import('../app/api/notifications/route.js');
const { collectReminders } = await import('../lib/reminders.js');
const { upcomingSubscriptions } = await import('../lib/subscriptions.js');
const { subscriptionStatus } = await import('../lib/billing.js');

test('unauthorized API calls never reach the database', async () => {
  queries.length = 0;
  assert.equal((await stats.GET(request('/api/stats','GET',undefined,false))).status,401);
  assert.equal((await cash.POST(request('/api/chatbots/1/cash-payments','POST',{amount:100},false),context)).status,401);
  assert.equal(queries.length,0);
});
test('dashboard, lists, client detail and reminders agree; all GET queries are read-only', async () => {
  fixtures = { subscriptions:[{id:1,client_id:1,client_name:'Test',client_phone:'600000000',name:'Bot',category:'chatbot',payment_type:'monthly',monthly_price:10000,subscription_start:'2026-01-01',subscription_end:null,cancelled_at:null}],
    receipts:[{id:1,chatbot_id:1,amount:10000,payment_date:'2026-01-01',paid_at:'2026-01-01T12:00:00Z',source:'monthly',cycle_start:null}] };
  clients = [{id:1,name:'Test'}]; queries.length = 0;
  const dashboard = await (await stats.GET(request('/api/stats'))).json();
  const list = await (await bots.GET(request('/api/chatbots'))).json();
  const client = await (await detail.GET(request('/api/clients/1'),context)).json();
  const cl = await (await clientList.GET(request('/api/clients'))).json();
  const reminders = await collectReminders();
  assert.equal(dashboard.pendingList[0].cycle_status,list.chatbots[0].cycle.status);
  assert.deepEqual(list.chatbots[0].cycle,client.chatbots[0].cycle);
  assert.equal(cl.clients[0].overdue_chatbots,1);
  assert.equal(reminders[0].status,'expired');
  assert.equal(reminders[0].amount_due,dashboard.outstandingTotal);
  assert.ok(queries.every(q => !/\b(INSERT|UPDATE|DELETE|ALTER|CREATE|DROP)\b/i.test(q.query)));
});
test('cancelled subscriptions leave pending lists and reminders but retain revenue', async () => {
  fixtures.subscriptions[0].cancelled_at = '2026-02-01T12:00:00Z';
  const dashboard = await (await stats.GET(request('/api/stats'))).json();
  assert.equal(dashboard.pendingCount,0); assert.equal(dashboard.totalChatbots,0);
  assert.equal(dashboard.revenueTotal,10000); assert.equal((await collectReminders()).length,0);
});
test('invalid filters and invalid payments are rejected before queries', async () => {
  queries.length = 0;
  assert.equal((await stats.GET(request('/api/stats?start=2026-02-30'))).status,400);
  assert.equal((await monthly.POST(request('/api/chatbots/1/payments','POST',{amount:-1}),context)).status,400);
  assert.equal((await cash.POST(request('/api/chatbots/1/cash-payments','POST',{amount:'Infinity'}),context)).status,400);
  assert.equal((await cash.POST(request('/api/chatbots/1/cash-payments','POST',{amount:100,paid_at:'2199-01-01'}),context)).status,400);
  assert.equal(queries.length,0);
});
test('cash deletion is scoped to both payment and subscription', async () => {
  queries.length = 0; mutationResult = [{id:7}];
  const response=await cash.DELETE(request('/api/chatbots/1/cash-payments?cash_id=7','DELETE'),context);
  assert.equal(response.status,200);
  assert.match(queries[0].query,/FOR UPDATE/);
  assert.match(queries[1].query,/DELETE FROM cash_payments WHERE id = \? AND chatbot_id = \?/);
  assert.deepEqual(queries[1].values,[7,1]);
});
test('new receipts lock subscription then check cancellation, tariff and type', async () => {
  queries.length=0; mutationResult=[{id:8}];
  const response=await monthly.POST(request('/api/chatbots/1/payments','POST',{amount:10000,paid_at:'2026-01-31'}),context);
  assert.equal(response.status,201); assert.match(queries[0].query,/FOR UPDATE/);
  assert.match(queries[1].query,/cancelled_at IS NULL AND monthly_price > 0 AND payment_type = 'monthly'/);
  assert.ok(queries[1].values.includes(2026)); assert.ok(queries[1].values.includes(1));
  mutationResult=[];
  assert.equal((await cash.POST(request('/api/chatbots/1/cash-payments','POST',{amount:100}),context)).status,409);
});
test('paid subscriptions and clients cannot be cascade-deleted', async () => {
  queries.length=0; mutationResult=[];
  assert.equal((await botDetail.DELETE(request('/api/chatbots/1','DELETE'),context)).status,409);
  assert.match(queries[0].query,/FOR UPDATE/);
  assert.match(queries[1].query,/NOT EXISTS.*payments/s); assert.match(queries[1].query,/NOT EXISTS.*cash_payments/s);
  queries.length=0;
  assert.equal((await detail.DELETE(request('/api/clients/1','DELETE'),context)).status,409);
  assert.match(queries[0].query,/clients.*FOR UPDATE/s); assert.match(queries[1].query,/chatbots.*FOR UPDATE/s);
  assert.match(queries[2].query,/NOT EXISTS.*cash_payments/s);
});
test('repricing and payment type changes are guarded after locking the row', async () => {
  queries.length=0; mutationResult=[];
  const response = await botDetail.PUT(request('/api/chatbots/1','PUT',{name:'Bot',subscription_start:'2026-01-01',monthly_price:20000,payment_type:'monthly'}),context);
  assert.equal(response.status,409); assert.match(queries[0].query,/FOR UPDATE/);
  assert.match(queries[1].query,/monthly_price = \?/); assert.match(queries[1].query,/NOT EXISTS.*payments/s);
});
test('runtime database module contains no schema mutation statements', () => {
  const db = readFileSync(new URL('../lib/db.js',import.meta.url),'utf8');
  assert.doesNotMatch(db,/\b(CREATE|ALTER|DROP|TRUNCATE)\s+(TABLE|INDEX)\b/i);
});
test('paid renewals appear only in the seven-day window, with cancelled and one-off contracts excluded', () => {
  const subscription = { id:9, subscription_start:'2026-01-01', monthly_price:10000, payment_type:'monthly' };
  const cycle = subscriptionStatus(subscription,[{amount:10000,paid_at:'2026-03-15'}],'2026-04-07');
  const active = {...subscription,cycle};
  assert.equal(upcomingSubscriptions([active],'2026-04-06').length,0);
  assert.equal(upcomingSubscriptions([active],'2026-04-07')[0].days,7);
  assert.equal(upcomingSubscriptions([{...active,cancelled_at:'2026-04-01'}],'2026-04-07').length,0);
  assert.equal(upcomingSubscriptions([{...active,cycle:{...cycle,expiresAt:null}}],'2026-04-07').length,0);
});
test('malformed client input is rejected without a database mutation', async () => {
  queries.length=0;
  assert.equal((await clientList.POST(request('/api/clients','POST',{name:42,phone:'600000000'}))).status,400);
  assert.equal((await detail.PUT(request('/api/clients/1','PUT',null),context)).status,400);
  assert.equal(queries.length,0);
});
test('notifications can be acknowledged without changing billing or email records', async () => {
  fixtures = { subscriptions:[{id:1,client_id:1,client_name:'Test',name:'Bot',category:'chatbot',payment_type:'monthly',monthly_price:10000,subscription_start:'2026-01-01',subscription_end:null,cancelled_at:null}],
    receipts:[{id:1,chatbot_id:1,amount:10000,payment_date:'2026-01-01',paid_at:'2026-01-01T12:00:00Z',source:'monthly',cycle_start:null}] };
  queries.length=0; mutationResult=[{chatbot_id:1,notif_type:'expired',cycle_key:'2026-01-31'}];
  const listed = await (await notifications.GET(request('/api/notifications'))).json();
  assert.equal(listed.items[0].is_read, true);
  queries.length=0; mutationResult=[{chatbot_id:1,notif_type:'expired',cycle_key:'2026-01-31'}];
  const response = await notifications.PATCH(request('/api/notifications','PATCH',{chatbot_id:1,notif_type:'expired',cycle_key:'2026-01-31'}));
  assert.equal(response.status,200);
  assert.match(queries[0].query,/INSERT INTO notification_reads/);
  assert.doesNotMatch(queries[0].query,/sent_notifications|payments|cash_payments/);
});
