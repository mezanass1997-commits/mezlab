#!/bin/bash
# usage : android/build.sh URL PLATFORM_DIR BUILD_TOOLS_DIR CLE.p12 SORTIE.apk   (mot de passe de la clé dans la variable MEZ_KEY_PASS)
set -euo pipefail
URL=$1 P=$2 B=$3 KEY=$4 OUT=$(realpath -m "$5"); cd "$(dirname "$0")"; W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
cp -r res "$W/res"; sed -i "s#@URL@#$URL#" "$W/res/values/values.xml"
"$B/aapt2" compile --dir "$W/res" -o "$W/res.zip"
"$B/aapt2" link -I "$P/android.jar" --manifest AndroidManifest.xml --min-sdk-version 26 --target-sdk-version 35 --version-code "${VC:-1}" --version-name "${VN:-1.0}" --java "$W/gen" -o "$W/a.apk" "$W/res.zip"
mkdir "$W/cls" "$W/dex"; javac -nowarn -encoding UTF-8 -source 11 -target 11 -classpath "$P/android.jar" -d "$W/cls" src/com/mezlab/app/*.java "$W"/gen/com/mezlab/app/R.java
"$B/d8" --release --min-api 26 --lib "$P/android.jar" --output "$W/dex" $(find "$W/cls" -name '*.class')
(cd "$W/dex" && zip -q "$W/a.apk" classes.dex); "$B/zipalign" -f 4 "$W/a.apk" "$W/b.apk"
"$B/apksigner" sign --ks "$KEY" --ks-type PKCS12 --ks-pass env:MEZ_KEY_PASS --out "$OUT" "$W/b.apk"
