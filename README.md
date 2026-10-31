# Gestion Abonnements

Administration des clients, chatbots et applications. Next.js 16, React 19,
Tailwind 4, PostgreSQL/Neon et Resend. Montants en FCFA ; dates métier en
`Africa/Douala`.

## Règles de facturation

- Un mensuel suit des périodes fixes de **30 jours depuis le premier versement**.
  Un annuel suit des périodes de **365 jours**. La date de création du contrat
  n'est pas le point de départ si le premier paiement est plus tardif.
- Premier paiement le 15 mars 2026 : première échéance le 14 avril. Sans paiement
  couvrant le cycle suivant, le statut devient **expiré dès le 14 avril**.
- Les versements règlent les périodes les plus anciennes, puis constituent des
  avances. Les périodes impayées restent dues. Un paiement tardif ne déplace
  jamais les dates des cycles : un renouvellement le 20 avril pour un premier
  paiement le 15 mars donne une échéance au 14 mai, si les montants sont suffisants.
- Un versement partiel ne valide pas un cycle entier. Sa date démarre néanmoins
  le premier cycle. Le solde d'un cycle et le solde total sont distincts.
- Avant tout paiement : premier versement attendu, aucune fausse date d'expiration
  ni accumulation de cycles avant le démarrage. Une date de début future indique
  un contrat non démarré. L'ancienne première échéance négociée d'un annuel reste
  prise en compte avant son premier versement.
- Le paiement unique est un solde cumulatif sans renouvellement ni expiration.
- Tous les versements liés au contrat participent au calcul, y compris les
  anciens paiements sans `cycle_start` et les espèces ajoutées à un mensuel.
  `cycle_start` reste conservé comme information historique ; la nouvelle
  affectation aux cycles est calculée en lecture, sans réécriture des lignes.
- L'annulation conserve le contrat et les encaissements et l'exclut des rappels
  et créances à recouvrer. La fiche est calculée à la date d'annulation.
  La réactivation reprend la cadence d'origine, y compris les périodes écoulées.

`lib/billing.js` est l'unique moteur ; `lib/subscriptions.js` fournit les mêmes
statuts aux listes, fiches clients, statistiques et rappels. Les échéances à sept
jours sont annoncées séparément des sommes actuellement dues. Les écrans se
rafraîchissent après mutation, entre onglets, au retour sur la fenêtre et toutes
les minutes.

## Chiffre d'affaires et suivi financier

Le CA affiché désigne les **encaissements enregistrés**, pas des factures émises
ou du bénéfice. Il repose sur la date réelle `paid_at` (et non les anciennes
colonnes `year`/`month` de facturation). Les encaissements de contrats annulés
restent inclus. Une avance ne compte qu'une seule fois, à son encaissement.

Le tableau de bord propose les totaux du jour, du mois, de l'année, de toute
l'histoire, et d'une période libre ; des filtres par client, catégorie et type ;
des répartitions par client/catégorie/type ; les douze derniers mois ; le journal
des versements et un export CSV de la sélection. Les montants contractuels
théoriques et les soldes à recouvrer sont séparés du CA.

Les filtres financiers s'appliquent aux encaissements et montants contractuels.
Les statuts, créances et rappels restent la situation globale actuelle ; les
graphiques sur douze mois appliquent les filtres de dimension mais conservent
leur propre période glissante. Ces périmètres sont indiqués dans l'interface.

## Protection de la production

Les requêtes ordinaires ne créent, ne modifient et ne suppriment aucun objet de
schéma. `ensureTables` vérifie uniquement la présence des tables. Avant de
déployer cette version, exécuter une seule fois
`migrations/20261021_notification_reads.sql` sur une copie validée puis sur la
base de production. Cette migration ajoute uniquement les accusés de lecture
des alertes et ne modifie ni abonnements, ni paiements, ni chiffre d'affaires,
ni historique des e-mails.

Les clients/contrats ayant des encaissements ne peuvent pas être supprimés par
cascade depuis l'application. Utiliser l'annulation. Les mutations de paiement
et les opérations susceptibles de modifier leur interprétation verrouillent
le contrat dans une transaction. La suppression d'un versement vérifie aussi
son appartenance au contrat. Les erreurs de requête restent visibles et les
soumissions simultanées depuis un même écran sont bloquées.

Le tarif, le type de paiement et la date de début sont verrouillés après un
encaissement pour ne pas recalculer tout l'historique à un nouveau tarif. Un
tarif auparavant non défini peut être renseigné. Une évolution de tarif datée
nécessitera une gestion dédiée des versions tarifaires ; elle n'est pas simulée
en écrasant les anciens montants.

Les dates historiques utilisées sont celles déjà enregistrées dans `paid_at`.
Si un ancien versement a été saisi avec une date différente de son encaissement
réel, son calendrier devra être contrôlé à partir des justificatifs. Aucun
backfill ni correction de données réelles n'a été exécuté pendant ce travail.
Les recettes/annulations historiques ne sont pas inventées à partir des statuts.

## Développement et vérification

Installer les dépendances avec `npm ci`, puis `npm run dev`. Variables utilisées :
`DATABASE_URL`, `ADMIN_PASSWORD`, `CRON_SECRET`, `RESEND_API_KEY`, `RESEND_FROM`,
`NOTIFY_EMAIL`. Ne jamais committer `.env.local`.

`npm test` (Node 24) vérifie les règles financières, les API avec une base
entièrement simulée, les protections contre les suppressions et le rendu des
cinq écrans avec des fixtures. Les tests ne chargent pas `.env.local` et
n'ouvrent aucune connexion à Neon. `npm run build` vérifie aussi la compilation
et les types. La compilation de validation a été exécutée avec une URL SQL
factice et des identifiants de test.

La tâche Vercel existante appelle `/api/cron/check-expirations` chaque jour à
07:00 UTC (08:00 au Cameroun), avec `Authorization: Bearer CRON_SECRET`.
Elle envoie le résumé à `NOTIFY_EMAIL` et mémorise les notifications après un
envoi réussi. Aucun email réel n'a été envoyé pendant la validation.

Le travail local n'effectue aucun déploiement. Une validation sur une copie de
la base et une sauvegarde/branche Neon avant mise en production permettent de
contrôler les anciens calendriers sans toucher aux données originales.
