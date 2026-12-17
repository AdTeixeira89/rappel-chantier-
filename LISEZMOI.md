# Rappel Chantier

Application web mobile (PWA) pour l’artisan solo d’entretien récurrent : ramonage, chauffage, PAC et clim, piscine, jardin, dépannage.

> Chaque matin, les clients à rappeler, la tournée du jour, et le bon d’intervention signé avant de repartir — sans logiciel de chantier.

## Version téléphone (en ligne sur GitHub Pages)

À chaque modification poussée sur `main`, GitHub construit la version téléphone et la met en ligne (`.github/workflows/pages.yml`).
Cette version n’a pas besoin de Firebase : pas de compte, les données sont gardées sur le téléphone (IndexedDB) et l’app marche hors ligne.
Pensez à faire une sauvegarde de temps en temps (Réglages > Exporter), à restaurer avec Réglages > Restaurer.
Pas de synchronisation entre appareils ni de rappels automatiques par e-mail : il faut pour cela la version Firebase ci-dessous.

Réglage unique sur GitHub : Settings > Pages > Source : **GitHub Actions**.

## Essayer tout de suite, sans Firebase

```bash
npm install
npm run essai
```

Ouvrez l’adresse affichée sur votre téléphone (même Wi-Fi). En mode essai, Firebase est remplacé par un stockage local dans le navigateur : créez un compte fictif, des clients de démonstration sont chargés.

## Mise en service avec Firebase

1. Créez un projet sur <https://console.firebase.google.com> (offre Blaze, nécessaire pour les fonctions et l’envoi d’e-mails).
2. Activez **Authentication > E-mail/Mot de passe** et **Firestore** (région `europe-west1` ou `eur3`).
3. Ajoutez une **application Web**, copiez `.env.example` en `.env.local` et collez la configuration.
4. Installez l’outil : `npm install -g firebase-tools`, puis `firebase login` et `firebase use --add`.
5. Rappels automatiques (facultatif) : créez un compte <https://www.brevo.com>, validez une adresse d’envoi, puis :
   ```bash
   firebase functions:secrets:set BREVO_API_KEY
   ```
   Au premier déploiement, Firebase demande `EXPEDITEUR_EMAIL` (l’adresse validée) et `BASE_URL` (ex. `https://votre-projet.web.app`).
6. `cd functions && npm install && cd ..`
7. `npm run deploy` : lance les tests, construit l’app, publie l’hébergement, les règles Firestore et les fonctions.

L’app est alors installable depuis Safari ou Chrome : « Ajouter à l’écran d’accueil ».

## Tests

```bash
npm test             # logique métier, PDF, rappels serveur (32 tests)
npm run test:rules   # règles de sécurité Firestore sur l'émulateur (Java 21+ requis ; Java 25 avec firebase-tools 16)
```

| Exigence du cahier des charges | Où c’est testé |
|---|---|
| Import CSV sans doublon | `tests/domain/domaine.test.js` « Import CSV sans doublon » |
| Prochaine échéance après intervention | « Calcul de la prochaine échéance » |
| Rappel envoyé une seule fois par échéance | « Rappels automatiques », `tests/domain/fonctions.test.js` |
| Rendez-vous pris qui retire le client des rappels | « Clients à rappeler » |
| PDF avec client, équipement, date, signature | `tests/domain/pdf.test.js` |
| États fait, à facturer, payé et totaux du mois | « Suivi » |
| Un artisan ne peut pas lire les clients d’un autre | `tests/rules/regles.test.js` (émulateur) |
| Bon signé hors ligne puis synchronisé | **à vérifier sur téléphone** (voir ci-dessous) |
| Suppression du compte et export | **à vérifier sur un projet réel** |

## Organisation

```
src/domain/     logique métier pure, testée (échéances, rappels, CSV, suivi, planning, PDF, métiers)
src/ui/         écrans : aujourdhui, clients, import, planning, bon, suivi, reglages, auth
src/store.js    accès Firestore, cache hors ligne, journal d'actions
functions/      envoi des rappels (8 h chaque matin), page de réponse client, nettoyage de compte
firestore.rules chaque artisan ne voit que /artisans/{son uid}/…
essai/          remplaçants locaux de Firebase pour « npm run essai »
```

### Choix techniques

- **Hors ligne** : cache persistant Firestore. Les écritures partent dès le retour du réseau ; l’en-tête affiche « Hors ligne » ou « N en attente d’envoi ». Le bon en cours est aussi gardé sur l’appareil à chaque saisie.
- **Photos et signatures** : compressées (JPEG 1280 px, environ 600 Ko au plus), stockées dans Firestore (`medias`) pour profiter de la même file hors ligne. Pas de Cloud Storage à configurer.
- **PDF** : généré sur le téléphone à la demande, à partir des données archivées dans la fiche. Partage natif (e-mail, WhatsApp…) ou téléchargement.
- **Anti-doublon des rappels** : identifiant déterministe `équipement__échéance__canal` réservé en transaction. Un envoi en échec est retenté le lendemain ; un envoi réussi, une réponse, un refus ou un rendez-vous pris ferment la boucle.
- **Aucune clé secrète dans le navigateur** : la configuration Web Firebase est publique par nature ; la clé Brevo est un secret côté serveur.

## Reste à faire avant la mise en vente

- Paiement de l’abonnement (Stripe par exemple) : les prix et l’essai de 30 jours sont affichés, rien n’est encore encaissé, et l’accès n’est jamais bloqué.
- Offre « jusqu’à trois utilisateurs » : le modèle de données est mono-artisan.
- Relecture juridique du modèle d’attestation de ramonage et des mentions RGPD (politique de confidentialité, droit d’accès des clients finaux).
- Le coût des SMS affiché (0,08 € par SMS) est une estimation à ajuster selon votre offre Brevo.
