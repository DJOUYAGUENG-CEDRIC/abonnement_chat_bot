'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';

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
  if (n >= 1_000_000) return (n/1_000_000).toFixed(1).replace(/\.0$/,'') + 'M FCFA';
  if (n >= 1_000)     return (n/1_000).toFixed(1).replace(/\.0$/,'') + 'k FCFA';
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
    <div style={{ ...CARD, padding: '20px' }}>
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
      <p className="text-2xl font-bold" style={{ color: '#0f172a' }}>{value ?? '—'}</p>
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
    <div className="relative" style={{userSelect:'none'}}>
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} overflow="visible">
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
          position:'absolute', left:`${(PL+hov*step+step/2)/W*100}%`, top:'6px',
          transform:'translateX(-50%)', background:'#0f172a',
          borderRadius:'10px', padding:'7px 12px', fontSize:'11px',
          color:'white', pointerEvents:'none', whiteSpace:'nowrap', zIndex:20,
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
    {color:'#16a34a',label:'Payés ce mois',count:paid},
    {color:'#dc2626',label:'En attente',count:pending},
    {color:'#d97706',label:'Cash (unique/annuel)',count:cashFixed},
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
      <svg width="100%" viewBox={`0 0 ${W} ${H}`} overflow="visible">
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
          position:'absolute', left:`${(PL+hov*step)/W*100}%`, top:'-4px',
          transform:'translateX(-50%) translateY(-100%)', background:'#0f172a',
          borderRadius:'10px', padding:'7px 12px', fontSize:'11px',
          color:'white', pointerEvents:'none', whiteSpace:'nowrap', zIndex:20,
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
export default function Dashboard() {
  const router = useRouter();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [togglingId, setTogglingId] = useState(null);

  const load = async () => {
    try {
      const res = await fetch('/api/stats');
      if (res.status===401) { router.push('/login'); return; }
      setStats(await res.json());
    } finally { setLoading(false); }
  };

  const togglePay = async (item) => {
    if (togglingId) return;
    setTogglingId(item.chatbot_id);
    const remaining = Math.max(Number(item.reste ?? item.monthly_price), 0);
    const isCash = item.payment_type === 'cash_once' || item.payment_type === 'cash_year';
    const url = isCash ? `/api/chatbots/${item.chatbot_id}/cash-payments` : `/api/chatbots/${item.chatbot_id}/payments`;
    // cash_year bills on the same rolling cycle as monthly, so it needs cycle_start too;
    // cash_once is a plain cumulative balance with no cycle concept.
    const body = item.payment_type === 'cash_once'
      ? { amount: remaining, description: 'Paiement rapide' }
      : { cycle_start: item.cycle_start, amount: remaining, description: 'Paiement rapide' };
    await fetch(url, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify(body),
    });
    await load();
    setTogglingId(null);
  };

  useEffect(()=>{ load(); },[]);

  const now = new Date();
  const moLabel = `${MO[now.getMonth()]} ${now.getFullYear()}`;

  const revTrend = (() => {
    const rb = stats?.revenueByMonth;
    if (!rb||rb.length<2) return null;
    const cur = rb[rb.length-1]?.revenue??0;
    const prev = rb[rb.length-2]?.revenue??0;
    if (!prev) return null;
    return Math.round(((cur-prev)/prev)*100);
  })();

  const monthlyCount = stats ? stats.totalChatbots-(stats.cashFixedCount??0) : 0;
  const pending = stats ? Math.max(monthlyCount-(stats.paidThisMonth??0),0) : 0;

  return (
    <div className="flex min-h-screen" style={{background:'#f1f5f9'}}>
      <Sidebar/>
      <main className="flex-1 min-w-0 md:ml-60 pt-14 pb-20 md:pt-0 md:pb-0">
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-7 space-y-5">

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{color:'#94a3b8'}}>Tableau de bord</p>
              <h1 className="text-2xl font-bold" style={{color:'#0f172a'}}>Bonjour 👋</h1>
              <p className="text-sm mt-0.5" style={{color:'#64748b'}}>
                Statistiques de <span style={{color:'#7c3aed',fontWeight:600}}>{moLabel}</span>
              </p>
            </div>
            <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold self-start"
              style={{background:'#ede9fe',color:'#6d28d9',border:'1px solid #ddd6fe'}}>
              📅 {moLabel}
            </div>
          </div>

          {/* Stat cards */}
          {loading ? (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              {[1,2,3,4,5].map(i=><div key={i} className="h-28 rounded-2xl animate-pulse" style={{background:'#e2e8f0'}}/>)}
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <StatCard icon="👥" label="Total clients" value={stats?.totalClients} color="#7c3aed"/>
              <StatCard icon="🤖" label="Abonnements actifs" value={stats?.totalChatbots} color="#3b82f6"
                sub={stats?.cashFixedCount?`dont ${stats.cashFixedCount} cash`:undefined}/>
              <StatCard icon="⚠" label="Abonnements expirés" value={stats?.overdueCount ?? 0} color="#dc2626"
                sub={stats?.overdueCount>0?'à régulariser':'aucun'}/>
              <StatCard icon="💰" label={`Revenus ${MO[now.getMonth()]}`} value={fmt(stats?.revenueThisMonth)}
                color="#16a34a" trend={revTrend} sub={revTrend!=null?'vs mois précédent':undefined}/>
              <StatCard icon="💸" label="Revenus totaux" value={fmt(stats?.revenueTotal)} color="#d97706"/>
            </div>
          )}

          {/* Charts row */}
          {!loading && stats && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              <div className="lg:col-span-3" style={CARD}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <p className="text-sm font-bold" style={{color:'#0f172a'}}>Revenus par mois</p>
                    <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>Paiements mensuels + cash</p>
                  </div>
                  <div className="flex items-center gap-3 text-xs" style={{color:'#94a3b8'}}>
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block w-3 h-3 rounded" style={{background:'rgba(124,58,237,0.45)'}}/>Passé
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block w-3 h-3 rounded" style={{background:'#7c3aed'}}/>Courant
                    </span>
                  </div>
                </div>
                <BarChart data={stats.revenueByMonth} yr={stats.currentYear} mo={stats.currentMonth}/>
              </div>
              <div className="lg:col-span-2" style={CARD}>
                <div className="mb-4">
                  <p className="text-sm font-bold" style={{color:'#0f172a'}}>Statut des paiements</p>
                  <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>{moLabel}</p>
                </div>
                <DonutChart paid={stats.paidThisMonth} pending={pending} cashFixed={stats.cashFixedCount??0}/>
              </div>
            </div>
          )}

          {/* Line chart */}
          {!loading && stats?.revenueByMonth?.length>0 && (
            <div style={CARD}>
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-sm font-bold" style={{color:'#0f172a'}}>Courbe de performance</p>
                  <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>Paiements reçus par mois (12 derniers mois)</p>
                </div>
                <div className="flex items-center gap-2 text-xs" style={{color:'#94a3b8'}}>
                  <span className="inline-block w-8 h-0.5 rounded" style={{background:'linear-gradient(90deg,#6d28d9,#a78bfa)'}}/>
                  Paiements reçus
                </div>
              </div>
              <LineChart data={stats.revenueByMonth} yr={stats.currentYear} mo={stats.currentMonth}/>
            </div>
          )}

          {/* Pending list */}
          {stats?.pendingList?.length>0 && (
            <div>
              <div className="flex items-center gap-2 mb-3 flex-wrap">
                <span className="w-2 h-2 rounded-full pulse-dot" style={{background:'#dc2626'}}/>
                <h2 className="text-sm font-bold" style={{color:'#0f172a'}}>À régler</h2>
                <span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{background:'#fee2e2',color:'#dc2626'}}>
                  {stats.pendingList.length}
                </span>
                {stats.overdueCount>0 && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{background:'#fef2f2',color:'#b91c1c',border:'1px solid #fecaca'}}>
                    dont {stats.overdueCount} expiré{stats.overdueCount>1?'s':''}
                  </span>
                )}
              </div>
              <div className="rounded-2xl overflow-hidden" style={{background:'#fff',border:'1px solid #e2e8f0',boxShadow:'0 1px 3px rgba(15,23,42,0.06)'}}>
                <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 text-xs font-bold uppercase tracking-widest"
                  style={{background:'#f8fafc',color:'#94a3b8',borderBottom:'1px solid #e2e8f0'}}>
                  <span className="col-span-3">Client</span><span className="col-span-3">Chatbot</span>
                  <span className="col-span-2">Téléphone</span><span className="col-span-2">Début</span>
                  <span className="col-span-2 text-right">Action</span>
                </div>
                {stats.pendingList.map((item,i)=>{
                  const isOverdue = item.cycle_status === 'overdue';
                  const statusBadge = (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                      style={isOverdue
                        ? {background:'#fee2e2',color:'#dc2626'}
                        : {background:'#fefce8',color:'#ca8a04'}}>
                      {isOverdue?'En attente':'Non payé'}
                    </span>
                  );
                  const payBtn = (
                    <button onClick={()=>togglePay(item)} disabled={togglingId===item.chatbot_id}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all disabled:opacity-50 shrink-0"
                      style={{background:'#dcfce7',border:'1px solid #86efac',color:'#16a34a'}}
                      onMouseEnter={e=>{if(!togglingId)e.currentTarget.style.background='#bbf7d0';}}
                      onMouseLeave={e=>{e.currentTarget.style.background='#dcfce7';}}>
                      {togglingId===item.chatbot_id?'...':'✓ Marquer payé'}
                    </button>
                  );
                  return (
                    <div key={item.chatbot_id}>
                      {/* Desktop row */}
                      <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3.5 items-center transition-colors"
                        style={{borderBottom:i<stats.pendingList.length-1?'1px solid #f1f5f9':'none'}}
                        onMouseEnter={e=>e.currentTarget.style.background='#f8fafc'}
                        onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                        <div className="col-span-3">
                          <Link href={`/clients/${item.client_id}`} className="text-sm font-semibold hover:underline" style={{color:'#7c3aed'}}>
                            {item.client_name}
                          </Link>
                        </div>
                        <div className="col-span-3 text-sm flex items-center gap-1.5 flex-wrap" style={{color:'#0f172a'}}>
                          {item.chatbot_name}
                          {item.url&&<a href={item.url} target="_blank" rel="noopener noreferrer" className="hover:opacity-70 text-xs" style={{color:'#3b82f6'}}>↗</a>}
                          {statusBadge}
                        </div>
                        <div className="col-span-2 text-sm" style={{color:'#64748b'}}>{item.client_phone}</div>
                        <div className="col-span-2 text-xs" style={{color:'#94a3b8'}}>
                          {item.subscription_start?new Date(item.subscription_start).toLocaleDateString('fr-FR'):'—'}
                        </div>
                        <div className="col-span-2 flex justify-end">{payBtn}</div>
                      </div>

                      {/* Mobile card */}
                      <div className="md:hidden px-4 py-3 flex items-center justify-between gap-3"
                        style={{borderBottom:i<stats.pendingList.length-1?'1px solid #f1f5f9':'none'}}>
                        <div className="min-w-0">
                          <Link href={`/clients/${item.client_id}`} className="text-sm font-semibold hover:underline" style={{color:'#7c3aed'}}>
                            {item.client_name}
                          </Link>
                          <p className="text-xs mt-0.5 truncate" style={{color:'#0f172a'}}>{item.chatbot_name}</p>
                          <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>{item.client_phone}</p>
                          <div className="mt-1">{statusBadge}</div>
                        </div>
                        {payBtn}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {stats?.pendingCount===0&&!loading&&(
            <div className="rounded-2xl p-6 text-center"
              style={{background:'#f0fdf4',border:'1px solid #bbf7d0'}}>
              <p className="text-3xl mb-2">🎉</p>
              <p className="font-bold text-sm" style={{color:'#15803d'}}>Tous les abonnements sont à jour !</p>
              <p className="text-xs mt-1" style={{color:'#64748b'}}>Aucun paiement en attente.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
