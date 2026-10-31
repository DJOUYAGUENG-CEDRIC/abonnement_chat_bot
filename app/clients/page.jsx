'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from '@/components/Sidebar';
import { apiFetch, useSyncRefresh, useActionFeedback } from '@/lib/client-api';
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
function EditIcon()   { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>; }
function TrashIcon()  { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-4 h-4"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>; }

export default function ClientsPage() {
  const router = useRouter();
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', notes: '', referred_by_id: '', referred_by_name: '' });
  const [referredMode, setReferredMode] = useState('none'); // none | client | text
  const [saving, setSaving] = useState(false);
  const { error, setError, safeAction } = useActionFeedback(setSaving);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  const fetchClients = async () => {
    try {
      const res = await apiFetch('/api/clients');
      if (res.status === 401) { router.push('/login'); return; }
      const data = await res.json();
      setClients(data.clients ?? []);
    } catch (err) { setError(err.message); return null; } finally { setLoading(false); }
  };

  useSyncRefresh(fetchClients);
  useEffect(() => { fetchClients(); }, []);

  const openAdd  = () => {
    setEditingClient(null);
    setForm({ name:'', phone:'', notes:'', referred_by_id:'', referred_by_name:'' });
    setReferredMode('none');
    setModalOpen(true);
  };
  const openEdit = c  => {
    setEditingClient(c);
    setForm({ name:c.name, phone:c.phone, notes:c.notes??'', referred_by_id:c.referred_by_id??'', referred_by_name:c.referred_by_name??'' });
    setReferredMode(c.referred_by_id ? 'client' : c.referred_by_name ? 'text' : 'none');
    setModalOpen(true);
  };

  const handleSave = safeAction(async (e) => {
    e.preventDefault(); setSaving(true);
    const body = {
      ...form,
      referred_by_id: referredMode==='client' ? form.referred_by_id || null : null,
      referred_by_name: referredMode==='text' ? form.referred_by_name : '',
    };
    await apiFetch(editingClient ? `/api/clients/${editingClient.id}` : '/api/clients', {
      method: editingClient ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    setModalOpen(false); setSaving(false); fetchClients();
  });

  const handleDelete = safeAction(async id => {
    await apiFetch(`/api/clients/${id}`, { method: 'DELETE' });
    setDeleteConfirm(null); fetchClients();
  });

  const filtered = clients.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) || c.phone.includes(search)
  );

  return (
    <div className="flex min-h-screen" style={{ background: '#f1f5f9' }}>
      <Sidebar/>
      <main className="app-main flex-1 min-w-0 md:ml-60 pt-14 pb-20 md:pt-0 md:pb-0">
        {error && <div role="alert" className="sticky top-14 z-[100] m-4 p-4 rounded-xl bg-red-50 text-red-700 border border-red-200">{error}<button className="ml-3 underline" onClick={()=>setError('')}>Fermer</button></div>}
        <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 md:py-8 space-y-5">

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest mb-1" style={{ color: '#94a3b8' }}>Gestion</p>
              <h1 className="text-2xl font-bold" style={{ color: '#0f172a' }}>Clients</h1>
              <p className="text-sm mt-0.5" style={{ color: '#64748b' }}>
                {clients.length} client{clients.length!==1?'s':''} enregistré{clients.length!==1?'s':''}
              </p>
            </div>
            <button onClick={openAdd}
              className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white self-start"
              style={{ background: 'linear-gradient(135deg,#7c3aed,#4f46e5)', boxShadow: '0 4px 12px rgba(124,58,237,0.3)' }}>
              <PlusIcon/> Ajouter un client
            </button>
          </div>

          {/* Search */}
          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: '#94a3b8' }}><SearchIcon/></span>
            <input type="text" placeholder="Rechercher par nom ou téléphone..."
              value={search} onChange={e => setSearch(e.target.value)}
              className="w-full text-sm"
              style={{ ...INPUT, paddingLeft: '38px' }} onFocus={onFocus} onBlur={onBlur}/>
          </div>

          {/* Table */}
          {loading ? (
            <div className="space-y-3">
              {[1,2,3].map(i => <div key={i} className="h-16 rounded-xl animate-pulse" style={{ background: '#e2e8f0' }}/>)}
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20" style={{ color: '#94a3b8' }}>
              {search ? 'Aucun client ne correspond à la recherche.' : 'Aucun client. Cliquez sur "Ajouter un client".'}
            </div>
          ) : (
            <div className="rounded-2xl overflow-hidden fade-in"
              style={{ background: '#fff', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(15,23,42,0.06)' }}>
              <div className="hidden lg:grid grid-cols-12 gap-4 px-5 py-3 text-xs font-bold uppercase tracking-widest"
                style={{ background: '#f8fafc', color: '#94a3b8', borderBottom: '1px solid #e2e8f0' }}>
                <span className="col-span-3">Nom</span>
                <span className="col-span-2">Téléphone</span>
                <span className="col-span-2 text-center">Chatbots</span>
                <span className="col-span-3 text-center">Statut ce mois</span>
                <span className="col-span-2 text-right">Actions</span>
              </div>

              {filtered.map((c, i) => {
                const allPaid = c.active_chatbots>0 && c.paid_chatbots===c.active_chatbots;
                const pendingN = c.active_chatbots - c.paid_chatbots;
                const statusBadge = c.active_chatbots===0 ? (
                  <span className="px-2.5 py-1 rounded-full text-xs font-medium" style={{ background: '#f1f5f9', color: '#94a3b8' }}>
                    Aucun chatbot actif
                  </span>
                ) : allPaid ? (
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{ background: '#dcfce7', color: '#16a34a', border: '1px solid #86efac' }}>
                    ✓ Tous payés
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold" style={{ background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5' }}>
                    {pendingN} en attente
                  </span>
                );
                const actions = (
                  <>
                    <button aria-label={`Modifier ${c.name}`} onClick={()=>openEdit(c)}
                      className="w-10 h-10 sm:w-9 sm:h-9 shrink-0 rounded-lg flex items-center justify-center transition-all"
                      style={{ background: '#ede9fe', color: '#7c3aed' }}
                      onMouseEnter={e=>e.currentTarget.style.background='#ddd6fe'}
                      onMouseLeave={e=>e.currentTarget.style.background='#ede9fe'}>
                      <EditIcon/>
                    </button>
                    <button aria-label={`Supprimer ${c.name}`} onClick={()=>setDeleteConfirm(c)}
                      className="w-10 h-10 sm:w-9 sm:h-9 shrink-0 rounded-lg flex items-center justify-center transition-all"
                      style={{ background: '#fee2e2', color: '#dc2626' }}
                      onMouseEnter={e=>e.currentTarget.style.background='#fecaca'}
                      onMouseLeave={e=>e.currentTarget.style.background='#fee2e2'}>
                      <TrashIcon/>
                    </button>
                  </>
                );
                const nameBlock = (
                  <>
                    <Link href={`/clients/${c.id}`} className="font-semibold text-sm hover:underline" style={{ color: '#7c3aed' }}>
                      {c.name}
                    </Link>
                    {c.notes && <p className="text-xs truncate mt-0.5" style={{ color: '#94a3b8' }}>{c.notes}</p>}
                    {(c.referred_by_client_name || c.referred_by_name) && (
                      <p className="text-xs truncate mt-0.5" style={{ color: '#a855f7' }}>
                        🤝 Recommandé par {c.referred_by_client_name || c.referred_by_name}
                      </p>
                    )}
                  </>
                );
                return (
                  <div key={c.id}>
                    {/* Desktop row */}
                    <div className="hidden lg:grid grid-cols-12 gap-4 px-5 py-4 items-center transition-colors"
                      style={{ borderBottom: i<filtered.length-1?'1px solid #f1f5f9':'none' }}
                      onMouseEnter={e=>e.currentTarget.style.background='#f8fafc'}
                      onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                      <div className="col-span-3">{nameBlock}</div>
                      <div className="col-span-2 text-sm" style={{ color: '#64748b' }}>{c.phone}</div>
                      <div className="col-span-2 text-center">
                        <span className="text-sm font-bold" style={{ color: '#0f172a' }}>{c.chatbot_count??0}</span>
                        <span className="text-xs ml-1" style={{ color: '#94a3b8' }}>bot{c.chatbot_count!==1?'s':''}</span>
                      </div>
                      <div className="col-span-3 flex justify-center">{statusBadge}</div>
                      <div className="col-span-2 flex items-center justify-end gap-2">{actions}</div>
                    </div>

                    {/* Mobile card */}
                    <div className="lg:hidden px-4 py-3.5 flex flex-col gap-2.5"
                      style={{ borderBottom: i<filtered.length-1?'1px solid #f1f5f9':'none' }}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">{nameBlock}</div>
                        <div className="flex items-center gap-2 shrink-0">{actions}</div>
                      </div>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <span className="text-xs" style={{ color: '#64748b' }}>{c.phone}</span>
                        <span className="text-xs" style={{ color: '#94a3b8' }}>
                          <span className="font-bold" style={{ color: '#0f172a' }}>{c.chatbot_count??0}</span> bot{c.chatbot_count!==1?'s':''}
                        </span>
                        {statusBadge}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <Modal isOpen={modalOpen} onClose={()=>setModalOpen(false)} title={editingClient?'Modifier le client':'Ajouter un client'}>
        <form onSubmit={handleSave} className="space-y-4">
          {[['Nom *','text',form.name,'name','Nom complet',true],['Téléphone *','text',form.phone,'phone','+225 07 00 00 00 00',true]].map(([label,type,val,key,ph,req])=>(
            <div key={key}>
              <label className="block text-xs font-medium mb-1.5" style={{ color: '#64748b' }}>{label}</label>
              <input type={type} value={val} onChange={e=>setForm({...form,[key]:e.target.value})}
                placeholder={ph} required={req} style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
            </div>
          ))}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: '#64748b' }}>Notes (optionnel)</label>
            <textarea value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})}
              placeholder="Informations supplémentaires..." rows={3}
              style={{ ...INPUT, resize: 'vertical' }} onFocus={onFocus} onBlur={onBlur}/>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: '#64748b' }}>Recommandé par (optionnel)</label>
            <select value={referredMode} onChange={e=>setReferredMode(e.target.value)}
              style={SELECT} onFocus={onFocus} onBlur={onBlur}>
              <option value="none">Aucune recommandation</option>
              <option value="client">Un client existant</option>
              <option value="text">Autre (nom libre)</option>
            </select>
            {referredMode==='client' && (
              <select value={form.referred_by_id} onChange={e=>setForm({...form,referred_by_id:e.target.value})}
                className="mt-2" style={SELECT} onFocus={onFocus} onBlur={onBlur}>
                <option value="">-- Sélectionner un client --</option>
                {clients.filter(c=>c.id!==editingClient?.id).map(c=>(
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
            {referredMode==='text' && (
              <input type="text" value={form.referred_by_name} onChange={e=>setForm({...form,referred_by_name:e.target.value})}
                placeholder="Nom de la personne" className="mt-2" style={INPUT} onFocus={onFocus} onBlur={onBlur}/>
            )}
          </div>
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={()=>setModalOpen(false)}
              className="flex-1 py-2.5 rounded-xl text-sm font-medium"
              style={{ background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' }}>Annuler</button>
            <button type="submit" disabled={saving}
              className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg,#7c3aed,#4f46e5)' }}>
              {saving?'Enregistrement...':'Enregistrer'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!deleteConfirm} onClose={()=>setDeleteConfirm(null)} title="Supprimer le client">
        <p className="text-sm mb-1" style={{ color: '#64748b' }}>
          Supprimer <span className="font-bold" style={{ color: '#0f172a' }}>{deleteConfirm?.name}</span> ?
        </p>
        <p className="text-xs mb-6" style={{ color: '#dc2626' }}>La suppression est bloquée si des encaissements existent. Annulez les abonnements pour conserver l’historique.</p>
        <div className="flex gap-3">
          <button onClick={()=>setDeleteConfirm(null)}
            className="flex-1 py-2.5 rounded-xl text-sm font-medium"
            style={{ background:'#f1f5f9',color:'#64748b',border:'1px solid #e2e8f0' }}>Annuler</button>
          <button onClick={()=>handleDelete(deleteConfirm.id)}
            className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white"
            style={{ background:'linear-gradient(135deg,#dc2626,#b91c1c)' }}>Supprimer</button>
        </div>
      </Modal>
    </div>
  );
}
