'use client';

import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

let openModals = 0;
let previousOverflow = '';

export default function Modal({ isOpen, onClose, title, children, maxWidth = 'max-w-md' }) {
  const titleId = useId();
  const panel = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!isOpen) return;
    const trigger = document.activeElement;
    if (openModals++ === 0) { previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    const focusable = () => Array.from(panel.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]') || []).filter(el => el.getClientRects().length > 0);
    const frame = requestAnimationFrame(() => (panel.current?.querySelector('[autofocus]') || focusable().find(el => el.tagName !== 'BUTTON') || panel.current)?.focus());
    const onKey = event => {
      const panels = document.querySelectorAll('[data-modal-panel]');
      if (panels[panels.length - 1] !== panel.current) return;
      if (event.key === 'Escape') { event.preventDefault(); close.current(); }
      if (event.key === 'Tab') {
        const elements = focusable();
        const first = elements[0], last = elements[elements.length - 1];
        if (!first) { event.preventDefault(); panel.current?.focus(); }
        else if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === panel.current)) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame); document.removeEventListener('keydown', onKey);
      if (--openModals === 0) document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;
  return createPortal(
    <div className="modal-layer fixed inset-0 z-[80] flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-sm" aria-hidden="true" onClick={()=>close.current()}/>
      <section ref={panel} data-modal-panel role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}
        className={`modal-panel relative ${maxWidth} rounded-2xl fade-in`}>
        <div className="modal-header">
          <h2 id={titleId} className="text-base font-bold min-w-0 text-slate-900">{title}</h2>
          <button type="button" aria-label="Fermer la fenêtre" onClick={()=>close.current()}
            className="w-10 h-10 -mt-1 -mr-1 shrink-0 rounded-xl flex items-center justify-center bg-slate-100 text-slate-500 hover:bg-slate-200 text-2xl transition-colors">×</button>
        </div>
        <div className="modal-body">{children}</div>
      </section>
    </div>, document.body
  );
}
