# Déploiement (site statique, sans build)

Ce dossier est un site statique : aucune commande de build, aucune dépendance. Dans Vercel, le preset doit être « Other » (ou aucun), la commande de build vide et le dossier de sortie « . » ; le fichier `vercel.json` le déclare déjà.

Déployer depuis ce dossier : `npx vercel deploy` (test), puis `npx vercel deploy --prod` (production).

## Paiement GeniusPay

Variables à ajouter dans Vercel (projet tiktok-kit-2027-c2my, Settings, Environment Variables, environnement Production), puis redéployer :

- `GENIUSPAY_API_KEY` : clé publique `pk_live_…` (ou `pk_sandbox_…` pour les tests)
- `GENIUSPAY_API_SECRET` : clé secrète `sk_live_…` (ou `sk_sandbox_…`)
- `GENIUSPAY_WEBHOOK_SECRET` : secret `whsec_…` du webhook
- `SUPABASE_SECRET_KEY` : clé secrète du projet Supabase « Tiktokkit2027 » (`vuxmprozgnochxxrymrt`), posée par l'intégration Supabase de Vercel. `TKK_SUPABASE_SERVICE_KEY` passe avant, `SUPABASE_SERVICE_ROLE_KEY` après

Webhook à déclarer dans GeniusPay : `https://tiktokit2027.vercel.app/webhook/geniuspay`

Contrôle : ouvrir cette même adresse dans un navigateur. Elle doit afficher `"ok": true`. Une commande ne passe à « payé » que par ce webhook signé.

## E-mails aux clients

Envoi par Gmail (choix du 26/12/2026). Rien ne part tant que ces étapes ne sont pas faites, et le site fonctionne normalement sans elles.

1. Exécuter `supabase/emails.sql` dans Supabase (SQL Editor), une seule fois.
2. Dans Vercel, environnement Production, puis redéployer :
   - `GMAIL_USER` : l'adresse Gmail qui envoie
   - `GMAIL_APP_PASSWORD` : le mot de passe d'application de cette même adresse
   - `CRON_SECRET` : un long texte au hasard (rappel quotidien des commandes non payées, à 10 h UTC)
3. « Mot de passe oublié » part de Supabase : SMTP Gmail, modèle `supabase/modeles-email/mot_de_passe_oublie.html` et « Site URL » réglés le 26/12/2026.

Avec un domaine validé, plus tard : enlever `GMAIL_USER`, puis ajouter `EMAIL_FROM` et `RESEND_API_KEY` (ou `BREVO_API_KEY`).
