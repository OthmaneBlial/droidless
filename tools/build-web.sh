#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p target/web
(
    cd runtime
    blood build --release --target wasm32-unknown-unknown --emit cdylib -o ../target/droidless.wasm
)
cp target/droidless.wasm web/*.html web/*.css web/app.js web/*.mjs fixtures/generated/counter.apk \
   site/assets/droid.svg site/assets/favicon.svg site/assets/fonts/* target/web/
# Retire the exact outputs of the two-module prototype in older checkouts.
rm -f target/web/apk.wasm target/web/dex.wasm target/web/engine.js
wc -c target/web/droidless.wasm
