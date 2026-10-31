'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { apiFetch, useSyncRefresh } from '@/lib/client-api';

function BellIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
      <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
  );
}

export default function NotificationBell({ align = 'right' }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [markingKey, setMarkingKey] = useState('');
  const ref = useRef(null);
  const panelId = useId();

  const load = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.items ?? []);
    } catch {}
  };

  useSyncRefresh(load);
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    const onClick = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = e => {
      if (open && e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus(); }
    };
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onClick); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const unread = items.filter(i => !i.is_read);
  const expiredCount = unread.filter(i => i.status === 'expired').length;
  const count = unread.length;
  const markRead = async (event, item) => {
    event.preventDefault();
    event.stopPropagation();
    if (item.is_read || markingKey) return;
    setMarkingKey(item.notification_key);
    try {
      await apiFetch('/api/notifications', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        chatbot_id: item.chatbot_id, notif_type: item.notif_type, cycle_key: item.cycle_start || 'unstarted',
      }) });
      setItems(current => current.map(value => value.notification_key === item.notification_key ? { ...value, is_read: true } : value));
    } finally { setMarkingKey(''); }
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} aria-label="Notifications" aria-expanded={open} aria-controls={panelId}
        className="relative w-9 h-9 rounded-lg flex items-center justify-center transition-all"
        style={{ color: count > 0 ? '#fca5a5' : 'rgba(165,180,252,0.7)' }}
        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.1)'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
        <BellIcon className="w-5 h-5"/>
        {count > 0 && (
          <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-[10px] font-bold text-white"
            style={{ background: expiredCount > 0 ? '#dc2626' : '#d97706' }}>
            {count}
          </span>
        )}
      </button>

      {open && (
        <div id={panelId} role="region" aria-label="Paiements et échéances" className="rounded-2xl overflow-hidden z-50 flex flex-col"
          style={{
            position: 'fixed',
            top: align === 'left' ? '70px' : '64px',
            ...(align === 'left' ? { left: '16px' } : { right: '12px' }),
            width: '340px', maxWidth: 'calc(100vw - 24px)',
            maxHeight: 'calc(100dvh - 150px)',
            background: '#fff', border: '1px solid #e2e8f0', boxShadow: '0 20px 60px rgba(15,23,42,0.25)',
          }}>
          <div className="px-4 py-3" style={{ borderBottom: '1px solid #f1f5f9' }}>
            <p className="text-sm font-bold" style={{ color: '#0f172a' }}>Paiements et échéances</p>
            <p className="text-xs mt-0.5" style={{ color: '#94a3b8' }}>Impayés et échéances des 7 prochains jours</p>
          </div>
          <div style={{ minHeight: 0, maxHeight: '360px', overflowY: 'auto', overscrollBehavior: 'contain' }}>
            {items.length === 0 ? (
              <p className="text-xs text-center py-8" style={{ color: '#94a3b8' }}>Tous les abonnements sont à jour 🎉</p>
            ) : items.map(it => (
              <div key={it.notification_key} className="flex items-center gap-2 px-4 py-3 transition-colors"
                style={{ borderBottom: '1px solid #f8fafc' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                <Link href={`/clients/${it.client_id}`} onClick={() => setOpen(false)} className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <div className={it.is_read ? 'min-w-0 opacity-55' : 'min-w-0'}>
                  <p className="text-sm font-semibold truncate" style={{ color: '#0f172a' }}>{it.chatbot_name}</p>
                  <p className="text-xs truncate" style={{ color: '#94a3b8' }}>{it.client_name}</p>
                </div>
                <span className="text-xs font-bold px-2 py-1 rounded-full shrink-0"
                  style={{
                    background: it.status === 'expired' ? '#fee2e2' : '#fef3c7',
                    color: it.status === 'expired' ? '#dc2626' : '#d97706',
                  }}>
                  {it.status === 'expired' ? `Expiré (${Math.abs(it.days)}j)`
                    : it.status === 'unpaid' ? 'Non réglé'
                    : it.days === 0 ? "Aujourd'hui" : `Dans ${it.days}j`}
                </span>
                </Link>
                <button type="button" onClick={event => markRead(event, it)} disabled={it.is_read || markingKey === it.notification_key}
                  aria-label={`Marquer ${it.chatbot_name} comme lue`} title={it.is_read ? 'Notification lue' : 'Marquer comme lue'}
                  className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold disabled:cursor-default"
                  style={{ color: it.is_read ? '#94a3b8' : '#4f46e5', background: it.is_read ? 'transparent' : '#eef2ff' }}>
                  {it.is_read ? 'Lue' : markingKey === it.notification_key ? '...' : 'Lire'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
