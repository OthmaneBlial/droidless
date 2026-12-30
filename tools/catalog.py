#!/usr/bin/env python3
"""Download the public APKs in the extended corpus, checking every digest."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root / "compatibility/catalog.json").read_text())["apps"]
corpus = {Path(app["file"]).stem: app for app in catalog if app.get("file")}


def obtain(app, *, fetch=False):
    filename = app["file"]
    if Path(filename).name != filename or not filename.endswith(".apk"):
        raise ValueError(f"Invalid catalog filename {filename!r}")
    path = root / "artifacts/apks" / filename
    if not path.exists():
        if not fetch:
            raise ValueError(f"Missing {filename}. Run python3 tools/catalog.py first")
        url = app["artifact_url"]
        # F-Droid moves earlier releases to its archive. Accept only the pinned bytes.
        urls = [url]
        if url.startswith("https://f-droid.org/repo/"):
            urls.append(url.replace("/repo/", "/archive/"))
        for source in urls:
            result = subprocess.run(["curl", "--proto", "=https", "--proto-redir", "=https",
                                     "--max-time", "90", "--max-filesize", "268435456", "--retry", "2",
                                     "-fsSL", source], stdout=subprocess.PIPE)
            if result.returncode == 0:
                break
        else:
            raise ValueError(f"Could not download {filename} from {url}")
        data = result.stdout
        if hashlib.sha256(data).hexdigest() != app["sha256"]:
            raise ValueError(f"Rejected {filename}. The downloaded bytes differ from the catalog")
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as f:
            f.write(data)
    if not path.is_file() or path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != app["sha256"]:
        raise ValueError(f"Unverified {path}. Existing file left intact")
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="verify local copies only")
    parser.add_argument("names", nargs="*", help="one or more file stems, e.g. HoloCounter")
    args = parser.parse_args()
    for name in args.names or corpus:
        if name not in corpus:
            parser.error(f"unknown APK {name!r}")
        try:
            print("Verified", obtain(corpus[name], fetch=not args.offline))
        except ValueError as exc:
            raise SystemExit(str(exc))
