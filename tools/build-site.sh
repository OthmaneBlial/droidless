#!/bin/sh
# The project is served under /droidless/ in the existing GitHub Pages repository.
set -eu
cd "$(dirname "$0")/.."
sh tools/build-web.sh
mkdir -p target/site/play
cp -R site/. target/site/
cp docs/assets/cover.png target/site/assets/
cp CHANGELOG.md target/site/
cp target/web/index.html target/web/style.css target/web/app.js target/site/play/
cp target/web/*.mjs target/web/droidless.wasm target/web/counter.apk target/site/play/
cp site/assets/droid.svg site/assets/favicon.svg site/assets/fonts/* target/site/play/
chmod 644 target/site/play/droidless.wasm
