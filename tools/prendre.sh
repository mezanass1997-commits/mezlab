#!/bin/bash
# Prend les données les plus récentes dans la « release » donnees du dépôt et les met dans app/data.
# Elles sont rangées là, et pas dans l'historique git, qui grossirait de 32 Mo par mois.
set -euo pipefail
cd "$(dirname "$0")/.."; R=${GITHUB_REPOSITORY:?}
if ! L=$(gh release view donnees -R "$R" --json assets --jq '.assets[].name' 2>/tmp/err); then
  grep -qi 'not found' /tmp/err && { echo "Pas encore de données à part : on garde celles du dépôt."; exit 0; }
  cat /tmp/err; exit 1
fi
F=$(grep -E '^data-[0-9]{4}-[0-9]{2}-[0-9]{2}\.tar$' <<<"$L" | sort | tail -1 || true)
[ -n "$F" ] || { echo "Aucun fichier de données : on garde celles du dépôt."; exit 0; }
HERE=$(python3 -c 'import json; print(json.load(open("app/data/index.json"))["built"])')
[[ "${F:5:10}" < "$HERE" ]] && { echo "Le dépôt est plus récent ($HERE)."; exit 0; }
T=$(mktemp -d); gh release download donnees -R "$R" -p "$F" -D "$T"
mkdir "$T/d"; tar -xf "$T/$F" -C "$T/d"; python3 -c 'import json,sys; json.load(open(sys.argv[1]))["m"]["US100"]' "$T/d/index.json"
cp "$T"/d/*.json app/data/; echo "Données du ${F:5:10} en place."
