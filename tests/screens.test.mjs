import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import ts from 'typescript';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { subscriptionStatus } from '../lib/billing.js';
import { computeFinancials } from '../lib/finance.js';

const root=pathToFileURL(path.resolve('.')+path.sep);
registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.startsWith('mock:')) return next(specifier, { ...context, parentURL: import.meta.url });
    if (['next/link','next/navigation'].includes(specifier)) return { url:`mock:${specifier}`,shortCircuit:true };
    if(specifier.startsWith('@/')) {
      const base=new URL(specifier.slice(2),root);
      return next(base.href+(existsSync(new URL(base.href+'.jsx'))?'.jsx':'.js'),context);
    }
    return next(specifier,context);
  },
  load(url,context,next) {
    if(url==='mock:next/navigation') return {format:'module',shortCircuit:true,source:`export const useRouter=()=>({push(){}}); export const usePathname=()=>'/clients/1';`};
    if(url==='mock:next/link') return {format:'module',shortCircuit:true,source:`import {createElement} from 'react'; export default function Link({children,...props}){return createElement('a',props,children)}`};
    if(url.endsWith('.jsx')) {
      let source=readFileSync(new URL(url),'utf8');
      if(url.includes('/app/')) {
        source=source.replace('const { id } = use(params);','const { id } = params;');
        source=source.replace(/useState\(true\)/g,'useState(false)');
        source=source.replace(/(const \[stats,\s*setStats\]\s*=\s*)useState\(null\)/,'$1useState(globalThis.__screenStats)');
        source=source.replace(/(const \[client,\s*setClient\]\s*=\s*)useState\(null\)/,'$1useState(globalThis.__screenClient)');
        source=source.replace(/(const \[(chatbots|apps),\s*set(Chatbots|Apps)\]\s*=\s*)useState\(\[\]\)/g,'$1useState(globalThis.__screenBots)');
        source=source.replace(/(const \[clients,\s*setClients\]\s*=\s*)useState\(\[\]\)/,'$1useState([globalThis.__screenClient])');
      }
      return {format:'module',shortCircuit:true,source:ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText};
    }
    return next(url,context);
  },
});
const client={id:1,name:'Client synthétique',phone:'600000000',chatbot_count:2,active_chatbots:2,paid_chatbots:1,overdue_chatbots:1,due_chatbots:0};
const receipts=[{id:1,chatbot_id:1,amount:10000,payment_date:'2026-01-01',paid_at:'2026-01-01T12:00:00Z',source:'monthly',cycle_start:null}];
const bot={id:1,client_id:1,client_name:client.name,client_phone:client.phone,name:'Chatbot test',category:'chatbot',subscription_start:'2026-01-01',monthly_price:10000,payment_type:'monthly',payments:receipts,cash_payments:[],cash_paid_amount:0};
bot.cycle=subscriptionStatus(bot,receipts,'2026-10-21');
const application={...bot,id:2,name:'Application test',category:'application',payment_type:'cash_once',payments:[],cash_payments:[],cycle:subscriptionStatus({...bot,payment_type:'cash_once'},[],'2026-10-21')};
globalThis.__screenBots=[bot,application];
globalThis.__screenClient=client;
globalThis.__screenStats={...computeFinancials([bot,application],receipts,'2026-10-21'),clients:[client],totalClients:1,totalChatbots:2,cancelledCount:0,paidCount:0,pendingCount:2,overdueCount:1,unpricedCount:0,outstandingTotal:bot.cycle.totalDue+10000,
  pendingList:[{...bot,chatbot_id:1,chatbot_name:bot.name,cycle_status:bot.cycle.status,total_due:bot.cycle.totalDue,cycle_start:bot.cycle.cycleStart}]};

for(const [file,text] of [['app/page.jsx','CA encaissé'],['app/chatbots/page.jsx','Chatbot test'],['app/applications/page.jsx','Application test'],['app/clients/page.jsx','Client synthétique'],['app/clients/[id]/page.jsx','Solde total à régulariser']]) {
  test(`screen renders with synthetic production-shaped data: ${file}`,async()=>{
    const {default:Screen}=await import(new URL(file,root));
    const html=renderToStaticMarkup(createElement(Screen,{params:{id:'1'}}));
    assert.ok(html.includes(text)); assert.ok(html.includes('Client synthétique') || file==='app/page.jsx');
    assert.ok(!html.includes('NaN'));
  });
}
