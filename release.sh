#!/usr/bin/env bash
# Builds the app and puts it on the download page in docs/. Needs the same variables as build.sh.
# Before running: raise versionCode and versionName in app/build.gradle.kts, and edit "What's new" in docs/index.html.
set -euo pipefail
cd "$(dirname "$0")"
V=$(grep -oP 'versionName = "\K[^"]+' app/build.gradle.kts)
grep -q "What's new in $V<" docs/index.html || { echo "Update \"What's new\" in docs/index.html for $V first."; exit 1; }
./build.sh docs/my-travels.apk
sed -i -E "s/(my-travels\.apk\?v=)[0-9.]+/\1$V/; s/(download=\"my-travels-)[0-9.]+(\.apk\")/\1$V\2/; s/(id=\"version\">)[0-9.]+/\1$V/" docs/index.html
