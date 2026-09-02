'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import Modal from '@/components/Modal';

const INPUT = {
  background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px',
  color: '#0f172a', padding: '10px 14px', fontSize: '14px', width: '100%', outline: 'none',
};
const SELECT = { ...INPUT, cursor: 'pointer', colorScheme: 'light' };
const onFocus = e => { e.target.style.borderColor = '#7c3aed'; e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.1)'; };
const onBlur  = e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; };

function PlusIcon()   { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="w-4 h-4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>; }
function SearchIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>; }
function LinkIcon()   { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>; }
function AppIcon()    { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="18" x2="16" y2="18"/></svg>; }

export default function ApplicationsPage() {
  const router = useRouter();
  const [apps,     setApps]     = useState([]);
  const [clients,  setClients]  = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [search,   setSearch]   = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    client_id:'', name:'', url:'', subscription_start:'',
    subscription_end:'', monthly_price:'', payment_type:'monthly',
  });
  const [saving, setSaving] = useState(false);
  const now = new Date();

  const fetchData = async () => {
    try {
      const [appRes,clRes] = await Promise.all([fetch('/api/chatbots?category=application'),fetch('/api/clients')]);
      if (appRes.status===401||clRes.status===401) { router.push('/login'); return; }
      setApps((await appRes.json()).chatbots ?? []);
      setClients((await clRes.json()).clients ?? []);
    } finally { setLoading(false); }
  };

  useEffect(()=>{ fetchData(); },[]);

  const openAdd = () => {
    setForm({ client_id:'', name:'', url:'', subscription_start:now.toISOString().split('T')[0],
              subscription_end:'', monthly_price:'', payment_type:'monthly' });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault(); setSaving(true);
    await fetch('/api/chatbots', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ ...form, client_id:Number(form.client_id), category:'application',
        subscription_end:form.subscription_end||null,
        monthly_price:form.monthly_price?Number(form.monthly_price):0 }),
    });
    setModalOpen(false); setSaving(false); fetchData();
  };

  const filtered = apps.filter(a =>
    a.name.toLowerCase().includes(search.toLowerCase()) ||
    a.client_name.toLowerCase().includes(search.toLowerCase())
  );
  const monthlyApps = filtered.filter(a=>a.payment_type==='monthly');
  const paidCount   = monthlyApps.filter(a=>a.cycle?.status==='paid').length;
  const unpaidCount = monthlyApps.filter(a=>a.cycle?.status!=='paid').length;

  return (
    <div className="flex min-h-screen" style={{ background:'#f1f5f9' }}>
      <Sidebar/>
      <main className="flex-1 min-w-0 md:ml-60 pt-14 pb-20 md:pt-0 md:pb-0">
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-5">

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{color:'#94a3b8'}}>Gestion</p>
              <h1 className="text-2xl font-bold" style={{color:'#0f172a'}}>Applications</h1>
              <p className="text-sm mt-0.5" style={{color:'#64748b'}}>
                {apps.length} application{apps.length!==1?'s':''} enregistrée{apps.length!==1?'s':''}
                {monthlyApps.length>0&&(
                  <span> · <span style={{color:'#16a34a',fontWeight:600}}>{paidCount} payée{paidCount!==1?'s':''}</span> · <span style={{color:'#dc2626',fontWeight:600}}>{unpaidCount} en attente</span> ce mois</span>
                )}
              </p>
            </div>
            <button onClick={openAdd}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white shrink-0"
              style={{background:'linear-gradient(135deg,#7c3aed,#4f46e5)',boxShadow:'0 4px 12px rgba(124,58,237,0.3)'}}>
              <PlusIcon/> Ajouter une application
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{color:'#94a3b8'}}><SearchIcon/></span>
            <input type="text" placeholder="Rechercher par nom d'application ou client..."
              value={search} onChange={e=>setSearch(e.target.value)}
              className="w-full text-sm" style={{...INPUT,paddingLeft:'38px'}} onFocus={onFocus} onBlur={onBlur}/>
          </div>

          {loading ? (
            <div className="space-y-3">{[1,2,3].map(i=><div key={i} className="h-20 rounded-xl animate-pulse" style={{background:'#e2e8f0'}}/>)}</div>
          ) : filtered.length===0 ? (
            <div className="text-center py-20" style={{color:'#94a3b8'}}>
              {search?'Aucune application ne correspond.':'Aucune application. Cliquez sur "Ajouter une application".'}
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden"
              style={{background:'#fff',border:'1px solid #e2e8f0',boxShadow:'0 1px 3px rgba(15,23,42,0.06)'}}>
              <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-3 text-xs font-bold uppercase tracking-widest"
                style={{background:'#f8fafc',color:'#94a3b8',borderBottom:'1px solid #e2e8f0'}}>
                <span className="col-span-3">Application</span>
                <span className="col-span-3">Client</span>
                <span className="col-span-2 text-center">Prix</span>
                <span className="col-span-2 text-center">Type</span>
                <span className="col-span-2 text-center">Statut</span>
              </div>

              {filtered.map((a,i)=>{
                const isExp = a.subscription_end && new Date(a.subscription_end)<now;
                const appBlock = (
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{background:'#ede9fe',color:'#7c3aed'}}><AppIcon/></div>
                    <div className="min-w-0">
                      <Link href={`/clients/${a.client_id}`} className="text-sm font-semibold hover:underline truncate block" style={{color:'#7c3aed'}}>{a.name}</Link>
                      {a.url&&<a href={a.url} target="_blank" rel="noopener noreferrer"
                        className="flex items-center gap-1 text-[11px] mt-0.5 hover:opacity-70"
                        style={{color:'#3b82f6'}}><LinkIcon/> lien</a>}
                    </div>
                  </div>
                );
                const priceBlock = Number(a.monthly_price)>0
                  ? <span className="text-sm font-bold" style={{color:'#0f172a'}}>{Number(a.monthly_price).toLocaleString('fr-FR')} FCFA</span>
                  : <span className="text-xs" style={{color:'#cbd5e1'}}>—</span>;
                const typeBadge = a.payment_type==='cash_once'
                  ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{background:'#fef3c7',color:'#d97706',border:'1px solid #fde68a'}}>Cash unique</span>
                  : a.payment_type==='cash_year'
                  ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{background:'#fef3c7',color:'#b45309',border:'1px solid #fde68a'}}>Cash annuel</span>
                  : <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{background:'#ede9fe',color:'#7c3aed',border:'1px solid #ddd6fe'}}>Mensuel</span>;
                const cashPrice = Number(a.monthly_price)||0;
                const cashPaid = Number(a.cash_paid_amount)||0;
                const cashFull = cashPrice>0 ? cashPaid>=cashPrice : cashPaid>0;
                const cashPartial = cashPaid>0 && !cashFull;
                const cashReste = Math.max(cashPrice-cashPaid,0);
                const statusBadge = a.payment_type==='cash_once'
                  ? cashFull
                    ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#dcfce7',color:'#16a34a',border:'1px solid #86efac'}}>✓ Définitif</span>
                    : cashPartial
                    ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fef3c7',color:'#d97706',border:'1px solid #fde68a'}}>◐ Reste {cashReste.toLocaleString('fr-FR')}</span>
                    : <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fee2e2',color:'#dc2626',border:'1px solid #fca5a5'}}>En attente</span>
                  : a.payment_type==='cash_year'
                  ? isExp
                    ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{color:'#dc2626',background:'#fee2e2',border:'1px solid #fca5a5'}}>⚠ Expiré</span>
                    : cashFull
                    ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{color:'#d97706',background:'#fef3c7',border:'1px solid #fde68a'}}>
                        {a.subscription_end?new Date(a.subscription_end).toLocaleDateString('fr-FR',{month:'short',year:'numeric'}):'Annuel'}
                      </span>
                    : cashPartial
                    ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fef3c7',color:'#d97706',border:'1px solid #fde68a'}}>◐ Reste {cashReste.toLocaleString('fr-FR')}</span>
                    : <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fee2e2',color:'#dc2626',border:'1px solid #fca5a5'}}>En attente</span>
                  : a.cycle?.status==='paid'
                  ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#dcfce7',color:'#16a34a',border:'1px solid #86efac'}}>✓ Payé</span>
                  : a.cycle?.status==='partial'
                  ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fffbeb',color:'#d97706',border:'1px solid #fde68a'}}>◐ Partiel</span>
                  : a.cycle?.status==='overdue'
                  ? <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fee2e2',color:'#dc2626',border:'1px solid #fca5a5'}}>✗ En attente</span>
                  : <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{background:'#fefce8',color:'#ca8a04',border:'1px solid #fde047'}}>○ Non payé</span>;
                return (
                  <div key={a.id}>
                    {/* Desktop row */}
                    <div className="hidden md:grid grid-cols-12 gap-4 px-5 py-4 items-center transition-colors"
                      style={{borderBottom:i<filtered.length-1?'1px solid #f1f5f9':'none'}}
                      onMouseEnter={e=>e.currentTarget.style.background='#f8fafc'}
                      onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                      <div className="col-span-3">{appBlock}</div>
                      <div className="col-span-3">
                        <Link href={`/clients/${a.client_id}`} className="text-sm font-medium hover:underline" style={{color:'#0f172a'}}>
                          {a.client_name}
                        </Link>
                        <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>{a.client_phone}</p>
                      </div>
                      <div className="col-span-2 text-center">{priceBlock}</div>
                      <div className="col-span-2 flex justify-center">{typeBadge}</div>
                      <div className="col-span-2 flex justify-center">{statusBadge}</div>
                    </div>

                    {/* Mobile card */}
                    <div className="md:hidden px-4 py-3.5 flex flex-col gap-2.5"
                      style={{borderBottom:i<filtered.length-1?'1px solid #f1f5f9':'none'}}>
                      <div className="flex items-start justify-between gap-3">
                        {appBlock}
                        {priceBlock}
                      </div>
                      <Link href={`/clients/${a.client_id}`} className="text-sm font-medium hover:underline" style={{color:'#0f172a'}}>
                        {a.client_name}
                        <span className="text-xs font-normal ml-2" style={{color:'#94a3b8'}}>{a.client_phone}</span>
                      </Link>
                      <div className="flex items-center gap-2 flex-wrap">{typeBadge}{statusBadge}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <Modal isOpen={modalOpen} onClose={()=>setModalOpen(false)} title="Ajouter une application" maxWidth="max-w-lg">
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Client *</label>
            <select value={form.client_id} onChange={e=>setForm({...form,client_id:e.target.value})}
              required style={SELECT} onFocus={onFocus} onBlur={onBlur}>
              <option value="">-- Sélectionner un client --</option>
              {clients.map(c=><option key={c.id} value={c.id}>{c.name} ({c.phone})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Nom de l'application *</label>
            <input type="text" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}
              required placeholder="Ex: Mon App Mobile..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Lien de l'application</label>
            <input type="url" value={form.url} onChange={e=>setForm({...form,url:e.target.value})}
              placeholder="https://..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Date de début *</label>
              <input type="date" value={form.subscription_start} onChange={e=>setForm({...form,subscription_start:e.target.value})}
                required style={{...INPUT,colorScheme:'light'}} onFocus={onFocus} onBlur={onBlur}/>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Date de fin</label>
              <input type="date" value={form.subscription_end} onChange={e=>setForm({...form,subscription_end:e.target.value})}
                style={{...INPUT,colorScheme:'light'}} onFocus={onFocus} onBlur={onBlur}/>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Mode de paiement *</label>
            <select value={form.payment_type} onChange={e=>setForm({...form,payment_type:e.target.value})}
              style={SELECT} onFocus={onFocus} onBlur={onBlur}>
              <option value="monthly">Abonnement mensuel</option>
              <option value="cash_once">Cash définitif (paiement unique)</option>
              <option value="cash_year">Cash annuel (paiement à l'année)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>
              {form.payment_type==='monthly'?'Prix mensuel (FCFA)':'Montant (FCFA)'}
            </label>
            <input type="number" min="0" value={form.monthly_price}
              onChange={e=>setForm({...form,monthly_price:e.target.value})}
              placeholder="0" style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium"
              style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Annuler</button>
            <button type="submit" disabled={saving}
              className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
              style={{background:'linear-gradient(135deg,#7c3aed,#4f46e5)'}}>
              {saving?'Enregistrement...':'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
