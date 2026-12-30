#!/bin/sh
# The project is served under /droidless/ in the existing GitHub Pages repository.
set -eu
cd "$(dirname "$0")/.."
sh tools/build-web.sh
mkdir -p target/site/play target/site/reference/assets target/site/reference/releases
cp -R site/. target/site/
# Preserve the original Pages paths from the canonical guides.
cp compatibility/catalog.json target/site/reference/
repo=https://github.com/OthmaneBlial/droidless/blob/main
for guide in docs/*.md; do
    sed -E "s|\\]\\(\\.\\./|]($repo/|g" "$guide" > "target/site/reference/${guide##*/}"
done
cp docs/assets/runtime-path.svg target/site/reference/assets/
cp docs/releases/*.md target/site/reference/releases/
python3 tools/build-catalog.py
cp docs/assets/cover.png target/site/assets/
sed -E "s|\\]\\(([.a-zA-Z_-]+/)|]($repo/\\1|g" CHANGELOG.md > target/site/CHANGELOG.md
cp target/web/index.html target/web/style.css target/web/app.js target/site/play/
cp target/web/*.mjs target/web/droidless.wasm target/web/counter.apk target/site/play/
cp site/assets/droid.svg site/assets/favicon.svg site/assets/fonts/* target/site/play/
chmod 644 target/site/play/droidless.wasm
