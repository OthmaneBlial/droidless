#!/bin/sh
# Local CI. All APKs used by this check are in the repository.
set -eu
cd "$(dirname "$0")/.."
export DROIDLESS_BACKGROUND=1
(
    cd runtime
    blood pkg fetch
    blood check --frozen
    blood lint --frozen
    blood test --frozen --release --timeout 90
)
sh tools/build.sh
python3 tools/check-contract.py --fixtures-only
python3 tools/check-storage.py
native_check=$(mktemp -t droidless-native-check)
trap 'rm -f "$native_check"' EXIT HUP INT TERM
for source in tools/native-*-check.m; do
    xcrun clang -fobjc-arc -Wall -Wextra -Werror -framework AppKit -framework QuartzCore "$source" -o "$native_check"
    "$native_check"
done
python3 tools/check-native.py --fixtures-only
sh tools/build-site.sh
node tools/check-engine.mjs
node site/check.mjs
