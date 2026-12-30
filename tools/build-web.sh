#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p target/web
cargo build --release --locked -p droidless-formats --example web-apk --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/examples/web_apk.wasm target/web/apk.wasm
(
    cd blood
    blood build --release --target wasm32-unknown-unknown --emit cdylib -o ../target/web/dex.wasm
)
cp web/*.html web/*.css web/*.js site/assets/droid.svg site/assets/favicon.svg site/assets/fonts/* target/web/
wc -c target/web/*.wasm
