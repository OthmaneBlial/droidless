#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
exec python3 tools/catalog.py swpieview-1.3.2
