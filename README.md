# RéSo Home

App de coordination de la maison pour le couple et la famille : tâches par catégorie (Entretien, Déco, Achats, RDV famille, Ops), courses partagées, agenda commun, dépenses en DA avec partage 50/50 et scan de ticket, membres de la famille invités par code, notifications avec son au choix, mode nuit.

- **Android** : APK construit par GitHub Actions à chaque push sur `main`, téléchargeable dans *Releases > latest*.
- **iPhone** : web app (PWA) publiée sur GitHub Pages. Dans Safari : Partager > « Sur l'écran d'accueil ».

## Stack

- Vite + JavaScript (sans framework), interface reprise de la maquette « variante B », palette « Rouge cerise & marine ».
- Données en local sur chaque appareil (fonctionne hors ligne) et synchronisées en temps réel via **Supabase** (fonctions `rsh_*` + canal broadcast). Schéma : `supabase/schema.sql`.
- Scan de ticket : **Tesseract.js** (OCR français) directement sur le téléphone.
- APK : **Capacitor 8** + notifications locales (sons dans `android/app/src/main/res/raw`).

## Développer

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # web app dans dist/
npm run sounds       # régénère les sons de notification
```

Configuration Supabase : `.env.production` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, clé publique).
Secrets GitHub pour signer l'APK : `RSH_KEYSTORE_B64`, `RSH_KEYSTORE_PASSWORD` (sans eux, un APK de debug est produit).
