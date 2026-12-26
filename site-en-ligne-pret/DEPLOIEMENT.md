# Déploiement (site statique, sans build)

Ce dossier est un site statique : aucune commande de build, aucune dépendance. Dans Vercel, le preset doit être « Other » (ou aucun), la commande de build vide et le dossier de sortie « . » ; le fichier `vercel.json` le déclare déjà.

Déployer depuis ce dossier : `npx vercel deploy` (test), puis `npx vercel deploy --prod` (production).
