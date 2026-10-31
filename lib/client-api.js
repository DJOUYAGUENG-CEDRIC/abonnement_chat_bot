'use client';
import { useEffect, useRef, useState } from 'react';

export async function apiFetch(url, options) {
  let response;
  try { response = await fetch(url, { cache: 'no-store', ...options }); }
  catch { throw new Error('Connexion interrompue. Actualisez l’historique avant de saisir à nouveau un paiement.'); }
  if (!response.ok) {
    if (response.status === 401) window.location.assign('/login');
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Opération impossible (${response.status}).`);
  }
  if (options?.method && options.method !== 'GET') {
    window.dispatchEvent(new Event('subscriptions-changed'));
    if (typeof BroadcastChannel !== 'undefined') {
      const channel = new BroadcastChannel('subscriptions'); channel.postMessage('refresh'); channel.close();
    }
  }
  return response;
}
export function useSyncRefresh(load) {
  const latest = useRef(load);
  latest.current = load;
  useEffect(() => {
    const refresh = () => { if (document.visibilityState !== 'hidden') Promise.resolve(latest.current()).catch(() => {}); };
    window.addEventListener('focus', refresh);
    window.addEventListener('subscriptions-changed', refresh);
    const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('subscriptions') : null;
    if (channel) channel.onmessage = refresh;
    const interval = setInterval(refresh, 60000);
    return () => { clearInterval(interval); channel?.close(); window.removeEventListener('focus', refresh); window.removeEventListener('subscriptions-changed', refresh); };
  }, []);
}
export function useActionFeedback(setSaving) {
  const [error, setError] = useState('');
  const busy = useRef(false);
  const safeAction = action => async (...args) => {
    args[0]?.preventDefault?.();
    if (busy.current) return;
    busy.current = true; setError('');
    try { return await action(...args); }
    catch (err) { setError(err.message || 'Opération impossible.'); }
    finally { busy.current = false; setSaving(false); }
  };
  return { error, setError, safeAction };
}
