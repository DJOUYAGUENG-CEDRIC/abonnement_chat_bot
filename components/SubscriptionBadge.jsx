export default function SubscriptionBadge({ subscription }) {
  const { cycle, cancelled_at, payment_type } = subscription;
  const state = cancelled_at ? 'cancelled' : cycle?.scheduled ? 'scheduled' : cycle?.priceMissing ? 'unpriced' : cycle?.status || 'due';
  const styles = {
    cancelled: ['Annulé', '#f1f5f9', '#64748b'], scheduled: ['Non démarré', '#eff6ff', '#2563eb'],
    unpriced: ['Tarif à définir', '#fffbeb', '#b45309'],
    paid: [payment_type === 'cash_once' ? 'Payé définitivement' : 'À jour', '#dcfce7', '#16a34a'],
    partial: ['Paiement partiel', '#fffbeb', '#d97706'], due: ['Premier paiement attendu', '#fefce8', '#a16207'],
    overdue: ['Expiré', '#fee2e2', '#dc2626'],
  };
  const [label, background, color] = styles[state];
  return <div className="space-y-1"><span className="inline-block px-2 py-1 rounded-full text-xs font-bold" style={{ background, color }}>{label}</span>
    {!cancelled_at && cycle?.expiresAt && <p className="text-[11px] text-slate-500">Échéance : {cycle.expiresAt}</p>}
    {!cancelled_at && cycle?.totalDue > 0 && <p className="text-[11px] font-semibold" style={{ color }}>Solde : {cycle.totalDue.toLocaleString('fr-FR')} FCFA</p>}
  </div>;
}
