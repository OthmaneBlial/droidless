#!/bin/sh
# Blood 0.0.27 shares common.ld_flags with Apple's linker. Add the import
# option only for wasm-ld. check-engine.mjs asserts the exact import list.
set -eu
exec "$DROIDLESS_WASM_LD" --import-undefined "$@"
