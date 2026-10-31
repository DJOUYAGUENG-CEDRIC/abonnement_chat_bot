import { Resend } from 'resend';

let _resend = null;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
function getResend() {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

function cycleRow(i) {
  const date = i.cycle_end ? new Date(`${i.cycle_end}T12:00:00Z`).toLocaleDateString('fr-FR', { timeZone: 'Africa/Douala' }) : 'Premier paiement attendu';
  return `<tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(i.client_name)}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(i.chatbot_name)}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${date}</td>
  </tr>`;
}

function cycleTable(items) {
  return `<table style="border-collapse:collapse;width:100%;font-size:14px;">
    <thead><tr>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Client</th>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Abonnement</th>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Échéance du cycle</th>
    </tr></thead>
    <tbody>${items.map(cycleRow).join('')}</tbody>
  </table>`;
}

function balanceRow(i) {
  return `<tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(i.client_name)}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${escapeHtml(i.chatbot_name)}</td>
  </tr>`;
}

function balanceTable(items) {
  return `<table style="border-collapse:collapse;width:100%;font-size:14px;">
    <thead><tr>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Client</th>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Abonnement</th>
    </tr></thead>
    <tbody>${items.map(balanceRow).join('')}</tbody>
  </table>`;
}

export async function sendExpirationDigest(items) {
  const to = process.env.NOTIFY_EMAIL;
  const from = process.env.RESEND_FROM || 'onboarding@resend.dev';
  if (!process.env.RESEND_API_KEY || !to) {
    return { skipped: true, reason: 'RESEND_API_KEY ou NOTIFY_EMAIL manquant' };
  }

  const expired = items.filter(i => i.notif_type === 'expired');
  const soon = items.filter(i => i.notif_type === 'expiring_soon');
  const unpaid = items.filter(i => i.notif_type === 'unpaid_balance');

  const subjectParts = [];
  if (expired.length > 0) subjectParts.push(`${expired.length} en retard`);
  if (soon.length > 0) subjectParts.push(`${soon.length} à régler`);
  if (unpaid.length > 0) subjectParts.push(`${unpaid.length} impayé(s)`);
  const subject = `⚠ Abonnements — ${subjectParts.join(' · ')}`;

  const html = `
    <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;max-width:560px;margin:0 auto;">
      <h2 style="margin-bottom:4px;">Gestion Abonnements</h2>
      <p style="color:#64748b;font-size:14px;margin-top:0;">Résumé des abonnements à régler.</p>
      ${expired.length > 0 ? `
        <h3 style="color:#dc2626;font-size:15px;margin-bottom:8px;">⚠ En retard de paiement (${expired.length})</h3>
        ${cycleTable(expired)}
      ` : ''}
      ${soon.length > 0 ? `
        <h3 style="color:#d97706;font-size:15px;margin:20px 0 8px;">○ Échéances à venir et règlements attendus (${soon.length})</h3>
        ${cycleTable(soon)}
      ` : ''}
      ${unpaid.length > 0 ? `
        <h3 style="color:#d97706;font-size:15px;margin:20px 0 8px;">💵 Solde impayé (${unpaid.length})</h3>
        ${balanceTable(unpaid)}
      ` : ''}
    </div>
  `;

  return getResend().emails.send({ from, to, subject, html });
}
