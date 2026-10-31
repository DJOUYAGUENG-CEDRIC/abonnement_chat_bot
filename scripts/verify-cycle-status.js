// Read-only production diagnostic. Uses the application's shared billing engine.
// This script is not part of npm test and is never run automatically.
const fs = require('fs');
const path = require('path');
const envPath = path.join(__dirname, '..', '.env.local');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const match = line.match(/^([A-Z_]+)=(.*)$/);
    if (match && !process.env[match[1]]) process.env[match[1]] = match[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
}
async function main() {
  const { loadSubscriptions } = await import('../lib/subscriptions.js');
  const { subscriptions } = await loadSubscriptions();
  console.table(subscriptions.map(s => ({ client:s.client_name, abonnement:s.name, type:s.payment_type,
    statut:s.cancelled_at ? 'cancelled' : s.cycle.status, premier_paiement:s.cycle.firstPaymentDate,
    echeance:s.cycle.expiresAt, encaisse:s.cycle.totalPaid, solde_total:s.cycle.totalDue })));
}
main().catch(() => { console.error('Diagnostic impossible. Vérifier la configuration et l’accès à la base.'); process.exitCode=1; });
