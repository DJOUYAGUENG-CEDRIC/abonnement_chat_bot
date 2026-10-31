export class ValidationError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export function positiveId(value) {
  if (typeof value !== 'number' && typeof value !== 'string') throw new ValidationError('Identifiant invalide.');
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ValidationError('Identifiant invalide.');
  return id;
}
export function money(value, allowZero = false) {
  if (typeof value !== 'number' && typeof value !== 'string') throw new ValidationError('Montant invalide.');
  const n = Number(value);
  if (!String(value).trim() || !Number.isFinite(n) || n < 0 || (!allowZero && n === 0) || n > 99999999.99 || Math.abs(n * 100 - Math.round(n * 100)) > 0.00001) {
    throw new ValidationError('Montant positif requis, avec au maximum deux décimales.');
  }
  return n;
}
export function dateKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new ValidationError('Date invalide (AAAA-MM-JJ requis).');
  const d = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value || value < '1900-01-01' || value > '2200-12-31') throw new ValidationError('Date invalide.');
  return value;
}
export function textField(value, required = false) {
  if (typeof value !== 'string' || value.length > 10000 || (required && !value.trim())) throw new ValidationError('Texte invalide ou champ obligatoire manquant.');
  return value.trim();
}
export function subscriptionInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError('Objet JSON requis.');
  const name = textField(body.name, true);
  const subscription_start = dateKey(body.subscription_start);
  const subscription_end = body.subscription_end ? dateKey(body.subscription_end) : null;
  if (subscription_end && subscription_end < subscription_start) throw new ValidationError('La fin doit être postérieure au début.');
  const payment_type = body.payment_type || 'monthly';
  const category = body.category || 'chatbot';
  if (!['monthly', 'cash_year', 'cash_once'].includes(payment_type) || !['chatbot', 'application'].includes(category)) throw new ValidationError('Type de paiement ou catégorie invalide.');
  const url = textField(body.url ?? '');
  const github_url = textField(body.github_url ?? '');
  for (const link of [url, github_url]) {
    if (link) { try { if (!['https:', 'http:'].includes(new URL(link).protocol)) throw new Error(); } catch { throw new ValidationError('Lien HTTP ou HTTPS invalide.'); } }
  }
  return { name, subscription_start, subscription_end, payment_type, category, url, github_url: category === 'chatbot' ? github_url : '', monthly_price: money(body.monthly_price ?? 0, true) };
}
export function clientInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ValidationError('Objet JSON requis.');
  return { name: textField(body.name, true), phone: textField(body.phone, true), notes: textField(body.notes ?? ''),
    referred_by_id: body.referred_by_id ? positiveId(body.referred_by_id) : null,
    referred_by_name: textField(body.referred_by_name ?? '') };
}
export function errorResponse(err) {
  if (err instanceof ValidationError || err instanceof SyntaxError) return Response.json({ error: err instanceof SyntaxError ? 'Requête JSON invalide.' : err.message }, { status: err.status || 400 });
  console.error('API request failed:', err.code || err.name);
  return Response.json({ error: 'Impossible de confirmer l’opération. Actualisez l’historique avant de réessayer.' }, { status: 500 });
}
