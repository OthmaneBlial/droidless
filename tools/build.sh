#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ "$(uname -s)/$(uname -m)" != Darwin/arm64 ]; then
    echo "The native host currently requires macOS on Apple Silicon." >&2
    exit 1
fi
mkdir -p target/blood
cd runtime
blood pkg fetch
blood build --frozen --release droidless.main -o ../target/blood/droidless
