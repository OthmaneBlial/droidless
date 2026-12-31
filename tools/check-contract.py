#!/usr/bin/env python3
"""Short, externally observable checkpoints shared by the two releases."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

from catalog import catalog, corpus, obtain

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--binary", type=Path, default=root / "target/blood/droidless")
parser.add_argument("--reference", action="store_true", help="use the pinned release's document harness")
parser.add_argument("--fixtures-only", action="store_true", help="run only the bundled fixtures")
parser.add_argument("--corpus", action="store_true", help="check the extended public APK catalog")
parser.add_argument("names", nargs="*")
args = parser.parse_args()
hashes = {r["package"]: r["sha256"] for r in catalog if r.get("sha256")}
packages = {"SimpleCalculator": "uk.ac.nott.cs.itxpm", "KasCalc": "com.kasroudra.kascalc",
            "notepad-v1.0.0": "ir.cafebazaar.notepad", "swpieview-1.3.2": "org.voidptr.swpieview"}
assets = root / "examples/images/assets"
multidex = next(app["multidex"] for app in catalog if "multidex" in app)
# Each step starts a fresh process. Only steps of the same case share a private data root.
cases = {
    "SimpleCalculator": [(["--click", "9", "--click", "/", "--click", "3", "--click", "="], ["3"])],
    "KasCalc": [(["--click", "9", "--click", "√"], ["3.0"]),
                (["--key", "7", "--key", "-", "--key", "5", "--key", "="], ["2.0"])],
    "notepad-v1.0.0": [
        ([], ["Notes", "You have no notes!", "＋"]),
        (["--click", "＋", "--input", "Café", "--input-at", "1", "Body", "--back"], ["Café", "Body"]),
        ([], ["Notes", "Café", "Body"]),
    ],
    "swpieview-1.3.2": [([], 3), (["--click-first-image"], 1), (["--click-first-image", "--back"], 3)],
    "counter": [(["--click", "Increment", "--click", "Increment", "--click", "Decrement"], ["1"]),
                (["--input", "Café", "--click", "Copy input"], ["Café", "Café"])],
    Path(multidex["file"]).stem: multidex["actions"],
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


def views(node, bottom=None):
    if node and not node["view"]["visible"]:
        rect = node["rect"]
        if bottom is None or (rect["y"] < 0 and abs(rect["height"] + rect["y"] - bottom) <= 1):
            yield node["view"]
        for child in node["children"]:
            yield from views(child, bottom)


def replay(name, data):
    apk = root / "fixtures/generated" / f"{name}.apk"
    if apk.name == multidex["file"]:
        cmd = [args.binary, "run", "--headless", "--ephemeral", "--trace-bytecode", apk]
        result = replay_steps(name, cmd, cases[name])
        if hashlib.sha256(result.stderr.encode()).hexdigest() != multidex["trace_sha256"]:
            raise ValueError("multi-DEX instruction trace changed")
        return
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


def replay_public(name, data):
    app = corpus[name]
    path = obtain(app)
    cmd = [args.binary, "run", "--headless", "--ephemeral", "--size", "390x620", path]
    if "blocker" in app:
        for label in app.get("trigger", []):
            cmd.extend(["--click", label])
        p = subprocess.run(cmd, capture_output=True, timeout=30, text=True)
        if p.returncode != 1 or app["blocker"] not in p.stderr or app.get("location", "") not in p.stderr:
            raise ValueError(f"Recheck the first blocker for {name}: exit {p.returncode} {p.stderr[:320]}")
        print("BLOCKED", name, app["blocker"], flush=True)
        return
    cmd.append("--trace-bytecode")
    final = replay_steps(name, cmd.copy(), app["actions"], data if app.get("reopen") else None)
    for callback in app["callbacks"]:
        if callback + " 0000:" not in final.stderr:
            raise ValueError(f"no DEX entry for {callback}")
    if app.get("long_run"):
        run = app["long_run"]
        timed = replay_steps(name, cmd.copy(), run["actions"])
        for callback in run["callbacks"]:
            if callback + " 0000:" not in timed.stderr:
                raise ValueError(f"no timed DEX entry for {callback}")
    if app.get("reopen"):
        pos = cmd.index("--ephemeral")
        cmd[pos:pos + 1] = ["--data-dir", data]
        replay_steps(name, cmd, app["reopen"])


def replay_steps(name, cmd, actions, persist_after=None):
    focus = 0
    last_images = []
    checkpoints = {"expect", "background", "icons", "images"}
    for step, action in enumerate(actions, 1):
        if "choose" in action:
            cmd.extend(["--choose-at", *map(str, action["choose"])])
        elif "focus" in action:
            focus = action["focus"]
            cmd.extend(["--focus-at", str(focus)])
        elif "type" in action:
            cmd.extend(["--input-at", str(focus), action["type"]])
        elif "hold" in action:
            x, y, duration = map(str, action["hold"])
            cmd.extend(["--touch", "down", x, y, "--advance-ms", duration, "--touch", "up", x, y])
        elif "tap" in action:
            cmd.extend(["--tap", *map(str, action["tap"])])
        elif "scroll" in action:
            cmd.extend(["--scroll", *map(str, action["scroll"])])
        elif "swipe" in action:
            x, y, end_x, end_y = action["swipe"]
            for i, phase in enumerate(["down", "move", "move", "up"]):
                if i:
                    cmd.extend(["--advance-ms", "25"])
                cmd.extend(["--touch", phase, str(x + (end_x - x) * i // 3), str(y + (end_y - y) * i // 3)])
        elif "back" in action:
            cmd.append("--back")
        elif "click" in action:
            cmd.extend(["--click", action["click"]])
            if action.get("closes"):
                if step != len(actions) or persist_after:
                    raise ValueError("A close must end an ephemeral replay")
                p = subprocess.run(cmd, capture_output=True, timeout=30, text=True)
                if p.returncode or json.loads(p.stdout) is not None:
                    raise ValueError(f"{name} did not close cleanly at step {step}")
                return p
        elif "menu" in action:
            cmd.extend(["--menu-item", action["menu"]])
        elif checkpoints.intersection(action):
            # Commit exactly one complete run. Prefix checks start from the same empty state.
            if persist_after and step == len(actions):
                pos = cmd.index("--ephemeral")
                cmd[pos:pos + 1] = ["--data-dir", persist_after]
            if "--data-dir" in cmd and not persist_after:
                # Replay each prefix on the original saved state, including after a destructive edit.
                with tempfile.TemporaryDirectory(prefix="droidless-reopen-") as scratch:
                    probe = cmd.copy()
                    index = probe.index("--data-dir") + 1
                    probe[index] = shutil.copytree(cmd[index], Path(scratch) / "data")
                    p = subprocess.run(probe, capture_output=True, timeout=30, text=True)
            else:
                p = subprocess.run(cmd, capture_output=True, timeout=30, text=True)
            if p.returncode:
                raise ValueError(f"step {step} exited {p.returncode}: {p.stderr[-600:]}")
            tree = json.loads(p.stdout)
            if "images" in action:
                images = [v["image"] for v in views(tree) if v["image"] and v["kind"] in ("View", "ImageView")]
                if len(images) != action["images"] or action.get("changed") and (not last_images or images == last_images):
                    raise ValueError(f"step {step} expected {action}, saw image handles {images}")
                last_images = images
            elif "icons" in action:
                icons = sum(bool(v["image"]) and v["kind"] in ("Button", "ImageButton") for v in views(tree))
                if icons != action["icons"]:
                    raise ValueError(f"step {step} expected {action}, saw {icons}")
            elif "background" in action:
                color = f'{tree["view"]["background"]:08x}'
                if color != action["background"]:
                    raise ValueError(f"step {step} expected {action}, saw {color}")
            else:
                bottom = tree["rect"]["height"] if action.get("scrolled_to_end") else None
                labels = [v["text"] for v in views(tree, bottom) if v["kind"] in ("TextView", "EditText", "AutoCompleteTextView", "Button", "CheckedTextView", "CheckBox", "Switch", "RadioButton")
                          and ("strike" not in action or bool(v["paint_flags"] & 16) == action["strike"])
                          and ("checked" not in action or (v["check_role"] and v["checked"] == action["checked"]))
                          and ("error" not in action or v["error_text"] == action["error"])
                          and ("font" not in action or v["text_size"] == action["font"])]
                if isinstance(action["expect"], list):
                    matches = sum(v["kind"] == "TextView" and v["text"] in action["expect"] for v in views(tree))
                else:
                    matches = sum(action["expect"] in text for text in labels) if action.get("contains") else labels.count(action["expect"])
                if matches != action.get("count", 1):
                    raise ValueError(f"step {step} expected {action}, saw {labels[:16]}")
            evidence = {"image handles": images} if "images" in action else action
            print("PASS", name, step, evidence, flush=True)
        else:
            raise ValueError(f"unknown action {action}")
        if action.get("wait_ms"):
            cmd.extend(["--advance-ms", str(action["wait_ms"])])
    if not checkpoints.intersection(action):
        raise ValueError(f"{name} needs a final checkpoint")
    return p


if args.corpus and args.reference:
    parser.error("the extended corpus targets Blood")
if args.fixtures_only and args.corpus:
    parser.error("choose bundled fixtures or the extended corpus")
targets = corpus if args.corpus else {k: v for k, v in cases.items() if not args.fixtures_only or k not in packages}
failures = 0
for name in args.names or targets:
    if name not in targets:
        parser.error(f"unknown APK {name!r}")
    with tempfile.TemporaryDirectory(prefix="droidless-contract-") as data:
        try:
            if args.corpus:
                replay_public(name, data)
            else:
                replay(name, data)
        except (ValueError, OSError, subprocess.TimeoutExpired) as error:
            print("FAIL", name, error, flush=True)
            failures += 1
if failures:
    raise SystemExit(f"{failures} APK(s) diverged")
