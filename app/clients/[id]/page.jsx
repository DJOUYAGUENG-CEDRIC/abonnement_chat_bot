'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import { apiFetch, useSyncRefresh, useActionFeedback } from '@/lib/client-api';
import Modal from '@/components/Modal';
import { toDateKey, businessDateKey, formatBusinessDate } from '@/lib/billing';

const INPUT = {
  background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px',
  color: '#0f172a', padding: '10px 14px', fontSize: '14px', width: '100%', outline: 'none',
};
const SELECT = { ...INPUT, cursor: 'pointer', colorScheme: 'light' };
const onFocus = e => { e.target.style.borderColor = '#7c3aed'; e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.1)'; };
const onBlur  = e => { e.target.style.borderColor = '#e2e8f0'; e.target.style.boxShadow = 'none'; };

function fmtAmount(v) {
  const n = Number(v);
  if (!n) return '';
  return n.toLocaleString('fr-FR') + ' FCFA';
}
function fmtCycleDate(d) {
  return formatBusinessDate(d, { day: '2-digit', month: 'short', year: 'numeric' });
}
const STATUS_STYLE = {
  paid:    { label: '✓ Payé',           color: '#16a34a', bg: '#f0fdf4', border: '#bbf7d0' },
  partial: { label: '◐ Paiement partiel', color: '#d97706', bg: '#fffbeb', border: '#fde68a' },
  due:     { label: '○ Non payé',        color: '#ca8a04', bg: '#fefce8', border: '#fde047' },
  overdue: { label: '✗ Expiré',      color: '#dc2626', bg: '#fef2f2', border: '#fecaca' },
};
const STATUS_BTN = {
  paid: { label: 'Gérer le paiement', gradient: 'linear-gradient(135deg,#16a34a,#15803d)' },
  partial: { label: 'Compléter le paiement', gradient: 'linear-gradient(135deg,#d97706,#b45309)' },
  due: { label: '✓ Marquer payé', gradient: 'linear-gradient(135deg,#ca8a04,#a16207)' },
  overdue: { label: '⚠ Régulariser', gradient: 'linear-gradient(135deg,#dc2626,#b91c1c)' },
};

function EditIcon()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>; }
function TrashIcon() { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>; }
function PlusIcon()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="w-4 h-4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>; }
function LinkIcon()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3.5 h-3.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>; }
function GithubIcon() { return <svg viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.79-.25.79-.55 0-.27-.01-1.16-.02-2.11-3.2.7-3.88-1.36-3.88-1.36-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.19-1.49 3.15-1.18 3.15-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .3.21.66.8.55A11.5 11.5 0 0 0 23.5 12c0-6.35-5.15-11.5-11.5-11.5Z"/></svg>; }
function CashIcon()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/></svg>; }
function AppIcon()   { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="18" x2="16" y2="18"/></svg>; }
function BanIcon()   { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><circle cx="12" cy="12" r="10"/><line x1="4.9" y1="4.9" x2="19.1" y2="19.1"/></svg>; }
function PlayIcon()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4"><polygon points="5 3 19 12 5 21 5 3"/></svg>; }

