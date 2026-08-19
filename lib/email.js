import { Resend } from 'resend';

let _resend = null;
function getResend() {
  if (!_resend) _resend = new Resend(process.env.RESEND_API_KEY);
  return _resend;
}

function row(i) {
  const date = new Date(i.subscription_end).toLocaleDateString('fr-FR');
  return `<tr>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${i.client_name}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${i.chatbot_name}</td>
    <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;">${date}</td>
  </tr>`;
}

function table(items) {
  return `<table style="border-collapse:collapse;width:100%;font-size:14px;">
    <thead><tr>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Client</th>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Chatbot</th>
      <th style="text-align:left;padding:8px 12px;color:#64748b;font-size:12px;">Date de fin</th>
    </tr></thead>
    <tbody>${items.map(row).join('')}</tbody>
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

  const subjectParts = [];
  if (expired.length > 0) subjectParts.push(`${expired.length} expiré(s)`);
  if (soon.length > 0) subjectParts.push(`${soon.length} bientôt expiré(s)`);
  const subject = `⚠ Abonnements — ${subjectParts.join(' · ')}`;

  const html = `
    <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#0f172a;max-width:560px;margin:0 auto;">
      <h2 style="margin-bottom:4px;">Gestion Abonnements</h2>
      <p style="color:#64748b;font-size:14px;margin-top:0;">Résumé des abonnements à surveiller.</p>
      ${expired.length > 0 ? `
        <h3 style="color:#dc2626;font-size:15px;margin-bottom:8px;">⚠ Expirés (${expired.length})</h3>
        ${table(expired)}
      ` : ''}
      ${soon.length > 0 ? `
        <h3 style="color:#d97706;font-size:15px;margin:20px 0 8px;">⏳ Expire bientôt — 7 jours (${soon.length})</h3>
        ${table(soon)}
      ` : ''}
    </div>
  `;

  return getResend().emails.send({ from, to, subject, html });
}
