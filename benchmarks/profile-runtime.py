#!/usr/bin/env python3
"""Alternate release CLIs on a grid refresh loop and an in-memory Notepad edit."""
import hashlib
import json
from pathlib import Path
import re
from statistics import median, quantiles
import subprocess
import sys

root = Path(__file__).resolve().parents[1]
if len(sys.argv) != 3:
    raise SystemExit("usage: python3 benchmarks/profile-runtime.py BEFORE AFTER")
builds = [Path(arg).resolve() for arg in sys.argv[1:]]
note = root / "artifacts/apks/notepad-v1.0.0.apk"
catalog = json.loads((root / "compatibility/catalog.json").read_text())["apps"]
if hashlib.sha256(note.read_bytes()).hexdigest() != next(a["sha256"] for a in catalog if a["package"] == "ir.cafebazaar.notepad"):
    raise SystemExit("Notepad checksum mismatch")


def texts(node):
    if node and not node["view"]["visible"]:
        yield node["view"]["text"]
        for child in node["children"]:
            yield from texts(child)


def run(exe, apk, actions, expected):
    cmd = ["/usr/bin/time", "-l", exe, "run", "--headless", "--ephemeral", "--stats", "--size", "390x844", apk, *actions]
    proc = subprocess.run(cmd, text=True, capture_output=True, timeout=60)
    if proc.returncode:
        raise SystemExit(proc.stderr[-2000:])
    labels = list(texts(json.loads(proc.stdout)))
    if not all(item in labels for item in expected):
        raise SystemExit(f"Wrong guest output: {labels[:16]}")
    values = {k: int(v) for k, v in re.findall(r"(instructions|view slots|launch ns|input ns): (\d+)", proc.stderr)}
    values["parse ms"] = float(re.search(r"APK parse: ([\d.]+) ms", proc.stderr)[1])
    values["peak MiB"] = int(re.search(r"(\d+)\s+maximum resident", proc.stderr)[1]) / 2**20
    for stage in ("input", "launch"):
        values[stage + " ms"] = values.pop(stage + " ns") / 1e6
    return values


work = [
    (root / "fixtures/generated/grids.apk", ["--click", "Refresh photos"] * 1000, ["4 photos · refreshed from adapter"]),
    (note, ["--click", "＋", "--input", "Café", "--input-at", "1", "Body", "--back"], ["Notes", "Café", "Body"]),
]
for apk, actions, expected in work:
    samples = [[], []]
    for i in range(12):
        for j in [i % 2, 1 - i % 2]:
            result = run(builds[j], apk, actions, expected)
            if i:
                samples[j].append(result)
    if len({s["instructions"] for rows in samples for s in rows}) != 1:
        raise SystemExit("Instruction count changed between runs")
    print(apk.name, "median [Q1–Q3]")
    for j, rows in enumerate(samples):
        print("  before" if j == 0 else "  after")
        for key in rows[0]:
            values = [row[key] for row in rows]
            low, _, high = quantiles(values, n=4, method="inclusive")
            print(f"    {key} {median(values):.3f} [{low:.3f}–{high:.3f}]")
