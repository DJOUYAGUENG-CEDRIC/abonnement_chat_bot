'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';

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
  const ref = useRef(null);

  const load = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (!res.ok) return;
      const data = await res.json();
      setItems(data.items ?? []);
    } catch {}
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const onClick = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const expiredCount = items.filter(i => i.status === 'expired').length;
  const count = items.length;

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} aria-label="Notifications"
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
        <div className="rounded-2xl overflow-hidden z-50"
          style={{
            position: 'fixed',
            top: align === 'left' ? '70px' : '64px',
            ...(align === 'left' ? { left: '16px' } : { right: '12px' }),
            width: '340px', maxWidth: 'calc(100vw - 24px)',
            background: '#fff', border: '1px solid #e2e8f0', boxShadow: '0 20px 60px rgba(15,23,42,0.25)',
          }}>
          <div className="px-4 py-3" style={{ borderBottom: '1px solid #f1f5f9' }}>
            <p className="text-sm font-bold" style={{ color: '#0f172a' }}>Abonnements à régler</p>
            <p className="text-xs mt-0.5" style={{ color: '#94a3b8' }}>Tous les abonnements non payés</p>
          </div>
          <div style={{ maxHeight: '360px', overflowY: 'auto' }}>
            {items.length === 0 ? (
              <p className="text-xs text-center py-8" style={{ color: '#94a3b8' }}>Tous les abonnements sont à jour 🎉</p>
            ) : items.map(it => (
              <Link key={it.chatbot_id} href={`/clients/${it.client_id}`} onClick={() => setOpen(false)}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors"
                style={{ borderBottom: '1px solid #f8fafc' }}
                onMouseEnter={e => { e.currentTarget.style.background = '#f8fafc'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}>
                <div className="min-w-0">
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
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
