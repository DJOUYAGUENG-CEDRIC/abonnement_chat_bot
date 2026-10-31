'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import NotificationBell from '@/components/NotificationBell';

const NAV = [
  {
    href: '/',
    label: 'Tableau de bord',
    shortLabel: 'Accueil',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>,
  },
  {
    href: '/clients',
    label: 'Clients',
    shortLabel: 'Clients',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>,
  },
  {
    href: '/chatbots',
    label: 'Chatbots',
    shortLabel: 'Bots',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5"><rect x="3" y="11" width="18" height="10" rx="2"/><circle cx="12" cy="5" r="2"/><path d="M12 7v4M8 15h.01M16 15h.01"/></svg>,
  },
  {
    href: '/applications',
    label: 'Applications',
    shortLabel: 'Apps',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="w-5 h-5"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="18" x2="16" y2="18"/></svg>,
  },
];

function LogoutIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
  );
}

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();

  const logout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  const isActive = (href) => href === '/' ? pathname === '/' : pathname.startsWith(href);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden md:flex fixed left-0 top-0 h-dvh w-60 flex-col z-40"
        style={{ background: 'linear-gradient(180deg, #1e1b4b 0%, #312e81 100%)', borderRight: '1px solid rgba(255,255,255,0.08)' }}>

        {/* Logo */}
        <div className="px-6 py-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 overflow-hidden"
                style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)' }}>
                <img src="/logo.png" alt="Logo" className="w-full h-full" style={{ objectFit: 'contain', padding: '3px' }}/>
              </div>
              <div>
                <p className="text-xs font-bold text-white leading-tight">Gestion</p>
                <p className="text-xs font-bold leading-tight" style={{ color: '#a5b4fc' }}>Abonnements</p>
              </div>
            </div>
            <NotificationBell align="left"/>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV.map(({ href, label, icon }) => {
            const active = isActive(href);
            return (
              <Link key={href} href={href}
                aria-current={active ? 'page' : undefined}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
                style={{
                  background: active ? 'rgba(255,255,255,0.12)' : 'transparent',
                  color: active ? '#ffffff' : 'rgba(165,180,252,0.65)',
                  borderLeft: active ? '3px solid #a78bfa' : '3px solid transparent',
                }}>
                <span>{icon}</span>
                {label}
              </Link>
            );
          })}
        </nav>

        {/* Logout */}
        <div className="px-3 py-4" style={{ borderTop: '1px solid rgba(255,255,255,0.08)' }}>
          <button onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all"
            style={{ color: 'rgba(165,180,252,0.5)' }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.15)'; e.currentTarget.style.color = '#fca5a5'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(165,180,252,0.5)'; }}>
            <LogoutIcon className="w-5 h-5"/>
            Se déconnecter
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-40 flex items-center justify-between gap-2 px-4"
        style={{ height: '56px', background: 'linear-gradient(180deg, #1e1b4b 0%, #312e81 100%)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 overflow-hidden"
            style={{ background: 'linear-gradient(135deg, #7c3aed, #4f46e5)' }}>
            <img src="/logo.png" alt="Logo" className="w-full h-full" style={{ objectFit: 'contain', padding: '2px' }}/>
          </div>
          <p className="text-sm font-bold text-white truncate">Gestion Abonnements</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <NotificationBell/>
          <button onClick={logout} aria-label="Se déconnecter"
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{ color: 'rgba(165,180,252,0.7)' }}>
            <LogoutIcon className="w-5 h-5"/>
          </button>
        </div>
      </header>

      {/* Mobile bottom tab bar */}
      <nav aria-label="Navigation principale" className="mobile-navigation md:hidden fixed bottom-0 left-0 right-0 z-40 flex items-stretch"
        style={{ background: '#1e1b4b', borderTop: '1px solid rgba(255,255,255,0.08)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {NAV.map(({ href, shortLabel, icon }) => {
          const active = isActive(href);
          return (
            <Link key={href} href={href}
              aria-current={active ? 'page' : undefined}
              className="flex-1 flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium"
              style={{ color: active ? '#ffffff' : 'rgba(165,180,252,0.6)' }}>
              {icon}
              {shortLabel}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
