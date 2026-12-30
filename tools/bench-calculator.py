#!/usr/bin/env python3
"""Replay AppKit controls and a persistent note in fresh, alternating release processes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
from statistics import median, quantiles
import subprocess
import tempfile
import time

from catalog import catalog, root

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--binary", type=Path, default=root / "target/blood/droidless")
parser.add_argument("--reference", type=Path, help="background-enabled historical CLI (see benchmarks/rust-reference.md)")
parser.add_argument("--rounds", type=int, default=11)
parser.add_argument("--out", type=Path, default=root / "artifacts/native.json")
args = parser.parse_args()
if args.rounds < 3:
    parser.error("use at least three measured rounds")
binaries = {"blood": args.binary.resolve()}
if args.reference:
    binaries["rust"] = args.reference.resolve()
for binary in binaries.values():
    if b"DROIDLESS_BACKGROUND" not in binary.read_bytes():
        raise SystemExit(f"Use a background-enabled binary for {binary.name}")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def command(*args):
    return subprocess.check_output(args, cwd=root, text=True).strip()


apks = {}
for name, package in [("calculator", "uk.ac.nott.cs.itxpm"), ("kascalc", "com.kasroudra.kascalc"),
                      ("notepad", "ir.cafebazaar.notepad")]:
    app = next(a for a in catalog if a["package"] == package)
    apk = root / "artifacts/apks" / {"calculator": "SimpleCalculator.apk", "kascalc": "KasCalc.apk",
                                    "notepad": "notepad-v1.0.0.apk"}[name]
    if digest(apk) != app["sha256"]:
        raise SystemExit(f"Wrong bytes for {apk.name}")
    apks[name] = apk
ref = json.loads((root / "compatibility/simple-calculator.json").read_text())
cases = {
    "calculator": [(ref["size"], ref["initial"], c["keys"], c["displays"]) for c in ref["scenarios"]],
    "kascalc": [("390x844", "0", "9√", ["9", "3.0"])],
    "notepad": [("390x844", "Notes", "＋", ["editor"])],
}
bench = root / "target/benchmark"
bench.mkdir(parents=True, exist_ok=True)
driver = bench / "AppKit.dylib"
command("xcrun", "clang", "-O2", "-Wall", "-Wextra", "-Werror", "-fobjc-arc", "-dynamiclib",
        "-framework", "AppKit", "-framework", "QuartzCore", "tools/native-calculator.m", "-o", driver)


def timed(argv):
    before = time.perf_counter_ns()
    run = subprocess.run(["/usr/bin/time", "-l", *argv], capture_output=True, timeout=90, text=True,
                         env=dict(os.environ, DROIDLESS_BACKGROUND="1"))
    wall = time.perf_counter_ns() - before
    rss = re.search(r"(\d+)\s+maximum resident set size", run.stderr)
    if run.returncode or not rss:
        raise SystemExit(f"Process failed ({run.returncode})\n{run.stderr[-2000:]}")
    return json.loads(run.stdout), run.stderr, wall, int(rss[1])


def labels(node):
    if node and node["view"]["visible"] == 0:
        yield node["view"]["text"]
        for child in node["children"]:
            yield from labels(child)


def note(binary):
    rows = []
    with tempfile.TemporaryDirectory(prefix="droidless-note-") as data:
        for actions in [["--click", "＋", "--input", "Café", "--input-at", "1", "Body", "--back"], []]:
            tree, stats, wall, peak = timed([binary, "run", "--headless", "--size", "390x844", "--stats",
                                             "--data-dir", data, apks["notepad"], *actions])
            texts = list(labels(tree))
            if any(texts.count(s) != 1 for s in ("Café", "Body")):
                raise SystemExit(f"Unexpected note after {actions}: {texts[:16]}")
            parse = re.search(r"APK parse: ([\d.]+) ms", stats)
            rows.append({"wall_ms": wall / 1e6, "parse_ms": float(parse[1]), "peak_mib": peak / 2**20})
    return {"save_ms": rows[0]["wall_ms"], "reopen_ms": rows[1]["wall_ms"],
            "parse_ms": rows[0]["parse_ms"], "peak_mib": max(r["peak_mib"] for r in rows)}


def appkit(binary, name, scenario):
    size, initial, keys, expected = scenario
    row, _, _, peak = timed(["/usr/bin/env", f"DYLD_INSERT_LIBRARIES={driver}", f"DROIDLESS_KEYS={keys}",
                             f"DROIDLESS_INITIAL={initial}", binary, "run", "--size", size, "--ephemeral", apks[name]])
    if row["displays"] != expected:
        raise SystemExit(f"{name} {keys} mismatch: {row}")
    return {"first_ms": row["first_ns"] / 1e6, "actions_ms": row["actions_ns"] / 1e6, "peak_mib": peak / 2**20}


def summary(rows):
    result = {}
    for key in rows[0]:
        values = [r[key] for r in rows]
        q1, mid, q3 = quantiles(values, n=4, method="inclusive")
        result[key] = {k: round(n, 3) for k, n in {"median": mid, "q1": q1, "q3": q3, "max": max(values)}.items()}
    return result


report = {
    "host": command("sysctl", "-n", "machdep.cpu.brand_string"), "macos": command("sw_vers", "-productVersion"),
    "compiler": command("blood", "--version"), "revision": command("git", "rev-parse", "HEAD"),
    "apks": {k: digest(v) for k, v in apks.items()},
    "binaries": {k: {"sha256": digest(v), "bytes": v.stat().st_size} for k, v in binaries.items()},
    "warmup": 1, "rounds": args.rounds, "samples": {}, "summary": {},
}
for n in range(args.rounds + 1):
    for name in [*cases, "note_disk"]:
        batch = {label: [] for label in binaries}
        for i, scenario in enumerate(cases.get(name, [None])):
            for label in (binaries if (i + n) % 2 else reversed(binaries)):
                binary = binaries[label]
                batch[label].append(note(binary) if scenario is None else appkit(binary, name, scenario))
        for label, rows in batch.items():
            sample = rows[0] if len(rows) == 1 else {
                "first_ms": median(r["first_ms"] for r in rows),
                "actions_ms": sum(r["actions_ms"] for r in rows),
                "peak_mib": max(r["peak_mib"] for r in rows),
            }
            report["samples"].setdefault(name, {}).setdefault(label, []).append(sample)
    print(f"PASS round {n}/{args.rounds}", flush=True)

for name, engines in report["samples"].items():
    for label, samples in engines.items():
        stats = summary(samples[1:])
        report["summary"].setdefault(name, {})[label] = stats
        print(name, label, {key: value["median"] for key, value in stats.items()})
for k, path in binaries.items():
    if digest(path) != report["binaries"][k]["sha256"]:
        raise SystemExit("Executable changed during measurement")
args.out.parent.mkdir(parents=True, exist_ok=True)
args.out.write_text(json.dumps(report, indent=2) + "\n")
