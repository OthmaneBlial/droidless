#!/usr/bin/env python3
"""Compare every click and full DEX traces with the unmodified Rust release."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess


def views(node):
    yield node["view"]
    for child in node["children"]:
        yield from views(child)


if not __debug__:
    raise SystemExit("Run without -O to enable assertions")
root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--binary", type=Path, default=root / "target/release/droidless")
parser.add_argument("--backend", choices=["rust", "blood"])
args = parser.parse_args()
reference = json.loads((root / "compatibility/simple-calculator.json").read_text())
apk = root / "artifacts/apks/SimpleCalculator.apk"
if hashlib.sha256(apk.read_bytes()).hexdigest() != reference["apk_sha256"]:
    raise SystemExit("Simple Calculator APK checksum mismatch")
command = [args.binary, "run", "--headless", "--ephemeral", "--trace-bytecode",
           "--size", reference["size"], apk]
if args.backend:
    command.extend(["--backend", args.backend])


def check(keys, expected):
    clicks = [arg for key in keys for arg in ("--click", key)]
    process = subprocess.run(command + clicks, capture_output=True, timeout=30)
    if process.returncode:
        raise SystemExit(process.stderr.decode())
    tree = json.loads(process.stdout)
    assert [tree["rect"][k] for k in ("width", "height")] == [192, 400]
    active = [v for v in views(tree) if v["enabled"] and not v["visible"]]
    buttons = {v["text"]: v["id"] for v in active if v["kind"] == "Button" and v["listener"]}
    assert buttons == reference["buttons"], (keys, buttons)
    display, = [v for v in active if v["id"] == reference["display_id"]]
    assert display["text"] == expected, (keys, display["text"], expected)
    return process.stderr


assert len(check("", reference["initial"]).splitlines()) == reference["launch_instructions"]
for case in reference["scenarios"]:
    assert len(case["keys"]) == len(case["displays"]) > 0
    for n, text in enumerate(case["displays"], 1):
        trace = check(case["keys"][:n], text)
    assert len(trace.splitlines()) == case["instructions"], case
    assert hashlib.sha256(trace).hexdigest() == case["trace_sha256"], case
    print("PASS", case["keys"], "→", repr(text), case["instructions"], "instructions")

if args.backend == "blood":
    # Counter's class initializer uses sput. An implicit Rust fallback would pass.
    p = subprocess.run([args.binary, "run", "--backend", "blood", "--ephemeral", "--headless",
                        root / "fixtures/generated/counter.apk"], capture_output=True, timeout=30)
    assert p.returncode and b"unsupported Blood DEX opcode 0x67" in p.stderr, p.stderr
