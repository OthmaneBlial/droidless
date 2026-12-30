#!/usr/bin/env python3
"""Measure release AppKit launch, button dispatch + redraw and process peak RSS."""
import hashlib
import json
import os
from pathlib import Path
import re
from statistics import median
import subprocess

root = Path(__file__).resolve().parents[1]
os.chdir(root)
cases = json.loads(Path("compatibility/simple-calculator.json").read_text())
apk = Path("artifacts/apks/SimpleCalculator.apk")
if hashlib.sha256(apk.read_bytes()).hexdigest() != cases["apk_sha256"]:
    raise SystemExit("Simple Calculator APK checksum mismatch")

# Keep the instrumented binary out of target/release. Include the object hash
# in the link argument so Cargo notices changes to the AppKit test driver.
target = root / "target/calculator-bench"
target.mkdir(parents=True, exist_ok=True)
driver = Path("tools/native-calculator.m")
obj = target / (hashlib.sha256(driver.read_bytes()).hexdigest() + ".o")
subprocess.run(["xcrun", "clang", "-O2", "-Wall", "-Wextra", "-Werror", "-fobjc-arc",
                "-c", driver, "-o", obj], check=True)
subprocess.run(["cargo", "rustc", "--release", "--locked", "--features", "blood",
                "-p", "droidless", "--bin", "droidless", "--target-dir", target,
                "--", "-C", f"link-arg={obj}"], check=True)
binary = target / "release/droidless"


def sample(backend, case):
    p = subprocess.run(["/usr/bin/time", "-l", binary, "run", "--backend", backend,
                        "--ephemeral", "--size", cases["size"], apk],
                       env=dict(os.environ, DROIDLESS_BACKGROUND="1", DROIDLESS_KEYS=case["keys"]),
                       capture_output=True, text=True, timeout=30)
    if p.returncode:
        raise SystemExit(p.stderr)
    data = json.loads(p.stdout)
    if data["displays"] != case["displays"]:
        raise SystemExit(f"{backend} {case['keys']} mismatch: {data}")
    data["peak_bytes"] = int(re.search(r"(\d+)\s+maximum resident set size", p.stderr)[1])
    return data


samples = {"rust": [], "blood": []}
for n in range(12):
    batch = {"rust": [], "blood": []}
    for i, case in enumerate(cases["scenarios"]):
        for backend in (samples if (i + n) % 2 else reversed(samples)):
            batch[backend].append(sample(backend, case))
    if n:  # discard a full paired warm-up
        for backend in samples:
            samples[backend].append(batch[backend])
    print(f"PASS paired AppKit round {n}/11", flush=True)

Path("artifacts/calculator-native.json").write_text(json.dumps(samples, indent=2) + "\n")
print("CLI SHA-256", hashlib.sha256(binary.read_bytes()).hexdigest())
for backend, batches in samples.items():
    all_runs = [row for batch in batches for row in batch]
    first = median(row["first_ns"] for row in all_runs) / 1e6
    actions = median(sum(row["actions_ns"] for row in batch) for batch in batches) / 1e6
    peak = max(row["peak_bytes"] for row in all_runs) / 2**20
    print(f"{backend}: first {first:.3f} ms, scenarios {actions:.3f} ms, peak {peak:.2f} MiB")
