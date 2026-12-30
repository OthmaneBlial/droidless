#!/usr/bin/env python3
"""Short, externally observable checkpoints shared by the two releases."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--binary", type=Path, default=root / "target/release/droidless")
parser.add_argument("--reference", action="store_true", help="use the pinned release's document harness")
parser.add_argument("names", nargs="*")
args = parser.parse_args()
catalog = json.loads((root / "compatibility/catalog.json").read_text())["apps"]
hashes = {r["package"]: r["sha256"] for r in catalog if r.get("sha256")}
packages = {"SimpleCalculator": "uk.ac.nott.cs.itxpm", "KasCalc": "com.kasroudra.kascalc",
            "notepad-v1.0.0": "ir.cafebazaar.notepad", "swpieview-1.3.2": "org.voidptr.swpieview"}
assets = root / "examples/images/assets"
# Each step starts a fresh process. Only steps of the same case share a private data root.
cases = {
    "SimpleCalculator": [(["--click", "9", "--click", "/", "--click", "3", "--click", "="], ["3"])],
    "KasCalc": [(["--click", "9", "--click", "√"], ["3.0"])],
    "notepad-v1.0.0": [
        ([], ["Notes", "You have no notes!", "＋"]),
        (["--click", "＋", "--input", "Café", "--input-at", "1", "Body", "--back"], ["Café", "Body"]),
        ([], ["Notes", "Café", "Body"]),
    ],
    "swpieview-1.3.2": [([], 3), (["--click-first-image"], 1), (["--click-first-image", "--back"], 3)],
    "counter": [(["--click", "Increment", "--click", "Increment", "--click", "Decrement"], ["1"]),
                (["--input", "Café", "--click", "Copy input"], ["Café", "Café"])],
    "intents": [(["--click", "Open detail"], ["Original extras"]),
                (["--click", "Open detail", "--back"], ["Home resume 2"])],
    "preferences": [(["--click", "Edit note", "--input", "Café", "--click", "Save note"], ["Café"]),
                    ([], ["Conformance passed", "Café"])],
    "results": [(["--click", "Open child", "--click", "Return result"], ["Result 7:-1:at finish:image/png"]),
                (["--click", "Open child", "--back"], ["Result 7:0:none"])],
    "scheduling": [(["--click", "Start timer", "--advance-ms", "1500", "--advance-ms", "1500",
                     "--advance-ms", "1500"], ["Timer done: 3"])],
    "parcels": [(["--click", "Open parcel detail", "--back"], ["Parcel result 70"])],
    "touch": [([], ["Touch button"])],
    "grids": [(["--click", "Photo 3"], ["Selected photo 3 · id 3000000002"]),
              (["--click", "Refresh photos"], ["4 photos · refreshed from adapter"])],
    "documents": [([], 3)],
    "images": [([], ["PNG 96x64 | JPEG 96x64 | WebP 96x64 | XML pull OK"])],
    "collections": [([], ["Collections passed"])],
    "reflection": [([], ["Reflection passed"])],
}


def views(node):
    if node and not node["view"]["visible"]:
        yield node["view"]
        for child in node["children"]:
            yield from views(child)


def replay(name, data):
    apk = root / "fixtures/generated" / f"{name}.apk"
    if not apk.exists():
        apk = root / "artifacts/apks" / apk.name
        if hashlib.sha256(apk.read_bytes()).hexdigest() != hashes[packages[name]]:
            raise ValueError(f"{name} checksum differs from catalog")
    for step, (actions, expected) in enumerate(cases[name], 1):
        command = [args.binary, "run", "--headless", "--size", "390x844", "--data-dir", data, apk]
        if isinstance(expected, int):
            if args.reference:
                command = [args.binary.parent / "examples/document-replay", apk, assets]
            else:
                if name == "documents":
                    command += ["--click", "Pick image folder"]
                command += ["--documents", assets]
        p = subprocess.run([*command, *actions], text=True, capture_output=True, timeout=120)
        if p.returncode:
            raise ValueError(f"step {step} exited {p.returncode}: {p.stderr.strip()[:600]}")
        nodes = list(views(json.loads(p.stdout)))
        if isinstance(expected, int):
            actual = sum(v["kind"] == "ImageView" for v in nodes)
            decoded = f"Decoded image views: {expected}" in p.stderr.splitlines() if args.reference else (
                sum(bool(v.get("image")) for v in nodes if v["kind"] == "ImageView") == expected)
            if actual != expected or not decoded:
                raise ValueError(f"step {step}: {actual} image views, expected {expected} decoded")
        else:
            labels = [v["text"] for v in nodes]
            for label in expected:
                if label not in labels:
                    raise ValueError(f"step {step}: missing {label!r} in {labels[:12]}")
                labels.remove(label)
        print("PASS", name, step, expected, flush=True)


failures = 0
for name in args.names or cases:
    with tempfile.TemporaryDirectory(prefix="droidless-contract-") as data:
        try:
            replay(name, data)
        except (ValueError, OSError, subprocess.TimeoutExpired) as error:
            print("FAIL", name, error, flush=True)
            failures += 1
if failures:
    raise SystemExit(f"{failures} APK(s) diverged")
