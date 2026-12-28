#!/bin/bash
# Range app/data dans la « release » donnees : le nouveau fichier d'abord, puis on garde seulement les 2 derniers.
set -euo pipefail
cd "$(dirname "$0")/.."; R=${GITHUB_REPOSITORY:?}; D=$(python3 -c 'import json; print(json.load(open("app/data/index.json"))["built"])'); F=data-$D.tar
T=$(mktemp -d); tar -cf "$T/$F" -C app/data $(cd app/data && ls *.json)
gh release view donnees -R "$R" >/dev/null 2>&1 || gh release create donnees -R "$R" --title "Données des marchés" --notes "Bougies des 9 marchés, mises à jour chaque lundi par le robot. Rien à télécharger ici : MezLab les prend tout seul."
gh release upload donnees "$T/$F" -R "$R" --clobber
gh release view donnees -R "$R" --json assets --jq '.assets[].name' | grep -E '^data-.*\.tar$' | sort | head -n -2 | while read -r x; do gh release delete-asset donnees "$x" -R "$R" -y; done
