'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import Modal from '@/components/Modal';
import { businessDateKey } from '@/lib/billing';
import { apiFetch, useSyncRefresh, useActionFeedback } from '@/lib/client-api';

const MO = ['Jan','Fév','Mar','Avr','Mai','Jun','Jul','Aoû','Sep','Oct','Nov','Déc'];

const CARD = {
  background: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '16px',
  padding: '20px',
  boxShadow: '0 1px 3px rgba(15,23,42,0.06)',
};

function fmt(v) {
  const n = Number(v);
  if (!n) return '0 FCFA';
  return n.toLocaleString('fr-FR') + ' FCFA';
}

function smoothCurve(pts) {
  if (pts.length < 2) return '';
  let d = `M ${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i+1];
    const mx = ((p.x+q.x)/2).toFixed(1);
    d += ` C ${mx},${p.y.toFixed(1)} ${mx},${q.y.toFixed(1)} ${q.x.toFixed(1)},${q.y.toFixed(1)}`;
  }
  return d;
}

/* ── Stat Card ─────────────────────────────────────────── */
function StatCard({ icon, label, value, sub, color, trend }) {
  return (
    <div className="stat-card" style={{ ...CARD, padding: undefined }}>
      <div className="flex items-start justify-between mb-3">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xl"
          style={{ background: `${color}15` }}>{icon}</div>
        {trend != null && (
          <span className="text-xs font-bold rounded-full px-2.5 py-1"
            style={{ color: trend>=0?'#16a34a':'#dc2626', background: trend>=0?'#dcfce7':'#fee2e2' }}>
            {trend>=0?'↑':'↓'} {Math.abs(trend)}%
          </span>
        )}
      </div>
      <p className="stat-value" style={{ color: '#0f172a' }}>{value ?? '—'}</p>
      <p className="text-xs mt-1" style={{ color: '#64748b' }}>{label}</p>
      {sub && <p className="text-xs mt-0.5 font-semibold" style={{ color }}>{sub}</p>}
    </div>
  );
}

/* ── Bar Chart ─────────────────────────────────────────── */
function BarChart({ data, yr, mo }) {
  const [hov, setHov] = useState(null);
  const W=660, H=190, PL=52, PR=10, PT=10, PB=30;
  const cW=W-PL-PR, cH=H-PT-PB;
  const max = Math.max(...data.map(d=>d.revenue), 1);
  const step = cW/data.length;
  const bw = step*0.52;
  const yLabel = v => v>=1000000?`${(v/1000000).toFixed(1)}M`:v>=1000?`${(v/1000).toFixed(0)}k`:`${Math.round(v)}`;

  return (
    <div className="chart-container" style={{userSelect:'none'}}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} >
        <defs>
          <linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(124,58,237,0.55)"/><stop offset="100%" stopColor="rgba(109,40,217,0.15)"/>
          </linearGradient>
          <linearGradient id="bg2" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7c3aed"/><stop offset="100%" stopColor="#c4b5fd"/>
          </linearGradient>
        </defs>
        {[0,1,2,3,4].map(i => {
          const y = PT+cH-(i/4)*cH;
          return (
            <g key={i}>
              <line x1={PL} y1={y} x2={W-PR} y2={y} stroke="#e2e8f0" strokeWidth="1"/>
              <text x={PL-7} y={y+4} textAnchor="end" fill="#94a3b8" fontSize="9.5">{yLabel((i/4)*max)}</text>
            </g>
          );
        })}
        {data.map(({revenue,month:m,year:y},i) => {
          const cur = y===yr && m===mo;
          const bH = revenue>0 ? Math.max((revenue/max)*cH,4) : 4;
          const bx = PL+i*step+(step-bw)/2;
          const by = PT+cH-bH;
          return (
            <g key={i} onMouseEnter={()=>setHov(i)} onMouseLeave={()=>setHov(null)} style={{cursor:'pointer'}}>
              {hov===i && <rect x={PL+i*step+1} y={PT} width={step-2} height={cH} fill="rgba(124,58,237,0.05)" rx="3"/>}
              <rect x={bx} y={by} width={bw} height={bH} rx="3"
                fill={revenue>0?(cur?'url(#bg2)':'url(#bg1)'):'#f1f5f9'}/>
              <text x={PL+i*step+step/2} y={H-7} textAnchor="middle"
                fill={cur?'#7c3aed':'#94a3b8'} fontSize="9.5" fontWeight={cur?'700':'400'}>
                {MO[m-1]}
              </text>
            </g>
          );
        })}
      </svg>
      {hov!==null && (
        <div style={{
          position:'absolute', left:`clamp(90px, ${(PL+hov*step+step/2)/W*100}%, calc(100% - 90px))`, top:'6px',
          transform:'translateX(-50%)', background:'#0f172a',
          borderRadius:'10px', padding:'7px 12px', fontSize:'11px',
          color:'white', pointerEvents:'none', whiteSpace:'normal', width:'max-content', maxWidth:'calc(100% - 16px)', zIndex:20,
          boxShadow:'0 8px 24px rgba(15,23,42,0.25)',
        }}>
          <p style={{color:'#a78bfa',fontWeight:700}}>{MO[data[hov].month-1]} {data[hov].year}</p>
          <p style={{color:'#4ade80',fontWeight:700}}>{fmt(data[hov].revenue)}</p>
        </div>
      )}
    </div>
  );
}

/* ── Donut Chart ───────────────────────────────────────── */
function DonutChart({ paid, pending, cashFixed }) {
  const total = paid+pending+cashFixed||1;
  const R=54, C=2*Math.PI*R, start=C/4;
  const pL=(paid/total)*C, peL=(pending/total)*C, cL=(cashFixed/total)*C;
  const items = [
    {color:'#16a34a',label:'À jour',count:paid},
    {color:'#dc2626',label:'En attente',count:pending},
    {color:'#d97706',label:'Non démarrés',count:cashFixed},
  ];
  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 148 148" width="148" height="148">
        <circle cx="74" cy="74" r={R} fill="none" stroke="#f1f5f9" strokeWidth="18"/>
        <circle cx="74" cy="74" r={R} fill="none" stroke="#16a34a" strokeWidth="18"
          strokeDasharray={`${pL} ${C-pL}`} strokeDashoffset={start}/>
        <circle cx="74" cy="74" r={R} fill="none" stroke="#dc2626" strokeWidth="18"
          strokeDasharray={`${peL} ${C-peL}`} strokeDashoffset={start-pL}/>
        <circle cx="74" cy="74" r={R} fill="none" stroke="#d97706" strokeWidth="18"
          strokeDasharray={`${cL} ${C-cL}`} strokeDashoffset={start-pL-peL}/>
        <text x="74" y="68" textAnchor="middle" fill="#0f172a" fontSize="22" fontWeight="800">{paid+pending+cashFixed}</text>
        <text x="74" y="85" textAnchor="middle" fill="#94a3b8" fontSize="10">abonnements</text>
      </svg>
      <div className="w-full space-y-3">
        {items.map(({color,label,count}) => (
          <div key={label}>
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full inline-block" style={{background:color}}/>
                <span className="text-xs" style={{color:'#64748b'}}>{label}</span>
              </div>
              <span className="text-xs font-bold" style={{color}}>{count}</span>
            </div>
            <div className="h-1.5 rounded-full" style={{background:'#f1f5f9'}}>
              <div style={{width:`${(count/total)*100}%`,height:'100%',background:color,borderRadius:'3px',transition:'width .5s'}}/>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Line Chart ────────────────────────────────────────── */
function LineChart({ data, yr, mo }) {
  const [hov, setHov] = useState(null);
  const W=700, H=140, PL=35, PR=20, PT=15, PB=25;
  const cW=W-PL-PR, cH=H-PT-PB;
  const max = Math.max(...data.map(d=>d.paid_count??0), 1);
  const step = data.length>1 ? cW/(data.length-1) : 0;
  const pts = data.map((d,i) => ({ x:PL+i*step, y:PT+cH-((d.paid_count??0)/max)*cH, ...d }));
  const linePath = smoothCurve(pts);
  const areaPath = pts.length>=2
    ? linePath+` L ${pts[pts.length-1].x.toFixed(1)},${(PT+cH).toFixed(1)} L ${PL},${PT+cH} Z` : '';

  return (
    <div className="relative" style={{userSelect:'none'}}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} >
        <defs>
          <linearGradient id="laG" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(124,58,237,0.12)"/><stop offset="100%" stopColor="rgba(124,58,237,0)"/>
          </linearGradient>
          <linearGradient id="lsG" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#6d28d9"/><stop offset="100%" stopColor="#a78bfa"/>
          </linearGradient>
        </defs>
        {[0,1,2,3].map(i => (
          <line key={i} x1={PL} y1={PT+(i/3)*cH} x2={W-PR} y2={PT+(i/3)*cH} stroke="#e2e8f0" strokeWidth="1"/>
        ))}
        {areaPath && <path d={areaPath} fill="url(#laG)"/>}
        {linePath && <path d={linePath} fill="none" stroke="url(#lsG)" strokeWidth="2.5" strokeLinecap="round"/>}
        {pts.map((pt,i) => {
          const cur = pt.year===yr && pt.month===mo;
          return (
            <g key={i}>
              <circle cx={pt.x} cy={pt.y} r={16} fill="transparent"
                onMouseEnter={()=>setHov(i)} onMouseLeave={()=>setHov(null)} style={{cursor:'pointer'}}/>
              <circle cx={pt.x} cy={pt.y} r={hov===i?6:cur?5:3.5}
                fill={cur?'#7c3aed':'#a78bfa'}
                stroke={hov===i||cur?'rgba(124,58,237,0.25)':'none'} strokeWidth="5"/>
              <text x={pt.x} y={H-5} textAnchor="middle"
                fill={cur?'#7c3aed':'#94a3b8'} fontSize="9.5" fontWeight={cur?'700':'400'}>
                {MO[pt.month-1]}
              </text>
            </g>
          );
        })}
      </svg>
      {hov!==null && (
        <div style={{
          position:'absolute', left:`clamp(90px, ${(PL+hov*step)/W*100}%, calc(100% - 90px))`, top:'-4px',
          transform:'translateX(-50%) translateY(-100%)', background:'#0f172a',
          borderRadius:'10px', padding:'7px 12px', fontSize:'11px',
          color:'white', pointerEvents:'none', whiteSpace:'normal', width:'max-content', maxWidth:'calc(100% - 16px)', zIndex:20,
          boxShadow:'0 8px 24px rgba(15,23,42,0.25)',
        }}>
          <p style={{color:'#a78bfa',fontWeight:700}}>{MO[data[hov].month-1]} {data[hov].year}</p>
          <p style={{color:'#4ade80',fontWeight:700}}>
            {data[hov].paid_count??0} paiement{(data[hov].paid_count??0)>1?'s':''} reçus
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Dashboard ─────────────────────────────────────────── */

function Breakdown({ title, rows }) {
  return <div className="report-card" style={CARD}><h2 className="text-sm font-bold mb-3">{title}</h2>
    {rows.length ? rows.map(row => <div key={row.id} className="breakdown-row py-2 border-b border-slate-100 text-sm">
      <span>{row.label}</span><span className="font-bold text-violet-700">{Number(row.amount).toLocaleString('fr-FR')} FCFA</span>
    </div>) : <p className="text-sm text-slate-500">Aucun encaissement sur cette période.</p>}</div>;
}
function exportReceipts(receipts) {
  const cell = value => {
    let text = String(value ?? '');
    if (/^[=+@\-\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const rows = [['Date','Client','Abonnement','Catégorie','Type','Montant FCFA','Description'],
    ...receipts.map(p => [p.date,p.client_name,p.subscription_name,p.category,p.payment_type,p.amount,p.description])];
  const url = URL.createObjectURL(new Blob(['\uFEFF' + rows.map(r => r.map(cell).join(';')).join('\r\n')], { type:'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = 'encaissements.csv'; a.click(); URL.revokeObjectURL(url);
}
export default function Dashboard() {
  const router = useRouter();
  const today = businessDateKey();
  const [filters, setFilters] = useState({ start: today.slice(0,7)+'-01', end: today, category:'', payment_type:'', client_id:'' });
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const { error, setError, safeAction } = useActionFeedback(setSaving);
  const [confirmPayment, setConfirmPayment] = useState(null);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  // Ignore obsolete responses when users change filters rapidly.
  const requestVersion = useRef(0);
  const load = async () => {
    const version = ++requestVersion.current;
    try {
      const response = await apiFetch('/api/stats?' + new URLSearchParams(filters));
      const data = await response.json();
      if (version === requestVersion.current) { setStats(data); setError(''); }
    } catch (err) { if (version === requestVersion.current) setError(err.message); }
    finally { if (version === requestVersion.current) setLoading(false); }
  };
  useEffect(() => { setLoading(true); load(); }, [filters]);
  useSyncRefresh(load);
  const pay = safeAction(async () => {
    const item = confirmPayment;
    setSaving(true);
    await apiFetch(`/api/chatbots/${item.chatbot_id}/${item.payment_type === 'monthly' ? 'payments' : 'cash-payments'}`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({ amount:item.total_due, cycle_start:item.cycle_start, description:'Régularisation du solde total' }),
    });
    setConfirmPayment(null); await load();
  });
  const field = (key, value) => setFilters(f => ({...f, [key]:value}));
  const activeCount = stats?.totalChatbots || 0;
  const scheduledCount = Math.max(0, activeCount - (stats?.paidCount || 0) - (stats?.pendingCount || 0));
  return <div className="flex min-h-screen bg-slate-100"><Sidebar/>
    <main className="app-main flex-1 min-w-0 md:ml-60 pt-14 pb-20 md:pt-0 md:pb-0">
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-7 space-y-5">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-slate-400">Tableau de bord</p>
          <h1 className="text-2xl font-bold mt-1">Abonnements et encaissements</h1>
          <p className="text-sm text-slate-500 mt-1">Cycles fixes depuis le premier paiement · Mensuel : 30 jours · Annuel : 365 jours · Dates : Cameroun</p>
        </div>
        {error && <div role="alert" className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700">{error} <button className="underline" onClick={load}>Réessayer</button></div>}
        <div style={CARD} className="space-y-3">
          <div className="page-toolbar"><h2 className="font-bold text-sm">Analyser les encaissements</h2><button type="button" aria-expanded={filtersExpanded} aria-controls="financial-filters" onClick={()=>setFiltersExpanded(value=>!value)} className="sm:hidden text-xs font-semibold text-violet-700 rounded-lg bg-violet-50 px-3 py-2">{filtersExpanded ? 'Réduire les filtres' : 'Plus de filtres'}{[filters.category,filters.payment_type,filters.client_id].filter(Boolean).length > 0 && ` (${[filters.category,filters.payment_type,filters.client_id].filter(Boolean).length})`}</button></div>
          <div id="financial-filters" className="grid grid-cols-1 min-[360px]:grid-cols-2 xl:grid-cols-5 gap-3 text-sm">
            <label>Du<input aria-label="Début de période" className="block w-full border border-slate-200 rounded-lg p-2 mt-1" type="date" value={filters.start} max={filters.end} onChange={e=>field('start',e.target.value)}/></label>
            <label>Au<input aria-label="Fin de période" className="block w-full border border-slate-200 rounded-lg p-2 mt-1" type="date" value={filters.end} min={filters.start} max={today} onChange={e=>field('end',e.target.value)}/></label>
            <label className={filtersExpanded ? 'block' : 'hidden sm:block'}>Catégorie<select className="block w-full border border-slate-200 rounded-lg p-2 mt-1" value={filters.category} onChange={e=>field('category',e.target.value)}><option value="">Toutes</option><option value="chatbot">Chatbots</option><option value="application">Applications</option></select></label>
            <label className={filtersExpanded ? 'block' : 'hidden sm:block'}>Paiement<select className="block w-full border border-slate-200 rounded-lg p-2 mt-1" value={filters.payment_type} onChange={e=>field('payment_type',e.target.value)}><option value="">Tous</option><option value="monthly">Mensuel</option><option value="cash_year">Annuel</option><option value="cash_once">Unique</option></select></label>
            <label className={filtersExpanded ? 'block' : 'hidden sm:block'}>Client<select className="block w-full border border-slate-200 rounded-lg p-2 mt-1" value={filters.client_id} onChange={e=>field('client_id',e.target.value)}><option value="">Tous les clients</option>{stats?.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          </div>
          <div className="flex gap-2 flex-wrap text-xs">
            <button className="rounded-lg bg-violet-50 text-violet-700 p-2" onClick={()=>setFilters(f=>({...f,start:today.slice(0,7)+'-01',end:today}))}>Ce mois</button>
            <button className="rounded-lg bg-violet-50 text-violet-700 p-2" onClick={()=>setFilters(f=>({...f,start:today.slice(0,4)+'-01-01',end:today}))}>Cette année</button>
            <button className="rounded-lg bg-violet-50 text-violet-700 p-2" onClick={()=>setFilters(f=>({...f,start:'1900-01-01',end:today}))}>Tout l’historique</button>
          </div>
          <p className="text-xs text-slate-500">Le chiffre d’affaires affiché correspond aux encaissements enregistrés à leur date réelle. Les anciens abonnements annulés restent inclus. Les statuts et soldes ci-dessous portent sur tous les abonnements à ce jour.</p>
        </div>
        {loading && <p role="status" className="text-sm text-violet-700">Actualisation des chiffres…</p>}
        {stats && <>
          <div className="metrics-grid finance-metrics">
            <StatCard icon="💰" label="CA encaissé — période choisie" value={fmt(stats.period.revenue)} color="#16a34a" sub={`${stats.period.paymentCount} versements · ${stats.period.clientCount} clients`}/>
            <StatCard icon="☀" label="CA encaissé — aujourd’hui" value={fmt(stats.revenueToday)} color="#16a34a"/>
            <StatCard icon="🗓" label="CA encaissé — mois en cours" value={fmt(stats.revenueThisMonth)} color="#16a34a"/>
            <StatCard icon="📅" label="CA encaissé — année en cours" value={fmt(stats.revenueThisYear)} color="#7c3aed"/>
            <StatCard icon="💸" label="CA encaissé — tout l’historique" value={fmt(stats.revenueTotal)} color="#d97706"/>
            <StatCard icon="🧾" label="Solde total à recouvrer aujourd’hui" value={fmt(stats.outstandingTotal)} color="#dc2626" sub="Périodes impayées + cycle courant"/>
          </div>
          <div className="metrics-grid">
            <StatCard icon="👥" label="Clients enregistrés" value={stats.totalClients} color="#7c3aed"/>
            <StatCard icon="📋" label="Abonnements suivis" value={stats.totalChatbots} color="#3b82f6" sub={`${stats.paidCount} à jour · ${stats.cancelledCount} annulés à part`}/>
            <StatCard icon="⚠" label="Abonnements expirés" value={stats.overdueCount} color="#dc2626"/>
            <StatCard icon="🔄" label="Tarifs mensuels cumulés / 30 jours" value={fmt(stats.monthlyRecurringRevenue)} color="#64748b" sub={`Tarifs annuels : ${fmt(stats.annualRecurringRevenue)} / 365 j`}/>
          </div>
          {stats.unpricedCount > 0 && <p className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">{stats.unpricedCount} abonnement(s) sans tarif : leurs créances ne peuvent pas être chiffrées. Définissez un tarif pour compléter le suivi.</p>}
          <p className="text-xs text-slate-500">Les tarifs cumulés représentent les contrats suivis, y compris expirés : ce sont des montants théoriques, distincts du CA encaissé.</p>
          <div className="grid xl:grid-cols-3 gap-4">
            <Breakdown title="CA de la période par catégorie" rows={stats.revenueByCategory}/>
            <Breakdown title="CA de la période par type de paiement" rows={stats.revenueByType}/>
            <Breakdown title="CA de la période par client" rows={stats.revenueByClient}/>
          </div>
          <div className="grid xl:grid-cols-5 gap-4">
            <div style={CARD} className="xl:col-span-3"><h2 className="font-bold text-sm">CA encaissé — 12 derniers mois</h2><p className="text-xs text-slate-400 mb-4">Filtres client, catégorie et paiement appliqués · période glissante indépendante des dates choisies</p><BarChart data={stats.revenueByMonth} yr={stats.currentYear} mo={stats.currentMonth}/></div>
            <div style={CARD} className="xl:col-span-2"><h2 className="font-bold text-sm mb-4">Situation de tous les abonnements</h2><DonutChart paid={stats.paidCount} pending={stats.pendingCount} cashFixed={scheduledCount}/></div>
          </div>
          <div style={CARD}><h2 className="font-bold text-sm mb-3">Nombre de versements — 12 derniers mois</h2><LineChart data={stats.revenueByMonth} yr={stats.currentYear} mo={stats.currentMonth}/></div>
          {stats.upcomingList?.length > 0 && <div style={CARD}><h2 className="font-bold text-sm mb-3">Renouvellements dans les 7 prochains jours</h2><div className="space-y-2">{stats.upcomingList.map(s => <Link key={s.id} href={`/clients/${s.client_id}`} className="flex justify-between flex-wrap gap-2 rounded-lg bg-amber-50 p-3 text-sm"><span>{s.client_name} · {s.name}</span><strong>{s.cycle.expiresAt} · dans {s.days} j · {Number(s.monthly_price).toLocaleString('fr-FR')} FCFA</strong></Link>)}</div></div>}
          <div style={CARD}><div className="page-toolbar mb-4"><h2 className="font-bold">À régler · {stats.pendingList.length} abonnements</h2><span className="text-xs text-slate-500">Situation actuelle, tous clients</span></div>
            {stats.pendingList.length === 0 ? <p className="text-sm text-green-700">Tous les abonnements démarrés sont à jour.</p> : <div className="space-y-3">{stats.pendingList.map(s => <div key={s.id} className="border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div><Link href={`/clients/${s.client_id}`} className="font-semibold text-violet-700">{s.client_name} · {s.name}</Link>
                <p className="text-xs text-slate-500 mt-1">{s.cycle_status === 'overdue' ? 'Expiré' : s.cycle_status === 'partial' ? 'Paiement partiel' : 'En attente du premier paiement'}{s.cycle.expiresAt && ` · Échéance : ${s.cycle.expiresAt}`} · {s.category === 'application' ? 'Application' : 'Chatbot'}</p>
                <p className="text-sm mt-1">Solde total : <strong>{Number(s.total_due).toLocaleString('fr-FR')} FCFA</strong>{s.cycle.unpaidCycles > 1 && ` · ${s.cycle.unpaidCycles} cycles à régler`}</p>
              </div>
              {s.total_due > 0 ? <button disabled={loading || saving} onClick={()=>setConfirmPayment(s)} className="bg-green-50 border border-green-200 text-green-700 text-sm rounded-lg p-2 disabled:opacity-50">Enregistrer le règlement</button> : <Link href={`/clients/${s.client_id}`} className="text-sm underline text-violet-700">Définir le tarif</Link>}
            </div>)}</div>}
          </div>
          <div style={CARD}><div className="page-toolbar mb-4"><h2 className="font-bold">Encaissements de la période</h2><button disabled={loading} className="p-2 rounded-lg bg-violet-50 text-violet-700 text-sm disabled:opacity-50" onClick={()=>exportReceipts(stats.receipts)}>Exporter CSV ({stats.receipts.length})</button></div>
            <div className="table-scroll hidden sm:block" tabIndex={0} role="region" aria-label="Journal des encaissements"><table className="receipts-table w-full text-sm text-left"><thead><tr className="text-slate-500 border-b border-slate-200"><th className="py-2">Date</th><th>Client</th><th>Abonnement</th><th className="text-right">Montant</th></tr></thead><tbody>{stats.receipts.slice(0,100).map(p=><tr key={p.id} className="border-b border-slate-100"><td className="py-3 whitespace-nowrap pr-3">{p.date}</td><td className="pr-3"><Link className="text-violet-700" href={`/clients/${p.client_id}`}>{p.client_name}</Link></td><td className="pr-3">{p.subscription_name}</td><td className="text-right whitespace-nowrap font-semibold">{p.amount.toLocaleString('fr-FR')} FCFA</td></tr>)}</tbody></table></div>
            {stats.receipts.length > 0 && <div className="sm:hidden divide-y divide-slate-100">{stats.receipts.slice(0,100).map(p=><div key={p.id} className="py-3 space-y-2"><div className="flex justify-between gap-3 flex-wrap"><span className="text-xs text-slate-500">{p.date}</span><strong className="text-sm text-green-700">{p.amount.toLocaleString('fr-FR')} FCFA</strong></div><Link className="block text-sm font-semibold text-violet-700" href={`/clients/${p.client_id}`}>{p.client_name}</Link><p className="text-xs text-slate-500">{p.subscription_name}</p></div>)}</div>}
            {!stats.receipts.length && <p className="py-4 text-sm text-slate-500">Aucun encaissement sur cette période.</p>}
            {stats.receipts.length>100 && <p className="text-xs text-slate-500 mt-3">100 lignes affichées. L’export contient toute la période.</p>}
          </div>
        </>}
        <Modal isOpen={!!confirmPayment} onClose={()=>{if(!saving)setConfirmPayment(null);}} title="Confirmer un encaissement">
          {confirmPayment && <div className="space-y-4"><p className="text-sm leading-relaxed">Enregistrer <strong>{Number(confirmPayment.total_due).toLocaleString('fr-FR')} FCFA</strong> re?us aujourd?hui pour {confirmPayment.client_name} ? {confirmPayment.name} ? Ce montant r?gle les p?riodes impay?es et le cycle courant.</p>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="flex flex-col-reverse sm:flex-row gap-3"><button disabled={saving} onClick={()=>setConfirmPayment(null)} className="flex-1 rounded-xl bg-slate-100 p-3">Annuler</button><button disabled={saving} onClick={pay} className="flex-1 rounded-xl bg-green-600 text-white p-3 disabled:opacity-50">{saving ? 'Enregistrement?' : 'Confirmer'}</button></div></div>}
        </Modal>
      </div>
    </main>
  </div>;
}
