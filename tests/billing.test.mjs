import test from 'node:test';
import assert from 'node:assert/strict';
import { subscriptionStatus, businessDateKey } from '../lib/billing.js';
import { computeFinancials } from '../lib/finance.js';
import { money, dateKey, positiveId } from '../lib/validation.js';

const subscription = { id: 1, client_id: 1, client_name: 'Client test', name: 'Bot', category: 'chatbot', subscription_start: '2026-01-01', monthly_price: 10000, payment_type: 'monthly' };
const receipt = (date, amount = 10000, extra = {}) => ({ id: 1, chatbot_id: 1, amount, paid_at: `${date}T12:00:00+01:00`, payment_date: date, source: 'monthly', ...extra });
const state = (payments, today, extra = {}) => subscriptionStatus({ ...subscription, ...extra }, payments, today);

test('no payment: waiting, no fabricated expiry or historical arrears', () => {
  const s = state([], '2026-10-21');
  assert.equal(s.status, 'due'); assert.equal(s.expiresAt, null);
  assert.equal(s.totalDue, 10000); assert.equal(s.firstPaymentDate, null);
});
test('first payment anchors coverage, independently of subscription creation', () => {
  const s = state([receipt('2026-03-15')], '2026-04-13');
  assert.equal(s.firstPaymentDate, '2026-03-15'); assert.equal(s.status, 'paid');
  assert.equal(s.expiresAt, '2026-04-14');
});
test('expires exactly at day 30, not day 60', () => {
  const s = state([receipt('2026-03-15')], '2026-04-14');
  assert.equal(s.status, 'overdue'); assert.equal(s.totalDue, 10000);
  assert.equal(s.expiresAt, '2026-04-14'); assert.equal(s.cycleStart, '2026-04-14');
});
test('late renewal does not reset the fixed cadence', () => {
  const s = state([receipt('2026-03-15'), receipt('2026-04-20', 10000, { id:2 })], '2026-04-20');
  assert.equal(s.status, 'paid'); assert.equal(s.expiresAt, '2026-05-14');
});
test('unpaid periods accumulate and oldest cycle remains visible', () => {
  const s = state([receipt('2026-01-01')], '2026-08-01');
  assert.equal(s.status, 'overdue'); assert.equal(s.cycleStart, '2026-01-31');
  assert.equal(s.unpaidCycles, 7); assert.equal(s.totalDue, 70000);
  assert.ok(s.recentCycles.some(c => c.cycleStart === '2026-01-31'));
});
test('a late single-cycle payment can leave the subscription expired', () => {
  const s = state([receipt('2026-01-01'), receipt('2026-04-15',10000,{id:2})], '2026-04-15');
  assert.equal(s.status, 'overdue'); assert.equal(s.totalDue, 20000);
  assert.equal(s.reste, 10000); assert.equal(s.expiresAt, '2026-03-02');
});
test('arrears and current cycle are both settled by full regularization', () => {
  const payments = [receipt('2026-01-01')];
  const before = state(payments, '2026-04-15');
  const after = state([...payments, receipt('2026-04-15',before.totalDue,{id:2})], '2026-04-15');
  assert.equal(after.status, 'paid'); assert.equal(after.totalDue, 0);
  assert.equal(after.expiresAt, '2026-05-01');
});
test('partial installments do not grant a full paid period', () => {
  const payments = [receipt('2026-03-15',4000)];
  assert.equal(state(payments,'2026-03-20').status,'partial');
  const expired = state(payments,'2026-04-14');
  assert.equal(expired.status,'overdue'); assert.equal(expired.totalDue,16000);
  assert.equal(expired.reste,6000);
});
test('first installment anchors date, completing it does not move the anchor', () => {
  const s = state([receipt('2026-03-15',4000),receipt('2026-03-20',6000,{id:2})], '2026-03-20');
  assert.equal(s.status,'paid'); assert.equal(s.expiresAt,'2026-04-14');
});
test('advances pay future cycles without being counted twice', () => {
  const s = state([receipt('2026-03-15',25000)], '2026-04-20');
  assert.equal(s.status,'paid'); assert.equal(s.credit,5000);
  assert.equal(s.totalPaid,25000); assert.equal(s.expiresAt,'2026-05-14');
  const next = state([receipt('2026-03-15',25000)], '2026-05-14');
  assert.equal(next.status,'overdue'); assert.equal(next.totalDue,5000);
});
test('legacy missing cycle_start and cash receipts participate in billing', () => {
  const s = state([receipt('2026-03-15',4000,{cycle_start:null}),receipt('2026-03-16',6000,{source:'cash',id:2})], '2026-03-20');
  assert.equal(s.status,'paid'); assert.equal(s.totalPaid,10000);
});
test('cycle_start metadata cannot change actual receipt chronology', () => {
  const s = state([receipt('2026-03-15',10000,{cycle_start:'2026-01-01'})], '2026-03-20');
  assert.equal(s.firstPaymentDate,'2026-03-15');
});
test('annual payments expire at day 365, including leap-year arithmetic', () => {
  const extra = { payment_type:'cash_year' };
  assert.equal(state([receipt('2024-02-29')],'2025-02-27',extra).status,'paid');
  assert.equal(state([receipt('2024-02-29')],'2025-02-28',extra).status,'overdue');
});
test('annual negotiated first deadline applies only before first payment', () => {
  const extra = { payment_type:'cash_year', subscription_end:'2026-02-01' };
  assert.equal(state([],'2026-02-01',extra).status,'overdue');
  assert.equal(state([receipt('2026-01-15')],'2026-02-01',extra).status,'paid');
});
test('one-off payment never expires and tracks remaining balance', () => {
  assert.equal(state([receipt('2026-01-01')],'2035-01-01',{payment_type:'cash_once'}).status,'paid');
  const partial = state([receipt('2026-01-01',3000)],'2026-10-21',{payment_type:'cash_once'});
  assert.equal(partial.totalDue,7000); assert.equal(partial.expiresAt,null);
});
test('future dated payments are not coverage or revenue today', () => {
  const s = state([receipt('2026-11-01')],'2026-10-21');
  assert.equal(s.status,'due'); assert.equal(s.totalPaid,0);
});
test('scheduled subscription does not create current debt', () => {
  const s = state([],'2026-10-21',{subscription_start:'2026-11-01'});
  assert.equal(s.scheduled,true); assert.equal(s.totalDue,0);
});
test('zero tariff is flagged, never silently treated as paid', () => {
  const s=state([receipt('2026-03-15')],'2026-03-20',{monthly_price:0});
  assert.equal(s.priceMissing,true); assert.notEqual(s.status,'paid');
});
test('cancellation freezes cycle accrual; reactivation resumes original cadence', () => {
  const paid=[receipt('2026-01-01')];
  assert.equal(state(paid,'2026-10-21',{cancelled_at:'2026-02-01T12:00:00Z'}).totalDue,10000);
  assert.equal(state(paid,'2026-10-21').totalDue,90000);
});
test('integer cents avoid partial-payment rounding drift', () => {
  const s=state([receipt('2026-03-15',0.1),receipt('2026-03-15',0.2,{id:2})],'2026-03-16',{monthly_price:0.3});
  assert.equal(s.status,'paid'); assert.equal(s.reste,0);
});
test('Cameroun midnight is identical for UTC, local and browser representations', () => {
  assert.equal(businessDateKey('2026-03-31T23:30:00Z'),'2026-04-01');
  assert.equal(businessDateKey(new Date('2026-03-31T23:30:00Z')),'2026-04-01');
  assert.equal(businessDateKey('2026-03-31'),'2026-03-31');
});
test('finance uses actual receipt dates rather than legacy billing year/month', () => {
  const p=receipt('2026-04-15',10000,{year:2026,month:1});
  const f=computeFinancials([subscription],[p],'2026-04-21');
  assert.equal(f.revenueThisMonth,10000); assert.equal(f.revenueByMonth.find(r=>r.month===1&&r.year===2026).revenue,0);
});
test('finance reconciles categories, types, clients, receipts and period total', () => {
  const app={...subscription,id:2,category:'application',payment_type:'cash_year',client_id:2,client_name:'Client 2',cancelled_at:'2026-04-20'};
  const payments=[receipt('2026-04-01',10000),receipt('2026-04-15',20000,{id:2,chatbot_id:2,source:'cash'}),receipt('2026-05-01',5000)];
  const f=computeFinancials([subscription,app],payments,'2026-04-21');
  for(const key of ['revenueByCategory','revenueByType','revenueByClient','receipts']) assert.equal(f[key].reduce((n,r)=>n+r.amount,0),30000);
  assert.equal(f.revenueTotal,30000); assert.equal(f.period.revenue,30000); assert.equal(f.period.paymentCount,2);
});
test('date and dimension filters are inclusive and do not remove cancelled receipts', () => {
  const app={...subscription,id:2,category:'application',payment_type:'cash_once',cancelled_at:'2026-04-20'};
  const f=computeFinancials([subscription,app],[receipt('2026-04-01',1),receipt('2026-04-15',2,{chatbot_id:2})],'2026-04-21',{start:'2026-04-15',end:'2026-04-15',category:'application'});
  assert.equal(f.period.revenue,2); assert.equal(f.revenueTotal,2); assert.equal(f.receipts.length,1);
});
test('validation rejects impossible dates, NaN, negative and excessive amounts', () => {
  for(const value of ['2026-02-30','2026-13-01','01/02/2026']) assert.throws(()=>dateKey(value));
  for(const value of ['NaN','Infinity',0,-1,0.001,100000000,'',null]) assert.throws(()=>money(value));
  for(const value of [0,-1,1.5,'abc',null]) assert.throws(()=>positiveId(value));
  assert.equal(dateKey('2024-02-29'),'2024-02-29'); assert.equal(money('100.25'),100.25);
});
