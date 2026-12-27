# MezLab

- `app/` : l'application. `js/data.js` données et timeframes, `js/engine.js` lecture du code Pine (PineTS 0.13.2, licence AGPL-3.0, `app/vendor/pinets-LICENSE.txt`), `js/backtest.js` simulation, `js/analysis.js` règles et analyses, `js/broker.js` ordres du replay, `js/chart.js` et `js/draw.js` chart et dessins, `js/store.js` mémoire locale et en ligne, `js/app.js`, `js/replay.js`, `js/tools.js`, `js/pages.js`, `js/labo.js` écrans ; `js/params.js` paramètres du code Pine et code optimisé, `js/optim.js` recherche des réglages, `js/market.js` dates des news et swap estimé, `js/backup.js` sauvegarde et restauration, `js/home.js` accueil et navigation, `js/share.js` image à partager, `js/mix.js` ensemble de stratégies dans un seul compte (calcul : `MB.mixList` et `MB.mixRun` dans `js/analysis.js`), `js/rr.js` RR et sessions choisis par l'utilisateur, recalculés sans relancer le code Pine (`MB.compact` garde les signaux avec le résultat), `js/ind.js` indicateurs pendant le backtest manuel, zones seulement (`MB.zonesOnly`) et calculés avec le passé seulement (`ind` dans `js/worker.js`), `js/cloud.js` compte et synchronisation Firebase, `js/device.js` APK, fichiers du téléphone et heure exacte, `sw.js` ouverture sans Internet, `js/firms.js` règles des prop firms (lues le 25/12/2026) et simulation des comptes.
- Données : prix (bid), spread et nombre de ticks des archives publiques Exness (ticks.ex2archive.com, compte Standard) ; bougies et volume du Bitcoin : fichiers publics Binance. L'app montre les bougies depuis janvier 2020 ; les derniers mois de 2019 sont cachés et servent à préparer les indicateurs.
- `tools/download.py DOSSIER` (environ 12 Go lus, `gcc` et `unzip` nécessaires) puis `tools/prepare.py DOSSIER app/data` : reconstruit tout.
- `tools/update.py app/data` : ajoute seulement les nouvelles bougies ; la dernière ligne donne les fichiers à remettre en ligne.
- `android/` : enveloppe Android (WebView) qui ouvre le site, donc les mises à jour du site arrivent sans réinstaller. `android/build.sh` fabrique et signe l'APK ; il est servi dans `app/apk/mezlab.apk`, et `app/apk/version.json` annonce une nouvelle version. La clé de signature n'est pas dans ce dépôt.
- `tests/run.cjs` : tests (`node tests/run.cjs`), `tests/serve.cjs PORT` : serveur local.

Tout est gardé en UTC.

## Version en un seul fichier
`python3 tools/html.py DOSSIER_POLICES DOSSIER_SORTIE` fabrique `MezLab.html` (5m à 1D) et `MezLab-complet.html` (avec 1m et 3m). S'ouvre par double-clic, sans Internet. Polices : fichiers `*-latin-wght-normal.woff2` de `@fontsource-variable/red-hat-text`, `red-hat-display` et `red-hat-mono`.

## Données
Le robot `.github/workflows/donnees.yml` passe du 2 au 6 de chaque mois : il ajoute les nouvelles bougies (`tools/update.py`), lance les tests, range les données dans la « release » `donnees` (`tools/ranger.sh`) et relance la mise en ligne, qui les reprend avec `tools/prendre.sh`. Les fichiers de `app/data` dans le dépôt sont la base de départ. `DONNEES.md` garde la trace de chaque mise à jour. Les dates FOMC, NFP et CPI de `js/market.js` vont jusqu'à fin 2027 et s'ajoutent à la main.

## Firebase
Le site demande un compte. Le premier compte créé devient admin (page Comptes : ouvrir ou fermer la création de comptes, bloquer, supprimer). Les stratégies sont dans Firestore, sous `u/<compte>/` ; les règles sont dans `firestore.rules` : chacun lit et écrit seulement ses propres documents, un compte bloqué ne lit plus rien, et l'admin peut lire les stratégies et les résultats des autres comptes (l'écran d'inscription le dit). La configuration dans `js/cloud.js` est publique par nature ; aucun mot de passe n'est dans ce dépôt.
