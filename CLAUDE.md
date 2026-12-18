# Rappel Chantier — consignes pour Claude Code

PWA mobile en français pour l'artisan solo d'entretien récurrent (ramonage, chauffage…). Le cahier des charges et l'organisation du code sont dans `LISEZMOI.md`.

## Deux versions, un seul code
- **Version téléphone** (`npm run build:telephone`) : celle qui est en ligne sur GitHub Pages. Sans compte ni Firebase, les données sont dans IndexedDB sur le téléphone (`essai/` remplace les modules Firebase). Elle est mise en ligne automatiquement à chaque push sur `main` (`.github/workflows/pages.yml`).
- **Version Firebase** (`npm run build`) : comptes, synchronisation et rappels automatiques (`functions/`). Elle n'est pas encore déployée.

## Règles
- Toute l'interface est en français, avec de gros boutons tactiles et un contraste fort.
- La logique métier va dans `src/domain/` (pure et testée). Les écrans vont dans `src/ui/`. L'accès aux données passe uniquement par `src/store.js`.
- Après chaque modification, lance `npm test`. Il ne faut casser aucun test.
- Les valeurs venant des données s'affichent avec `esc()` (dans `src/ui/kit.js`), jamais en HTML brut.
- Les dates sont au format local AAAA-MM-JJ (`src/domain/dates.js`). N'utilise jamais `toISOString()` pour une date du jour.
- Garde la compatibilité des données déjà enregistrées sur les téléphones : on ne renomme pas un champ sans prévoir de conversion.
- Explique en français, en quelques lignes, ce qui a été fait et testé.
