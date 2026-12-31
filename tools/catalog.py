#!/usr/bin/env python3
"""Download pinned public APKs. Leave existing files untouched."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
catalog = json.loads((root / "compatibility/catalog.json").read_text())["apps"]
public = {Path(app["file"]).stem: app for app in catalog if app.get("file")}
# The four reference APKs have dedicated, multi-process replay drivers.
corpus = {name: app for name, app in public.items() if not app.get("fetch")}


def obtain(app, *, fetch=False):
    filename = app["file"]
    if Path(filename).name != filename or not filename.endswith(".apk"):
        raise ValueError(f"Invalid catalog filename {filename!r}")
    path = root / "artifacts/apks" / filename
    if not path.exists() and not path.is_symlink():
        if not fetch:
            raise ValueError(f"Missing {filename}. Run python3 tools/catalog.py first")
        url = app["artifact_url"]
        urls = [url]
        if app.get("archive_url"):
            # Prefer the pinned archive when the original release has disappeared.
            urls.insert(0, app["archive_url"])
        # F-Droid moves earlier releases to its archive.
        if url.startswith("https://f-droid.org/repo/"):
            urls.append(url.replace("/repo/", "/archive/"))
        for source in urls:
            # Software Heritage serves raw archived content for API clients.
            headers = ["-H", "Accept: application/json"] if source == app.get("archive_url") else []
            result = subprocess.run(["curl", "--proto", "=https", "--proto-redir", "=https",
                                     "--max-time", "90", "--max-filesize", "268435456", "--retry", "2",
                                     "-fsSL", *headers, source], stdout=subprocess.PIPE)
            if result.returncode == 0 and hashlib.sha256(result.stdout).hexdigest() == app["sha256"]:
                break
        else:
            raise ValueError(f"Could not download {filename} with the pinned SHA-256 from {url}")
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as f:
            f.write(result.stdout)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 256 * 1024 * 1024:
        raise ValueError(f"Unexpected {path}. Existing file left intact")
    if hashlib.sha256(path.read_bytes()).hexdigest() != app["sha256"]:
        raise ValueError(f"Unverified {path}. Existing file left intact")
    return path


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="verify local copies only")
    parser.add_argument("names", nargs="*", help="one or more file stems, e.g. HoloCounter")
    args = parser.parse_args()
    for name in args.names or public:
        if name not in public:
            parser.error(f"unknown APK {name!r}")
        try:
            print("Verified", obtain(public[name], fetch=not args.offline), public[name]["sha256"])
        except ValueError as exc:
            raise SystemExit(str(exc))