export default function ClientDetailPage({ params }) {
  const { id } = use(params);
  const router  = useRouter();

  const [client,   setClient]   = useState(null);
  const [chatbots, setChatbots] = useState([]);
  const [referredClients, setReferredClients] = useState([]);
  const [allClients, setAllClients] = useState([]);
  const [loading,  setLoading]  = useState(true);

  const [editClientModal,    setEditClientModal]    = useState(false);
  const [clientForm,         setClientForm]         = useState({ name:'', phone:'', notes:'', referred_by_id:'', referred_by_name:'' });
  const [referredMode,       setReferredMode]       = useState('none');
  const [deleteClientConfirm,setDeleteClientConfirm]= useState(false);

  const [chatbotModal,       setChatbotModal]       = useState(false);
  const [editingChatbot,     setEditingChatbot]     = useState(null);
  const [chatbotForm,        setChatbotForm]        = useState({ name:'', url:'', github_url:'', category:'chatbot', subscription_start:'', subscription_end:'', monthly_price:'', payment_type:'monthly' });
  const [deleteChatbotConfirm,setDeleteChatbotConfirm] = useState(null);
  const [cancelConfirm,      setCancelConfirm]      = useState(null);

  const [payModal, setPayModal] = useState(null); // { cb, cycleStart, cycleEnd }
  const [payForm,  setPayForm]  = useState({ price:'', amount:'', description:'', paid_at:businessDateKey() });
  const [deletePaymentConfirm, setDeletePaymentConfirm] = useState(null);
  const [cashModal,     setCashModal]     = useState(null);
  const [cashForm,      setCashForm]      = useState({ price:'', amount:'', description:'', paid_at:'' });
  const [deleteCashConfirm, setDeleteCashConfirm] = useState(null);

  const [saving,     setSaving]     = useState(false);
  const { error, setError, safeAction } = useActionFeedback(setSaving);

  const fetchData = async () => {
    try {
      const res = await apiFetch(`/api/clients/${id}`);
      if (res.status===401) { router.push('/login'); return null; }
      if (res.status===404) { router.push('/clients'); return null; }
      const data = await res.json();
      setClient(data.client);
      setChatbots(data.chatbots??[]);
      setReferredClients(data.referredClients??[]);
      return data;
    } catch (err) { setError(err.message); return null; } finally { setLoading(false); }
  };

  const fetchAllClients = async () => {
    const res = await apiFetch('/api/clients');
    if (res.status===401) return;
    const data = await res.json();
    setAllClients((data.clients??[]).filter(c=>String(c.id)!==String(id)));
  };

  useSyncRefresh(fetchData);
  useEffect(()=>{ fetchData(); fetchAllClients().catch(err=>setError(err.message)); },[id]);

  /* Client */
  const openEditClient = () => {
    setClientForm({
      name:client.name, phone:client.phone, notes:client.notes??'',
      referred_by_id:client.referred_by_id??'', referred_by_name:client.referred_by_name??'',
    });
    setReferredMode(client.referred_by_id ? 'client' : client.referred_by_name ? 'text' : 'none');
    setEditClientModal(true);
  };
  const saveClient = safeAction(async e => {
    e.preventDefault(); setSaving(true);
    const body = {
      ...clientForm,
      referred_by_id: referredMode==='client' ? clientForm.referred_by_id || null : null,
      referred_by_name: referredMode==='text' ? clientForm.referred_by_name : '',
    };
    await apiFetch(`/api/clients/${id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    setEditClientModal(false); setSaving(false); fetchData();
  });
  const deleteClient = safeAction(async () => { await apiFetch(`/api/clients/${id}`,{method:'DELETE'}); router.push('/clients'); });

  /* Chatbots */
  const openAddChatbot  = (category='chatbot') => { setEditingChatbot(null); setChatbotForm({name:'',url:'',github_url:'',category,subscription_start:businessDateKey(),subscription_end:'',monthly_price:'',payment_type:'monthly'}); setChatbotModal(true); };
  const openEditChatbot = cb => { setEditingChatbot(cb); setChatbotForm({name:cb.name,url:cb.url??'',github_url:cb.github_url??'',category:cb.category??'chatbot',subscription_start:cb.subscription_start?.split('T')[0]??'',subscription_end:cb.subscription_end?.split('T')[0]??'',monthly_price:cb.monthly_price??'',payment_type:cb.payment_type??'monthly'}); setChatbotModal(true); };
  const saveChatbot = safeAction(async e => {
    e.preventDefault(); setSaving(true);
    const body = { ...chatbotForm, client_id:Number(id), subscription_end:chatbotForm.subscription_end||null, monthly_price:chatbotForm.monthly_price?Number(chatbotForm.monthly_price):0, payment_type:chatbotForm.payment_type };
    if (editingChatbot) await apiFetch(`/api/chatbots/${editingChatbot.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    else await apiFetch('/api/chatbots',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    setChatbotModal(false); setSaving(false); fetchData();
  });
  const deleteChatbot = safeAction(async cbId => { await apiFetch(`/api/chatbots/${cbId}`,{method:'DELETE'}); setDeleteChatbotConfirm(null); fetchData(); });

  const cancelSubscription = safeAction(async () => {
    const cb = cancelConfirm;
    setCancelConfirm(null);
    await apiFetch(`/api/chatbots/${cb.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({cancelled:!cb.cancelled_at})});
    fetchData();
  });

  /* Paiements par cycle glissant : mensuel = 30 jours (table payments),
     cash annuel = 365 jours (table cash_payments, colonne cycle_start). */
  const isCyclable = cb => cb.payment_type==='monthly' || cb.payment_type==='cash_year';
  const cycleEndpoint = cb => cb.payment_type==='monthly' ? 'payments' : 'cash-payments';
  const cyclePaymentsSource = cb => [...(cb.payments??[]), ...(cb.cash_payments??[])];
  const cyclePayments = cb => cyclePaymentsSource(cb).sort((a,b)=>(b.payment_date||'').localeCompare(a.payment_date||''));
  const cyclePaymentsTotal = (cb, start) => {
    if (!cb.cycle?.firstPaymentDate) return 0;
    const days = cb.payment_type === 'cash_year' ? 365 : 30;
    const index = Math.round((Date.parse(start)-Date.parse(cb.cycle.firstPaymentDate))/86400000/days);
    const price = Number(cb.monthly_price)||0;
    return Math.max(0, Math.min(price, cb.cycle.totalPaid - index * price));
  };

  const openPayModal = (cb, cycleStart, cycleEnd) => {
    setPayModal({ cb, cycleStart: toDateKey(cycleStart), cycleEnd: toDateKey(cycleEnd) });
    setPayForm({ price: cb.monthly_price??'', amount:'', description:'', paid_at:businessDateKey() });
  };

  const addInstallment = safeAction(async e => {
    e.preventDefault();
    setSaving(true);
    const { cb, cycleStart, cycleEnd } = payModal;
    const newPrice = Number(payForm.price)||0;
    if (newPrice !== Number(cb.monthly_price)) {
      await apiFetch(`/api/chatbots/${cb.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        name: cb.name, url: cb.url??'', github_url: cb.github_url??'', category: cb.category??'chatbot',
        subscription_start: cb.subscription_start?.split('T')[0]??cb.subscription_start,
        subscription_end: cb.subscription_end?.split('T')[0]??null,
        monthly_price: newPrice, payment_type: cb.payment_type,
      })});
    }
    const amt = Number(payForm.amount)||0;
    if (amt>0) {
      await apiFetch(`/api/chatbots/${cb.id}/${cycleEndpoint(cb)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        cycle_start: cycleStart, amount:amt, description:payForm.description, paid_at:payForm.paid_at,
      })});
    }
    setPayForm(form => ({ ...form, amount:'', description:'' }));
    const data = await fetchData();
    setSaving(false);
    const updatedCb = data?.chatbots?.find(c=>c.id===cb.id);
    if (updatedCb) {
      setPayModal(m => (m && m.cb.id===cb.id && m.cycleStart===cycleStart) ? { cb:updatedCb, cycleStart, cycleEnd } : m);
      setPayForm({ price:updatedCb.monthly_price??'', amount:'', description:'', paid_at:businessDateKey() });
    }
  });

  const deleteInstallment = safeAction(async () => {
    const { cbId, paymentId, source } = deletePaymentConfirm;
    setDeletePaymentConfirm(null);
    await apiFetch(`/api/chatbots/${cbId}/${source === 'cash' ? 'cash-payments' : 'payments'}?${source === 'cash' ? 'cash_id' : 'payment_id'}=${paymentId}`,{method:'DELETE'});
    const data = await fetchData();
    const updatedCb = data?.chatbots?.find(c=>c.id===cbId);
    if (updatedCb) setPayModal(m => (m && m.cb.id===cbId) ? { ...m, cb:updatedCb } : m);
  });

  /* Paiement cash unique (cash_once) — solde cumulatif, sans notion de cycle */
  const cashTotal = cb => cb.cycle?.totalPaid ?? 0;

  const openCashModal = cb => {
    setCashForm({ price: cb.monthly_price??'', amount:'', description:'', paid_at:businessDateKey() });
    setCashModal(cb);
  };

  const saveCashPayment = safeAction(async e => {
    e.preventDefault();
    setSaving(true);
    const cb = cashModal;
    const newPrice = Number(cashForm.price)||0;
    if (newPrice !== Number(cb.monthly_price)) {
      await apiFetch(`/api/chatbots/${cb.id}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        name: cb.name, url: cb.url??'', github_url: cb.github_url??'', category: cb.category??'chatbot',
        subscription_start: cb.subscription_start?.split('T')[0]??cb.subscription_start,
        subscription_end: cb.subscription_end?.split('T')[0]??null,
        monthly_price: newPrice, payment_type: cb.payment_type,
      })});
    }
    const amt = Number(cashForm.amount)||0;
    if (amt>0) {
      await apiFetch(`/api/chatbots/${cb.id}/cash-payments`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        amount:amt, description:cashForm.description, paid_at:cashForm.paid_at,
      })});
    }
    setCashForm(form => ({ ...form, amount:'', description:'' }));
    const data = await fetchData();
    setSaving(false);
    const updatedCb = data?.chatbots?.find(c=>c.id===cb.id);
    if (updatedCb) {
      setCashModal(m => (m && m.id===cb.id) ? updatedCb : m);
      setCashForm(f => ({ ...f, price: updatedCb.monthly_price??'', amount:'', description:'' }));
    }
  });

  const deleteCashPayment = safeAction(async () => {
    const {cbId,cashId} = deleteCashConfirm;
    setDeleteCashConfirm(null);
    await apiFetch(`/api/chatbots/${cbId}/cash-payments?cash_id=${cashId}`,{method:'DELETE'});
    const data = await fetchData();
    const updatedCb = data?.chatbots?.find(c=>c.id===cbId);
    if (updatedCb) setCashModal(m => (m && m.id===cbId) ? updatedCb : m);
  });

  const botItems = chatbots.filter(cb=>cb.category!=='application');
  const appItems = chatbots.filter(cb=>cb.category==='application');

  const paymentHistory = chatbots.flatMap(cb => [
    ...(cb.payments??[]).map(p => ({ id:`m-${p.id}`, date:p.payment_date || p.paid_at, amount:Number(p.amount), chatbotName:cb.name, type:'monthly', description:p.description })),
    ...(cb.cash_payments??[]).map(p => ({ id:`c-${p.id}`, date:p.paid_at, amount:Number(p.amount), chatbotName:cb.name, type:cb.payment_type, description:p.description })),
  ]).sort((a,b)=> new Date(b.date) - new Date(a.date));
  const totalPaid = paymentHistory.reduce((s,p)=>s+p.amount,0);

  const renderItem = (cb) => {
    const cashPayments = cb.cash_payments??[];
    const cyclable = isCyclable(cb);
    const cycle = cb.cycle; // { status, cycleStart, cycleEnd, paidAmount, reste } — monthly (30d) or cash_year (365d)
    const cycleStatus = cycle?.status;
    const cycleSty = STATUS_STYLE[cycleStatus] || STATUS_STYLE.due;
    const cycleBtn = STATUS_BTN[cycleStatus] || STATUS_BTN.due;
    const recentCycles = cyclable ? (cycle?.recentCycles || []) : [];
    const historyLabel = cb.payment_type==='cash_year' ? 'Historique — 6 derniers cycles (annuels)' : 'Historique — 6 derniers cycles (30 jours)';

    const isCashOnce = cb.payment_type==='cash_once';
    const cashPrice = Number(cb.monthly_price)||0;
    const cashPaid = cashTotal(cb);
    const cashFull = cb.cycle?.status === 'paid';
    const cashPartial = cashPaid>0 && !cashFull;
    const cashReste = Math.max(cashPrice-cashPaid,0);
    const cashOnceStatus = cashFull ? 'paid' : cashPartial ? 'partial' : 'due';
    const cashSty = STATUS_STYLE[cashOnceStatus];
    const cashBtn = STATUS_BTN[cashOnceStatus];

    const isCancelled = !!cb.cancelled_at;
    const showExpired = !isCancelled && cyclable && cycleStatus==='overdue';

    return (
      <div key={cb.id} className="rounded-2xl p-4 md:p-5"
        style={{
          background: isCancelled?'#f8fafc':'#fff',
          border:`1px solid ${showExpired?'#fecaca':'#e2e8f0'}`,
          boxShadow:'0 1px 3px rgba(15,23,42,0.06)',
          opacity: isCancelled?0.75:1,
        }}>

        {/* Top row */}
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold" style={{color:'#0f172a'}}>{cb.name}</h3>
              {isCancelled
                ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{background:'#e2e8f0',color:'#64748b'}}>Annulé le {formatBusinessDate(cb.cancelled_at)}</span>
                : showExpired&&<span className="px-2 py-0.5 rounded-full text-[10px] font-bold" style={{background:'#fee2e2',color:'#dc2626'}}>Expiré</span>}
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              {cb.url&&<a href={cb.url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs mt-1 hover:opacity-70" style={{color:'#3b82f6'}}>
                <LinkIcon/> {cb.url.length>45?cb.url.slice(0,45)+'…':cb.url}
              </a>}
              {cb.github_url&&<a href={cb.github_url} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs mt-1 hover:opacity-70" style={{color:'#64748b'}}>
                <GithubIcon/> GitHub
              </a>}
            </div>
            <div className="flex items-center gap-x-4 gap-y-1 mt-2 text-xs flex-wrap" style={{color:'#94a3b8'}}>
              <span>Début : <span style={{color:'#0f172a',fontWeight:600}}>{cb.subscription_start?formatBusinessDate(cb.subscription_start):'—'}</span></span>
              {cyclable && cycle && !isCancelled && (
                <span>Échéance : <span style={{color:cycleStatus==='overdue'?'#dc2626':'#0f172a',fontWeight:600}}>{cycle.expiresAt ? fmtCycleDate(cycle.expiresAt) : 'Après le premier paiement'}</span></span>
              )}
              {Number(cb.monthly_price)>0&&<span>{cb.payment_type==='monthly'?'Prix':'Montant'} : <span style={{color:'#7c3aed',fontWeight:700}}>{Number(cb.monthly_price).toLocaleString('fr-FR')} FCFA{cb.payment_type==='monthly'?'/mois':cb.payment_type==='cash_year'?'/an':''}</span></span>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button aria-label={`Modifier ${cb.name}`} onClick={()=>openEditChatbot(cb)}
              className="w-10 h-10 sm:w-9 sm:h-9 shrink-0 rounded-lg flex items-center justify-center transition-all"
              style={{background:'#ede9fe',color:'#7c3aed'}}
              onMouseEnter={e=>e.currentTarget.style.background='#ddd6fe'}
              onMouseLeave={e=>e.currentTarget.style.background='#ede9fe'}><EditIcon/></button>
            <button onClick={()=>setCancelConfirm(cb)} title={isCancelled?"Réactiver l'abonnement":"Annuler l'abonnement"}
              className="w-10 h-10 sm:w-9 sm:h-9 shrink-0 rounded-lg flex items-center justify-center transition-all"
              style={isCancelled?{background:'#dcfce7',color:'#16a34a'}:{background:'#fef3c7',color:'#b45309'}}
              onMouseEnter={e=>e.currentTarget.style.background=isCancelled?'#bbf7d0':'#fde68a'}
              onMouseLeave={e=>e.currentTarget.style.background=isCancelled?'#dcfce7':'#fef3c7'}>
              {isCancelled?<PlayIcon/>:<BanIcon/>}
            </button>
            <button aria-label={`Supprimer ${cb.name}`} onClick={()=>setDeleteChatbotConfirm(cb)}
              className="w-10 h-10 sm:w-9 sm:h-9 shrink-0 rounded-lg flex items-center justify-center transition-all"
              style={{background:'#fee2e2',color:'#dc2626'}}
              onMouseEnter={e=>e.currentTarget.style.background='#fecaca'}
              onMouseLeave={e=>e.currentTarget.style.background='#fee2e2'}><TrashIcon/></button>
          </div>
        </div>

        {/* Badge type paiement */}
        <div className="mb-3">
          {isCashOnce ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
              style={{background:'#dcfce7',color:'#16a34a',border:'1px solid #86efac'}}>
              💵 Cash unique (paiement définitif)
            </span>
          ) : cb.payment_type==='cash_year' ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
              style={{background:'#fef3c7',color:'#b45309',border:'1px solid #fde68a'}}>
              💵 Cash annuel (facturation à l'année)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold"
              style={{background:'#ede9fe',color:'#7c3aed',border:'1px solid #ddd6fe'}}>
              Abonnement mensuel
            </span>
          )}
        </div>

        {isCancelled && (
          <div className="p-4 rounded-xl mb-4 text-xs" style={{background:'#f1f5f9',border:'1px solid #e2e8f0',color:'#64748b'}}>
            Abonnement annulé — plus aucun rappel ni suivi de paiement. L'historique des paiements précédents reste conservé ci-dessus.
          </div>
        )}

        {/* Section cash unique — solde cumulatif, pas d'échéance */}
        {isCashOnce && !isCancelled && (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl mb-4"
            style={{ background: cashSty.bg, border: `1px solid ${cashSty.border}` }}>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest" style={{color:'#94a3b8'}}>Montant</p>
              <p className="font-bold text-sm mt-0.5" style={{color:cashSty.color}}>{cashSty.label}</p>
              <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>
                {cashPaid>0&&<span className="font-bold" style={{color:'#16a34a'}}>{fmtAmount(cashPaid)} versé{cashPaid?'s':''}</span>}
                {!cashFull&&cashPrice>0&&<span className="ml-2 font-bold" style={{color:'#d97706'}}>· reste {fmtAmount(cashReste)}</span>}
                {cashPaid===0&&cashPrice===0&&'Aucun montant défini'}
              </p>
            </div>
            <button onClick={()=>openCashModal(cb)}
              className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all self-start sm:self-auto"
              style={{ background: cashBtn.gradient, boxShadow: '0 4px 12px rgba(22,163,74,0.25)' }}>
              {cashBtn.label}
            </button>
          </div>
        )}

        {/* Section cycle glissant (mensuel: 30 jours, cash annuel: 365 jours) */}
        {cyclable && cycle && !isCancelled && (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-xl mb-4"
              style={{ background: cycleSty.bg, border: `1px solid ${cycleSty.border}` }}>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest" style={{color:'#94a3b8'}}>{cycle.scheduled ? 'Non démarré' : cycle.priceMissing ? 'Tarif à définir' : 'Cycle couvert / premier cycle impayé'}</p>
                <p className="font-bold text-sm mt-0.5" style={{color:cycleSty.color}}>{cycleSty.label}</p>
                <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>
                  Depuis le {fmtCycleDate(cycle.cycleStart)}
                  {cycle.paidAmount>0&&<span className="ml-2 font-bold" style={{color:'#16a34a'}}>{fmtAmount(cycle.paidAmount)} versé(s)</span>}
                  {cycle.reste>0&&<span className="ml-2 font-bold" style={{color:cycleSty.color}}>· reste du cycle {fmtAmount(cycle.reste)}</span>}
                  <span className="block mt-1 font-semibold">Solde total à régulariser : {fmtAmount(cycle.totalDue) || '0 FCFA'} · {cycle.unpaidCycles} cycle(s) impayé(s)</span>
                  {cycle.credit>0 && <span className="block mt-1">Avance disponible : {fmtAmount(cycle.credit)}</span>}
                  <span className="block mt-1">Premier paiement : {cycle.firstPaymentDate || 'En attente'} · Les versements règlent les cycles les plus anciens en premier.</span>
                </p>
              </div>
              <button onClick={()=>openPayModal(cb,cycle.cycleStart,cycle.cycleEnd)}
                className="px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-all self-start sm:self-auto"
                style={{ background: cycleBtn.gradient, boxShadow: '0 4px 12px rgba(22,163,74,0.25)' }}>
                {cycleBtn.label}
              </button>
            </div>

            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-widest mb-2.5" style={{color:'#94a3b8'}}>{historyLabel}</p>
              <div className="flex gap-2 flex-wrap">
                {recentCycles.map(c=>{
                  const status = c.status;
                  const sty = STATUS_STYLE[status];
                  return (
                    <button key={c.index}
                      onClick={()=>openPayModal(cb,c.cycleStart,c.cycleEnd)}
                      className="flex flex-col items-center px-3 py-2 rounded-xl text-xs font-bold transition-all"
                      style={{
                        background: status==='due' ? '#f8fafc' : sty.bg,
                        border: `1px solid ${status==='due' && !c.isCurrent ? '#e2e8f0' : sty.border}`,
                        color: status==='due' ? (c.isCurrent?'#7c3aed':'#94a3b8') : sty.color,
                        minWidth:'64px',
                      }}
                      title={`${fmtCycleDate(c.cycleStart)} — ${sty.label}`}>
                      <span>{fmtCycleDate(c.cycleStart)}</span>
                      <span className="mt-0.5">{c.full?'✓':c.partial?'◐':status==='overdue'?'✗':'○'}</span>
                      {c.paid>0&&(
                        <span className="mt-0.5 text-[9px]" style={{color:c.full?'#16a34a':'#d97706'}}>
                          {c.paid.toLocaleString('fr-FR')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* Paiements en espèces additionnels (mensuel et cash unique uniquement —
            pour le cash annuel, tout passe par le cycle ci-dessus pour rester
            correctement comptabilisé) */}
        {(cb.payment_type==='monthly' || isCashOnce) && !isCancelled && (
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-xs font-bold uppercase tracking-widest" style={{color:'#94a3b8'}}>Paiements en espèces</p>
              <button onClick={()=>openCashModal(cb)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                style={{background:'#fef3c7',color:'#d97706',border:'1px solid #fde68a'}}
                onMouseEnter={e=>e.currentTarget.style.background='#fde68a'}
                onMouseLeave={e=>e.currentTarget.style.background='#fef3c7'}>
                <PlusIcon/> Ajouter
              </button>
            </div>
            {cashPayments.length===0 ? (
              <p className="text-xs" style={{color:'#cbd5e1'}}>Aucun paiement en espèces enregistré.</p>
            ) : (
              <div className="space-y-2">
                {cashPayments.map(cp=>(
                  <div key={cp.id} className="flex items-center justify-between flex-wrap gap-2 px-3 py-2.5 rounded-xl"
                    style={{background:'#fffbeb',border:'1px solid #fde68a'}}>
                    <div className="flex items-center gap-3">
                      <span style={{color:'#d97706'}}><CashIcon/></span>
                      <div>
                        <span className="text-sm font-bold" style={{color:'#d97706'}}>{fmtAmount(cp.amount)}</span>
                        {cp.description&&<span className="text-xs ml-2" style={{color:'#64748b'}}>{cp.description}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-xs" style={{color:'#94a3b8'}}>{formatBusinessDate(cp.payment_date || cp.paid_at)}</span>
                      <button onClick={()=>setDeleteCashConfirm({cbId:cb.id,cashId:cp.id,amount:cp.amount})}
                        className="w-6 h-6 rounded-lg flex items-center justify-center transition-all"
                        style={{background:'#fee2e2',color:'#dc2626'}}
                        onMouseEnter={e=>e.currentTarget.style.background='#fecaca'}
                        onMouseLeave={e=>e.currentTarget.style.background='#fee2e2'}>
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3 h-3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  if (loading) return (
    <div className="flex min-h-screen" style={{background:'#f1f5f9'}}>
      <Sidebar/>
      <main className="app-main flex-1 md:ml-60 pt-14 pb-20 md:pt-0 md:pb-0" style={{padding:'32px 16px'}}>
        {error && <div role="alert" className="sticky top-14 z-[100] m-4 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200">{error}<button className="ml-3 underline" onClick={()=>setError('')}>Fermer</button></div>}
        <div className="space-y-4">{[1,2,3].map(i=><div key={i} className="h-32 rounded-2xl animate-pulse" style={{background:'#e2e8f0'}}/>)}</div>
      </main>
    </div>
  );

  return (
    <div className="flex min-h-screen" style={{background:'#f1f5f9'}}>
      <Sidebar/>
      <main className="app-main flex-1 min-w-0 md:ml-60 pt-14 pb-20 md:pt-0 md:pb-0">
        {error && <div role="alert" className="sticky top-14 z-[100] m-4 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200">{error}<button className="ml-3 underline" onClick={()=>setError('')}>Fermer</button></div>}
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-5">

          {/* Breadcrumb */}
          <div className="flex items-center gap-2 text-sm min-w-0 flex-wrap" style={{color:'#94a3b8'}}>
            <Link href="/clients" className="hover:text-purple-600 transition-colors" style={{color:'#64748b'}}>Clients</Link>
            <span>/</span>
            <span style={{color:'#0f172a',fontWeight:600}}>{client?.name}</span>
          </div>

          {/* Fiche client */}
          <div className="rounded-2xl p-4 md:p-6" style={{background:'#fff',border:'1px solid #e2e8f0',boxShadow:'0 1px 3px rgba(15,23,42,0.06)'}}>
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 text-xl font-bold text-white"
                  style={{background:'linear-gradient(135deg,#7c3aed,#4f46e5)'}}>
                  {client?.name?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <h1 className="text-xl font-bold" style={{color:'#0f172a'}}>{client?.name}</h1>
                  <p className="text-sm mt-0.5" style={{color:'#64748b'}}>{client?.phone}</p>
                  {client?.notes&&<p className="text-xs mt-1.5 max-w-sm" style={{color:'#94a3b8'}}>{client.notes}</p>}
                  {(client?.referred_by_client_name || client?.referred_by_name) && (
                    <p className="text-xs mt-1.5" style={{color:'#a855f7'}}>
                      🤝 Recommandé par{' '}
                      {client.referred_by_id ? (
                        <Link href={`/clients/${client.referred_by_id}`} className="font-semibold hover:underline">{client.referred_by_client_name}</Link>
                      ) : (
                        <span className="font-semibold">{client.referred_by_name}</span>
                      )}
                    </p>
                  )}
                  {referredClients.length>0 && (
                    <p className="text-xs mt-1.5" style={{color:'#94a3b8'}}>
                      A recommandé : {referredClients.map((rc,i)=>(
                        <span key={rc.id}>
                          <Link href={`/clients/${rc.id}`} className="font-semibold hover:underline" style={{color:'#7c3aed'}}>{rc.name}</Link>
                          {i<referredClients.length-1?', ':''}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={openEditClient}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all"
                  style={{background:'#ede9fe',color:'#7c3aed',border:'1px solid #ddd6fe'}}
                  onMouseEnter={e=>e.currentTarget.style.background='#ddd6fe'}
                  onMouseLeave={e=>e.currentTarget.style.background='#ede9fe'}>
                  <EditIcon/> Modifier
                </button>
                <button onClick={()=>setDeleteClientConfirm(true)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all"
                  style={{background:'#fee2e2',color:'#dc2626',border:'1px solid #fecaca'}}
                  onMouseEnter={e=>e.currentTarget.style.background='#fecaca'}
                  onMouseLeave={e=>e.currentTarget.style.background='#fee2e2'}>
                  <TrashIcon/> Supprimer
                </button>
              </div>
            </div>
          </div>

          {/* Historique des paiements */}
          <div>
            <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
              <h2 className="text-base font-bold" style={{color:'#0f172a'}}>
                Historique des paiements
                <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-bold" style={{background:'#ede9fe',color:'#7c3aed'}}>
                  {paymentHistory.length}
                </span>
              </h2>
              {totalPaid>0 && (
                <span className="text-sm font-bold" style={{color:'#16a34a'}}>{fmtAmount(totalPaid)} au total</span>
              )}
            </div>
            {paymentHistory.length===0 ? (
              <div className="text-center py-10 rounded-2xl" style={{background:'#fff',border:'2px dashed #e2e8f0'}}>
                <p className="text-sm" style={{color:'#94a3b8'}}>Aucun paiement enregistré pour ce client.</p>
              </div>
            ) : (
              <div className="rounded-2xl overflow-hidden" style={{background:'#fff',border:'1px solid #e2e8f0',boxShadow:'0 1px 3px rgba(15,23,42,0.06)',maxHeight:'420px',overflowY:'auto'}}>
                {paymentHistory.map((p,i)=>(
                  <div key={p.id} className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3"
                    style={{borderBottom:i<paymentHistory.length-1?'1px solid #f1f5f9':'none'}}>
                    <div className="min-w-0 flex items-center gap-3">
                      <span style={{color: p.type==='monthly' ? '#7c3aed' : '#d97706'}}><CashIcon/></span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate" style={{color:'#0f172a'}}>{p.chatbotName}</p>
                        {p.description && <p className="text-xs mt-0.5 truncate" style={{color:'#94a3b8'}}>{p.description}</p>}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold" style={{color:'#16a34a'}}>{fmtAmount(p.amount)}</p>
                      <p className="text-xs mt-0.5" style={{color:'#94a3b8'}}>{formatBusinessDate(p.date)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Chatbots */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h2 className="text-base font-bold" style={{color:'#0f172a'}}>
                Chatbots
                <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-bold" style={{background:'#ede9fe',color:'#7c3aed'}}>
                  {botItems.length}
                </span>
              </h2>
              <button onClick={()=>openAddChatbot('chatbot')}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white self-start"
                style={{background:'linear-gradient(135deg,#7c3aed,#4f46e5)',boxShadow:'0 4px 12px rgba(124,58,237,0.25)'}}>
                <PlusIcon/> Ajouter un chatbot
              </button>
            </div>

            {botItems.length===0 ? (
              <div className="text-center py-16 rounded-2xl" style={{background:'#fff',border:'2px dashed #e2e8f0'}}>
                <p className="text-3xl mb-3">🤖</p>
                <p className="font-medium" style={{color:'#0f172a'}}>Aucun chatbot</p>
                <p className="text-sm mt-1" style={{color:'#94a3b8'}}>Ajoutez un chatbot pour commencer à suivre les abonnements.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {botItems.map(renderItem)}
              </div>
            )}
          </div>

          {/* Applications */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <h2 className="text-base font-bold" style={{color:'#0f172a'}}>
                Applications
                <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-bold" style={{background:'#ede9fe',color:'#7c3aed'}}>
                  {appItems.length}
                </span>
              </h2>
              <button onClick={()=>openAddChatbot('application')}
                className="flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-sm font-bold text-white self-start"
                style={{background:'linear-gradient(135deg,#7c3aed,#4f46e5)',boxShadow:'0 4px 12px rgba(124,58,237,0.25)'}}>
                <PlusIcon/> Ajouter une application
              </button>
            </div>

            {appItems.length===0 ? (
              <div className="text-center py-16 rounded-2xl" style={{background:'#fff',border:'2px dashed #e2e8f0'}}>
                <p className="text-3xl mb-3">📱</p>
                <p className="font-medium" style={{color:'#0f172a'}}>Aucune application</p>
                <p className="text-sm mt-1" style={{color:'#94a3b8'}}>Ajoutez une application pour commencer à suivre les abonnements.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {appItems.map(renderItem)}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Modal modifier client */}
      <Modal isOpen={editClientModal} onClose={()=>setEditClientModal(false)} title="Modifier le client">
        <form onSubmit={saveClient} className="space-y-4">
          {[['Nom *','text','name',clientForm.name],['Téléphone *','text','phone',clientForm.phone]].map(([label,type,key,val])=>(
            <div key={key}>
              <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>{label}</label>
              <input type={type} value={val} onChange={e=>setClientForm({...clientForm,[key]:e.target.value})}
                required style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
            </div>
          ))}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Notes</label>
            <textarea value={clientForm.notes} onChange={e=>setClientForm({...clientForm,notes:e.target.value})}
              rows={3} style={{...INPUT,resize:'vertical'}} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Recommandé par (optionnel)</label>
            <select value={referredMode} onChange={e=>setReferredMode(e.target.value)}
              style={SELECT} onFocus={onFocus} onBlur={onBlur}>
              <option value="none">Aucune recommandation</option>
              <option value="client">Un client existant</option>
              <option value="text">Autre (nom libre)</option>
            </select>
            {referredMode==='client' && (
              <select value={clientForm.referred_by_id} onChange={e=>setClientForm({...clientForm,referred_by_id:e.target.value})}
                className="mt-2" style={SELECT} onFocus={onFocus} onBlur={onBlur}>
                <option value="">-- Sélectionner un client --</option>
                {allClients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            {referredMode==='text' && (
              <input type="text" value={clientForm.referred_by_name} onChange={e=>setClientForm({...clientForm,referred_by_name:e.target.value})}
                placeholder="Nom de la personne" className="mt-2" style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
            )}
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setEditClientModal(false)}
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

      {/* Modal chatbot */}
      <Modal isOpen={chatbotModal} onClose={()=>setChatbotModal(false)}
        title={editingChatbot?(chatbotForm.category==='application'?'Modifier l\'application':'Modifier le chatbot'):(chatbotForm.category==='application'?'Ajouter une application':'Ajouter un chatbot')}
        maxWidth="max-w-lg">
        <form onSubmit={saveChatbot} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>
              {chatbotForm.category==='application'?"Nom de l'application *":'Nom du chatbot *'}
            </label>
            <input type="text" value={chatbotForm.name} onChange={e=>setChatbotForm({...chatbotForm,name:e.target.value})}
              required placeholder="Ex: GOAT, Major Pronostic..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>
              {chatbotForm.category==='application'?"Lien de l'application":'Lien du chatbot'}
            </label>
            <input type="url" value={chatbotForm.url} onChange={e=>setChatbotForm({...chatbotForm,url:e.target.value})}
              placeholder="https://..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          {chatbotForm.category!=='application' && (
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Lien GitHub</label>
              <input type="url" value={chatbotForm.github_url} onChange={e=>setChatbotForm({...chatbotForm,github_url:e.target.value})}
                placeholder="https://github.com/..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Date de début *</label>
            <input type="date" disabled={editingChatbot && cyclePaymentsSource(editingChatbot).length>0} value={chatbotForm.subscription_start} onChange={e=>setChatbotForm({...chatbotForm,subscription_start:e.target.value})}
              required style={{...INPUT,colorScheme:'light'}} onFocus={onFocus} onBlur={onBlur}/>
            <p className="text-xs mt-1" style={{color:'#94a3b8'}}>
              {chatbotForm.payment_type==='cash_once'
                ? "Date de départ, à titre indicatif."
                : "Date indicative de démarrage. Les cycles fixes commencent à la date du premier paiement : 30 jours en mensuel, 365 jours en annuel."}
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Mode de paiement *</label>
            <select disabled={editingChatbot && cyclePaymentsSource(editingChatbot).length>0} value={chatbotForm.payment_type} onChange={e=>setChatbotForm({...chatbotForm,payment_type:e.target.value})}
              style={SELECT} onFocus={onFocus} onBlur={onBlur}>
              <option value="monthly">Abonnement mensuel</option>
              <option value="cash_once">Cash définitif (paiement unique)</option>
              <option value="cash_year">Cash annuel (paiement à l'année)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>
              {chatbotForm.payment_type==='monthly'?'Prix mensuel (FCFA)':'Montant (FCFA)'}
            </label>
            <input type="number" min="0" step="0.01" disabled={editingChatbot && cyclePaymentsSource(editingChatbot).length>0 && Number(editingChatbot.monthly_price)>0} value={chatbotForm.monthly_price}
              onChange={e=>setChatbotForm({...chatbotForm,monthly_price:e.target.value})}
              placeholder="0" style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setChatbotModal(false)}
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

      {/* Modal gestion paiement mensuel */}
      <Modal isOpen={!!payModal} onClose={()=>setPayModal(null)} title={payModal?`Paiement — ${payModal.cb.name}`:''} maxWidth="max-w-lg">
        {payModal && (() => {
          const paidSoFar = cyclePaymentsTotal(payModal.cb, payModal.cycleStart);
          const priceVal = Number(payForm.price)||0;
          const reste = Math.max(priceVal-paidSoFar,0);
          const overpaid = paidSoFar>priceVal ? paidSoFar-priceVal : 0;
          const list = cyclePayments(payModal.cb, payModal.cycleStart);
          return (
            <div className="space-y-4">
              <p className="text-sm" style={{color:'#64748b'}}>
                Cycle : <span className="font-bold" style={{color:'#0f172a'}}>{fmtCycleDate(payModal.cycleStart)} → {fmtCycleDate(payModal.cycleEnd)}</span>
              </p>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>
                  {payModal.cb.payment_type==='cash_year'?'Montant annuel (FCFA)':'Prix mensuel (FCFA)'}
                </label>
                <input type="number" min="0" disabled={cyclePaymentsSource(payModal.cb).length>0 && Number(payModal.cb.monthly_price)>0} value={payForm.price} onChange={e=>setPayForm({...payForm,price:e.target.value})}
                  placeholder="0" style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
                <p className="text-xs mt-1" style={{color:'#94a3b8'}}>Le tarif est verrouillé après encaissement pour préserver l’historique. Les versements règlent d’abord les cycles les plus anciens.</p>
              </div>

              <div className="rounded-xl p-3 flex items-center justify-between" style={{background:'#f8fafc',border:'1px solid #e2e8f0'}}>
                <div>
                  <p className="text-xs" style={{color:'#94a3b8'}}>Déjà versé</p>
                  <p className="text-sm font-bold" style={{color:'#16a34a'}}>{paidSoFar>0?fmtAmount(paidSoFar):'0 FCFA'}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs" style={{color:'#94a3b8'}}>{overpaid>0?'Payé en trop':'Reste à payer'}</p>
                  <p className="text-sm font-bold" style={{color:overpaid>0?'#3b82f6':reste>0?'#dc2626':'#16a34a'}}>
                    {overpaid>0?fmtAmount(overpaid):reste>0?fmtAmount(reste):'✓ Soldé'}
                  </p>
                </div>
              </div>

              {list.length>0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest mb-2" style={{color:'#94a3b8'}}>Tous les versements de cet abonnement</p>
                  <div className="space-y-2">
                    {list.map(p=>(
                      <div key={`${p.source}-${p.id}`} className="flex items-center justify-between flex-wrap gap-2 px-3 py-2 rounded-lg" style={{background:'#f0fdf4',border:'1px solid #bbf7d0'}}>
                        <div className="min-w-0">
                          <span className="text-sm font-bold" style={{color:'#16a34a'}}>{fmtAmount(p.amount)}</span>
                          {p.description&&<span className="text-xs ml-2" style={{color:'#64748b'}}>{p.description}</span>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs" style={{color:'#94a3b8'}}>{new Date((p.payment_date || p.paid_at).slice(0,10)+'T12:00:00Z').toLocaleDateString('fr-FR', {timeZone:'Africa/Douala'})}</span>
                          <button type="button" onClick={()=>setDeletePaymentConfirm({cbId:payModal.cb.id,paymentId:p.id,amount:p.amount,source:p.source,cb:payModal.cb})}
                            className="w-6 h-6 rounded-lg flex items-center justify-center transition-all"
                            style={{background:'#fee2e2',color:'#dc2626'}}
                            onMouseEnter={e=>e.currentTarget.style.background='#fecaca'}
                            onMouseLeave={e=>e.currentTarget.style.background='#fee2e2'}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-3 h-3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={addInstallment} className="space-y-3 pt-3" style={{borderTop:'1px solid #e2e8f0'}}>
                <p className="text-xs font-bold uppercase tracking-widest" style={{color:'#94a3b8'}}>Ajouter un versement</p>
                <label className="block text-xs text-slate-500">Date réelle d’encaissement<input required type="date" max={businessDateKey()} value={payForm.paid_at} onChange={e=>setPayForm({...payForm,paid_at:e.target.value})} style={INPUT}/></label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Montant versé (FCFA)</label>
                    <input type="number" required min="0.01" step="0.01" value={payForm.amount} onChange={e=>setPayForm({...payForm,amount:e.target.value})}
                      placeholder="Ex: 5000" style={INPUT} autoFocus onFocus={onFocus} onBlur={onBlur}/>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Description</label>
                    <input type="text" value={payForm.description} onChange={e=>setPayForm({...payForm,description:e.target.value})}
                      placeholder="Ex: avance, solde..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
                  </div>
                </div>
                <div className="flex gap-3 pt-1">
                  <button type="button" onClick={()=>setPayModal(null)}
                    className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                    style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Fermer</button>
                  <button type="submit" disabled={saving}
                    className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
                    style={{background:'linear-gradient(135deg,#16a34a,#15803d)',boxShadow:'0 4px 12px rgba(22,163,74,0.25)'}}>
                    {saving?'Enregistrement...':'✓ Enregistrer'}
                  </button>
                </div>
              </form>
            </div>
          );
        })()}
      </Modal>

      {/* Confirm suppression versement */}
      <Modal isOpen={!!deletePaymentConfirm} onClose={()=>setDeletePaymentConfirm(null)} title="Supprimer ce versement">
        <p className="text-sm mb-6" style={{color:'#64748b'}}>
          Supprimer le versement de <span className="font-bold" style={{color:'#16a34a'}}>{fmtAmount(deletePaymentConfirm?.amount)}</span> ?
        </p>
        <div className="flex gap-3">
          <button onClick={()=>setDeletePaymentConfirm(null)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Annuler</button>
          <button onClick={deleteInstallment}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{background:'linear-gradient(135deg,#dc2626,#b91c1c)'}}>Supprimer</button>
        </div>
      </Modal>

      {/* Modal paiement cash */}
      <Modal isOpen={!!cashModal} onClose={()=>setCashModal(null)} title={`Paiement en espèces — ${cashModal?.name??''}`}>
        {cashModal && (() => {
          const isCash = cashModal.payment_type !== 'monthly';
          const paidSoFar = cashTotal(cashModal);
          const priceVal = Number(cashForm.price)||0;
          const reste = Math.max(priceVal-paidSoFar,0);
          const overpaid = paidSoFar>priceVal ? paidSoFar-priceVal : 0;
          return (
            <form onSubmit={saveCashPayment} className="space-y-4">
              {isCash && (
                <>
                  <div>
                    <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Montant total (FCFA)</label>
                    <input type="number" min="0" disabled={cyclePaymentsSource(cashModal).length>0 && Number(cashModal.monthly_price)>0} value={cashForm.price} onChange={e=>setCashForm({...cashForm,price:e.target.value})}
                      placeholder="0" style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
                  </div>
                  <div className="rounded-xl p-3 flex items-center justify-between" style={{background:'#f8fafc',border:'1px solid #e2e8f0'}}>
                    <div>
                      <p className="text-xs" style={{color:'#94a3b8'}}>Déjà versé</p>
                      <p className="text-sm font-bold" style={{color:'#16a34a'}}>{paidSoFar>0?fmtAmount(paidSoFar):'0 FCFA'}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs" style={{color:'#94a3b8'}}>{overpaid>0?'Payé en trop':'Reste à payer'}</p>
                      <p className="text-sm font-bold" style={{color:overpaid>0?'#3b82f6':reste>0?'#dc2626':'#16a34a'}}>
                        {overpaid>0?fmtAmount(overpaid):reste>0?fmtAmount(reste):'✓ Soldé'}
                      </p>
                    </div>
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Montant versé (FCFA)</label>
                <input type="number" required min="0.01" step="0.01" value={cashForm.amount} onChange={e=>setCashForm({...cashForm,amount:e.target.value})}
                  placeholder="Ex: 5000" style={INPUT} autoFocus onFocus={onFocus} onBlur={onBlur}/>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Description (optionnel)</label>
                <input type="text" value={cashForm.description} onChange={e=>setCashForm({...cashForm,description:e.target.value})}
                  placeholder="Ex: avance, solde, setup..." style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{color:'#64748b'}}>Date réelle d’encaissement</label>
                <input type="date" required max={businessDateKey()} value={cashForm.paid_at} onChange={e=>setCashForm({...cashForm,paid_at:e.target.value})}
                  style={{...INPUT,colorScheme:'light'}} onFocus={onFocus} onBlur={onBlur}/>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={()=>setCashModal(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium"
                  style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Fermer</button>
                <button type="submit" disabled={saving}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
                  style={{background:'linear-gradient(135deg,#d97706,#b45309)',boxShadow:'0 4px 12px rgba(217,119,6,0.25)'}}>
                  {saving?'Enregistrement...':'💵 Enregistrer'}
                </button>
              </div>
            </form>
          );
        })()}
      </Modal>

      {/* Confirm suppression client */}
      <Modal isOpen={deleteClientConfirm} onClose={()=>setDeleteClientConfirm(false)} title="Supprimer le client">
        <p className="text-sm mb-1" style={{color:'#64748b'}}>
          Supprimer <span className="font-bold" style={{color:'#0f172a'}}>{client?.name}</span> ?
        </p>
        <p className="text-xs mb-6" style={{color:'#dc2626'}}>La suppression est autorisée uniquement en l’absence d’encaissement. Sinon, annulez les abonnements pour préserver l’historique.</p>
        <div className="flex gap-3">
          <button onClick={()=>setDeleteClientConfirm(false)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Annuler</button>
          <button onClick={deleteClient}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{background:'linear-gradient(135deg,#dc2626,#b91c1c)'}}>Supprimer</button>
        </div>
      </Modal>

      {/* Confirm suppression chatbot */}
      <Modal isOpen={!!deleteChatbotConfirm} onClose={()=>setDeleteChatbotConfirm(null)} title={deleteChatbotConfirm?.category==='application'?"Supprimer l'application":'Supprimer le chatbot'}>
        <p className="text-sm mb-1" style={{color:'#64748b'}}>
          Supprimer <span className="font-bold" style={{color:'#0f172a'}}>{deleteChatbotConfirm?.name}</span> ?
        </p>
        <p className="text-xs mb-6" style={{color:'#dc2626'}}>Un abonnement ayant des encaissements ne peut pas être supprimé. Utilisez l’annulation.</p>
        <div className="flex gap-3">
          <button onClick={()=>setDeleteChatbotConfirm(null)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Annuler</button>
          <button onClick={()=>deleteChatbot(deleteChatbotConfirm.id)}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{background:'linear-gradient(135deg,#dc2626,#b91c1c)'}}>Supprimer</button>
        </div>
      </Modal>

      {/* Confirm annulation / réactivation abonnement */}
      <Modal isOpen={!!cancelConfirm} onClose={()=>setCancelConfirm(null)} title={cancelConfirm?.cancelled_at?"Réactiver l'abonnement":"Annuler l'abonnement"}>
        {cancelConfirm?.cancelled_at ? (
          <p className="text-sm mb-6" style={{color:'#64748b'}}>
            Réactiver <span className="font-bold" style={{color:'#0f172a'}}>{cancelConfirm?.name}</span> ? Le suivi des paiements et les rappels reprendront normalement.
          </p>
        ) : (
          <>
            <p className="text-sm mb-1" style={{color:'#64748b'}}>
              Annuler l'abonnement de <span className="font-bold" style={{color:'#0f172a'}}>{cancelConfirm?.name}</span> ?
            </p>
            <p className="text-xs mb-6" style={{color:'#94a3b8'}}>Le client ne sera plus compté comme actif et n'apparaîtra plus dans les rappels. L'historique des paiements est conservé et vous pourrez réactiver l'abonnement à tout moment.</p>
          </>
        )}
        <div className="flex gap-3">
          <button onClick={()=>setCancelConfirm(null)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Retour</button>
          <button onClick={cancelSubscription}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{background: cancelConfirm?.cancelled_at?'linear-gradient(135deg,#16a34a,#15803d)':'linear-gradient(135deg,#d97706,#b45309)'}}>
            {cancelConfirm?.cancelled_at?'Réactiver':'Annuler l\'abonnement'}
          </button>
        </div>
      </Modal>

      {/* Confirm suppression cash */}
      <Modal isOpen={!!deleteCashConfirm} onClose={()=>setDeleteCashConfirm(null)} title="Supprimer ce paiement">
        <p className="text-sm mb-6" style={{color:'#64748b'}}>
          Supprimer le paiement de <span className="font-bold" style={{color:'#d97706'}}>{fmtAmount(deleteCashConfirm?.amount)}</span> ?
        </p>
        <div className="flex gap-3">
          <button onClick={()=>setDeleteCashConfirm(null)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0'}}>Annuler</button>
          <button onClick={deleteCashPayment}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{background:'linear-gradient(135deg,#dc2626,#b91c1c)'}}>Supprimer</button>
        </div>
      </Modal>
    </div>
  );
}
