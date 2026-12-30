#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p artifacts/apks
tmp=$(mktemp artifacts/apks/SimpleCalculator.XXXXXX)
trap 'rm -f "$tmp"' EXIT
sha=7c1adc93607c8511a3abd379f74765747d2ae72fb70c4ff5c471f13e94b98921
# Software Heritage archived bin/verysimplecalc.apk at the same upstream revision.
if ! curl -fsL 'https://raw.githubusercontent.com/swiftugandan/Simple-Android-Calculator/3ba860b281eba34f144e4e75115f0c0a06bced31/bin/verysimplecalc.apk' -o "$tmp"; then
    echo "Upstream unavailable. Fetching the pinned APK from Software Heritage." >&2
    curl -fsSL -H 'Accept: application/json' "https://archive.softwareheritage.org/api/1/content/sha256:$sha/raw/" -o "$tmp"
fi
python3 - "$tmp" "$sha" <<'PY'
from pathlib import Path
import hashlib
import sys
p = Path(sys.argv[1])
actual = hashlib.sha256(p.read_bytes()).hexdigest()
if actual != sys.argv[2]:
    raise SystemExit('Simple Calculator upstream artifact checksum changed; refusing to use it')
p.replace('artifacts/apks/SimpleCalculator.apk')
print('Verified unmodified Simple Calculator 1.0:', actual)
PY
