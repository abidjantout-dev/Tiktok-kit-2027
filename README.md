# TikTok Kit 2027 — site + comptes + paiements API (sans Chariow, sans liens statiques)

Stack : **Vercel** (hébergement + fonctions serveur `api/`) · **Supabase** (Auth + Postgres : profils, commandes, formulaires, leads, paiements) · **GeniusPay** (paiement principal, API) + **SasPay** (secours, API). Aucun Chariow, aucun lien de paiement pré-créé : le serveur crée chaque paiement à la volée via l'API du rail, puis redirige le client sur la page sécurisée du rail (Mobile Money de son pays).

## Pages
- `/` — landing page (3 offres : 25 000 / 49 000 / 99 000 FCFA, bêta BETA30 = 34 300 FCFA)
- `/compte.html` (ou `/compte`) — **espace client** : inscription/connexion, ma formule, suivi d'avancement, paiement, formulaire. Si le compte est admin, le **panneau Administration** s'affiche dans la même page. `/admin` redirige vers `/compte.html`.
- `/formulaire.html` (ou `/formulaire`) — formulaire après paiement, adapté au pack (`?pack=essentiel|lancement|accompagnement&ref=TKK-2027-...`), rattaché au compte connecté quand il y en a un.

## Parcours paiement (v4)
1. Le visiteur clique « Payer » sur la landing → s'il n'est pas connecté, redirection `/compte.html?next=checkout&pack=…&rail=…` (inscription = compte actif immédiatement, confirmation email désactivée sur ce projet).
2. Connecté, le navigateur appelle `POST /api/checkout` (jeton utilisateur). Le serveur vérifie le jeton via Supabase Auth, fixe le **prix côté serveur** (jamais depuis le navigateur), crée la commande `en_attente` avec `user_id`, puis appelle l'API GeniusPay (`POST /merchant/payments`, X-API-Key/Secret) ou SasPay (`POST /checkout-sessions/`, Bearer) et renvoie `checkout_url`.
3. Le client paie chez GeniusPay/SasPay (Wave, Orange, MTN, Moov… selon son pays) puis revient sur `/compte.html?paiement=retour&ref=…` : l'espace relit le statut (`GET /api/checkout?reference=…`), sans jamais modifier la commande.
4. Le **webhook** du rail (`/webhook/geniuspay`, `/webhook/saspay`, signature HMAC vérifiée) confirme le paiement : commande → `payé`, journal dans `tkk2027_payments`.
5. Le client complète le formulaire depuis son espace ; l'admin suit et fait avancer le dossier (`en_attente → payé → intake_reçu → en_cours → livré` + `progress_stage` + note visible par le client).

Si les clés API d'un rail ne sont pas encore dans Vercel, `/api/checkout` renvoie une erreur propre et le navigateur bascule sur WhatsApp avec la référence — le parcours ne casse jamais.

## Base de données (Supabase)
Schéma complet dans `supabase/schema.sql` (déjà appliqué en base). Projet `bkpzxexltcptppgolvgo` **partagé** avec l'ancien e-commerce : ses tables `orders`/`products`/`admin_users`/`expenses` sont intactes ; TikTok Kit utilise `public.profiles` + les tables préfixées `tkk2027_orders`, `tkk2027_intake_submissions`, `tkk2027_leads`, `tkk2027_payments`.

RLS (v4) : un client ne voit/écrit que ses propres lignes ; les commandes ne se créent en direct qu'authentifié pour soi (le checkout serveur, via service_role, reste la voie normale) ; lecture admin via `profiles.is_admin` (fonction `is_admin(uid)`) ; un non-admin ne peut pas s'auto-passer admin (trigger `guard_profile_admin`).

**Créer le compte admin :** s'inscrire sur `/compte.html` avec l'email admin, puis exécuter dans le SQL Editor :
```sql
update public.profiles set is_admin = true where email = 'ton@email-admin.com';
```
Le panneau admin (statistiques, commandes, formulaires dépliables, journal paiements, leads) apparaît alors dans `/compte.html`.

## Variables d'environnement (Vercel → Settings → Environment Variables)
| Variable | Rôle |
|---|---|
| `SUPABASE_URL` | URL du projet (`https://bkpzxexltcptppgolvgo.supabase.co`) |
| `SUPABASE_ANON_KEY` | clé publishable (aussi publique dans `js/config.js`) |
| `SUPABASE_SERVICE_ROLE_KEY` | clé secrète service — **serveur uniquement** (checkout + webhooks) |
| `GENIUSPAY_API_KEY` / `GENIUSPAY_API_SECRET` | clés API GeniusPay (`pk_…`/`sk_…` ; tester en `pk_test_`/`sk_test_`) |
| `GENIUSPAY_WEBHOOK_SECRET` | secret webhook GeniusPay (`whsec_…`) |
| `SASPAY_SECRET_KEY` | clé API SasPay (`sk_…`) |
| `SASPAY_WEBHOOK_SECRET` | secret webhook SasPay |

Webhooks à déclarer dans les dashboards des rails (mode test d'abord) :
- GeniusPay : `https://TON-DOMAINE/webhook/geniuspay`
- SasPay : `https://TON-DOMAINE/webhook/saspay`

Dans `js/config.js` (publique, protégée par RLS) : `supabaseUrl`, `supabaseAnonKey` (publishable), `whatsappNumber`, `metaPixelId`.

## Déploiement
- **Vercel** : projet statique sans build (`vercel.json` : cleanUrls + rewrites `/compte`, `/admin`, `/api/checkout`, `/webhook/…`) ; les fonctions `api/` sont des fonctions Node serverless.
- **GitHub** : importer ce dossier dans un dépôt puis connecter le dépôt à Vercel (le connecteur GitHub d'Arena n'est pas disponible : import manuel du ZIP).

## Avant lancement (bloqueurs)
1. Vrai numéro WhatsApp dans `js/config.js` (`whatsappNumber`) — remplace le placeholder `225000000000`
2. `SUPABASE_SERVICE_ROLE_KEY` complète dans Vercel (valeur secrète, à copier depuis le dashboard Supabase — le connecteur la masque)
3. Clés API GeniusPay + SasPay dans Vercel (test puis live) + webhooks déclarés dans leurs dashboards
4. Compte admin créé puis promu (`is_admin = true`, voir ci-dessus)
5. ID Meta Pixel dans `js/config.js` (`metaPixelId`), puis brancher les UTM des pubs Facebook vers la landing
