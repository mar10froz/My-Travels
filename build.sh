#!/usr/bin/env bash
# Builds a signed APK without the Android SDK or Gradle.
# Needs: javac, and the Ubuntu packages aapt, dalvik-exchange, zipalign, apksigner.
# Usage: ANDROID_JAR=<android-all jar> KEYSTORE=<file> KEYSTORE_PASS=<password> ./build.sh [output.apk]
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_JAR:?}" "${KEYSTORE:?}" "${KEYSTORE_PASS:?}"
OUT=${1:-build/my-travels.apk}
VERSION_CODE=$(grep -oP 'versionCode = \K\d+' app/build.gradle.kts)
VERSION_NAME=$(grep -oP 'versionName = "\K[^"]+' app/build.gradle.kts)
rm -rf build/apk; mkdir -p build/apk/classes build/apk/dex "$(dirname "$OUT")"
javac -nowarn --release 8 -cp "$ANDROID_JAR" -d build/apk/classes $(find app/src/main/java -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=build/apk/dex/classes.dex build/apk/classes
aapt package -f -M app/src/main/AndroidManifest.xml -S app/src/main/res -A app/src/main/assets -I "$ANDROID_JAR" \
  --min-sdk-version 26 --target-sdk-version 34 --version-code "$VERSION_CODE" --version-name "$VERSION_NAME" \
  -0 webm -0 mp4 -F build/apk/raw.apk
(cd build/apk/dex && aapt add ../raw.apk classes.dex >/dev/null)
zipalign -f 4 build/apk/raw.apk build/apk/aligned.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --out "$OUT" build/apk/aligned.apk
apksigner verify --min-sdk-version 26 "$OUT"
ls -la "$OUT"
