#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p target/web
(
    DROIDLESS_WASM_LD="${BLOOD_WASM_LD:-$(command -v wasm-ld || echo /opt/homebrew/opt/lld/bin/wasm-ld)}"
    [ -x "$DROIDLESS_WASM_LD" ] || { echo "Set BLOOD_WASM_LD to the absolute path of wasm-ld" >&2; exit 1; }
    export DROIDLESS_WASM_LD BLOOD_WASM_LD="$PWD/tools/wasm-link.sh"
    cd runtime
    blood pkg fetch
    blood build --frozen --release --target wasm32-unknown-unknown --emit cdylib -o ../target/droidless.wasm
)
cp target/droidless.wasm web/*.html web/*.css web/app.js web/*.mjs fixtures/generated/counter.apk \
   site/assets/droid.svg site/assets/favicon.svg site/assets/fonts/* target/web/
# Retire the exact outputs of the two-module prototype in older checkouts.
rm -f target/web/apk.wasm target/web/dex.wasm target/web/engine.js
wc -c target/web/droidless.wasm
