#!/usr/bin/env python3
"""Replay AppKit events in the guest window. No desktop automation permission required."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

from catalog import catalog, corpus, obtain

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--binary", type=Path, default=root / "target/blood/droidless")
mode = parser.add_mutually_exclusive_group()
mode.add_argument("--fixtures-only", action="store_true")
mode.add_argument("--long-timers", action="store_true", help="wait for actual deadlines (about 30 minutes)")
mode.add_argument("--corpus", action="store_true", help="run the extended catalog actions")
args = parser.parse_args()
if b'"CGSSessionScreenIsLocked"=Yes' in subprocess.check_output(["ioreg", "-n", "Root", "-d1"]):
    os.environ["DROIDLESS_CONTROL_ACTIONS"] = "1"
print("AppKit driver", "control actions" if os.getenv("DROIDLESS_CONTROL_ACTIONS") else "window events", flush=True)


def apk(filename, package):
    path = root / "artifacts/apks" / filename
    digest = next(a["sha256"] for a in catalog if a["package"] == package)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise SystemExit(f"{filename} checksum mismatch")
    return path


def replay(path, actions, *, trace=None, callbacks=(), size="390x720", data=None, setup=(), blocked=None):
    cmd = [args.binary, "run", "--size", size, path, *setup]
    cmd += ["--data-dir", data] if data else ["--ephemeral"]
    if trace or callbacks:
        cmd.append("--trace-bytecode")
    timeout = 60 + sum(step.get("wait_ms", 0) for step in actions) / 1000
    proc = subprocess.run(cmd, capture_output=True, timeout=timeout, env=dict(
        os.environ, DROIDLESS_BACKGROUND="1", DYLD_INSERT_LIBRARIES=str(driver), DROIDLESS_ACTIONS=json.dumps(actions)))
    if blocked:
        reason = blocked["blocker"]
        if (proc.returncode != 1 or f"{path.name}: ".encode() not in proc.stderr or
                reason.encode() not in proc.stderr or blocked.get("location", "").encode() not in proc.stderr or
                b"window session failed" in proc.stderr):
            raise SystemExit(f"{path.name} expected {reason}, got {proc.returncode} {proc.stderr[-400:]!r}")
        phase = "window" if actions else "before window"
        print(f"BLOCKED native {path.name} ({phase}) {reason}", flush=True)
        return
    if proc.returncode or proc.stdout.count(b"PASS ") != sum("expect" in action or "background" in action for action in actions):
        raise SystemExit(f"{path.name} failed: {proc.stdout!r} {proc.stderr[:400]!r} {proc.stderr[-400:]!r}")
    if trace and hashlib.sha256(proc.stderr).hexdigest() != trace:
        raise SystemExit(f"{path.name} DEX trace mismatch: {proc.stderr[:128]!r}")
    for method in callbacks:
        if (method + " 0000:").encode() not in proc.stderr:
            raise SystemExit(f"{path.name} did not enter {method}")
    print(f"PASS AppKit {path.name}", [a.get("expect", a.get("background")) for a in actions if "expect" in a or "background" in a], flush=True)


with tempfile.TemporaryDirectory() as tmp:
    driver = Path(tmp) / "native-actions.dylib"
    subprocess.run(["xcrun", "clang", "-fobjc-arc", "-Wall", "-Wextra", "-Werror", "-dynamiclib",
                    "-framework", "AppKit", root / "tools/native-actions.m", "-o", driver], check=True)
    if args.long_timers:
        for app in corpus.values():
            if run := app.get("long_run"):
                print("Waiting on the guest timer", app["title"], flush=True)
                replay(obtain(app), run["actions"], callbacks=run["callbacks"], size="390x620")
        raise SystemExit(0)
    if args.corpus:
        for app in corpus.values():
            if "blocker" in app:
                steps = [{"click": label} for label in app.get("trigger", [])]
                replay(obtain(app), steps, blocked=app, size="390x620")
            else:
                path = obtain(app)
                data = tmp if app.get("reopen") else None
                replay(path, app["actions"], callbacks=app["callbacks"], data=data, size="390x620")
                if data:
                    replay(path, app["reopen"], data=data, size="390x620")
        raise SystemExit(0)
    replay(root / "fixtures/generated/counter.apk",
           [{"click": "Increment"}, {"expect": "1"}, {"focus": 0}, {"type": "test", "append": True},
            {"click": "Copy input"}, {"expect": "Type heretest"}])
    multi = next(app["multidex"] for app in catalog if "multidex" in app)
    replay(root / "fixtures/generated" / multi["file"], multi["actions"], trace=multi["trace_sha256"])
    replay(root / "fixtures/generated/images.apk",
           [{"images": 4}, {"expect": "PNG 96x64 | JPEG 96x64 | WebP 96x64 | XML pull OK"}])
    replay(root / "fixtures/generated/grids.apk",
           [{"images": 7}, {"click": "Photo 3"}, {"expect": "Selected photo 3 · id 3000000002"},
            {"click": "Refresh photos"}, {"expect": "4 photos · refreshed from adapter"}, {"images": 4}])
    assets = root / "examples/images/assets"
    docs = root / "fixtures/generated/documents.apk"
    replay(docs, [{"images": 3}, {"expect": "3 images · document streams"}],
           setup=["--click", "Pick image folder", "--documents", assets])
    replay(docs, [{"click": "Pick image folder"}, {"expect": "Folder selection cancelled"}])
    prefs = root / "fixtures/generated/preferences.apk"
    replay(prefs, [{"click": "Edit note"}, {"focus": 0}, {"type": "Keep me"},
                   {"click": "Save note"}, {"expect": "Keep me"}], data=tmp)
    replay(prefs, [{"expect": "Keep me"}, {"click": "Clear note"}, {"expect": "No saved note"}], data=tmp)
    replay(root / "fixtures/generated/results.apk",
           [{"click": "Open child"}, {"click": "Return result"}, {"expect": "Result 7:-1:at finish:image/png"},
            {"click": "Open child"}, {"back": True}, {"expect": "Result 7:0:none"}])
    replay(root / "fixtures/generated/scheduling.apk",
           [{"click": "Start worker"}, {"expect": "Worker result: kept-consumer:payload"},
            {"click": "Start timer", "wait_ms": 1800}, {"expect": "Tick 1"},
            {"click": "Cancel timer"}, {"expect": "Timer cancelled"}])
    if not args.fixtures_only:
        notepad = apk("notepad-v1.0.0.apk", "ir.cafebazaar.notepad")
        replay(notepad, [{"expect": "You have no notes!"}, {"click": "＋"}, {"focus": 0}, {"type": "Café"},
                         {"focus": 1}, {"type": "Body"}, {"back": True, "wait_ms": 400},
                         {"expect": "Café"}, {"expect": "Body"}], data=tmp)
        replay(notepad, [{"click": "Café"}, {"expect": "Café"}, {"expect": "Body"},
                         {"back": True}, {"expect": "Notes"}], data=tmp)
        folders = ["--tap", "24", "22", "--advance-ms", "1000", "--click", "Create or edit folders"]
        new = [*folders, "--tap", "180", "72", "--input", "Work", "--tap", "362", "72"]
        dialog = [*folders, "--focus-at", "1", "--tap", "24", "128"]
        replay(notepad, [{"expect": "Edit Folders"}], data=tmp, setup=new, size="390x844")
        for choice in ("Cancel", "Delete Folder"):
            replay(notepad, [{"expect": "Delete folder?"}, {"click": choice, "wait_ms": 850},
                             {"expect": "Edit Folders"}, {"back": True}, {"expect": "Notes"}],
                   data=tmp, setup=dialog, size="390x844")
        drawer = ["--tap", "24", "22", "--advance-ms", "1000", "--click"]
        replay(notepad, [{"expect": "Backup file 'notepad_backup.nbu' created successfully in your sdcard"}],
               data=tmp, setup=[*drawer, "Backup data"])
        replay(notepad, [{"expect": "Temporary"}], data=tmp,
               setup=["--click", "Café", "--input-at", "1", "Temporary", "--back"])
        replay(notepad, [{"expect": "Restore Data"}, {"click": "Restore"}], data=tmp,
               setup=[*drawer, "Restore data", "--click", "notepad_backup.nbu", "--advance-ms", "1000"])
        replay(notepad, [{"expect": "Body"}, {"click": "Café"}, {"menu": "Delete", "wait_ms": 400},
                         {"expect": "Deleted Note Café"}, {"click": "UNDO", "wait_ms": 500},
                         {"expect": "Café"}], data=tmp)
        replay(notepad, [{"click": "Café"}, {"expect": "Body"}], data=tmp)
        def picture(ext):
            return {"images": 1, "picture": str(assets / f"sample.{ext}")}

        forward = {"swipe": [330, 430, 60, 430], "wait_ms": 470}
        backward = {"swipe": [60, 430, 330, 430], "wait_ms": 470}
        replay(apk("swpieview-1.3.2.apk", "org.voidptr.swpieview"),
               [{"images": 3}, {"image": True, "wait_ms": 550}, picture("jpg"),
                forward, picture("png"), forward, picture("webp"),
                backward, picture("png"), backward, picture("jpg"),
                {"expect": "Start Slideshow", "count": 0},
                {"hold": [200, 320, 45], "wait_ms": 710}, {"expect": "Start Slideshow"},
                {"hold": [200, 320, 45], "wait_ms": 710}, {"expect": "Start Slideshow", "count": 0},
                {"back": True}, {"images": 3}],
               setup=["--documents", assets],
               callbacks=["Lorg/voidptr/swpieview/ImageViewActivity;->onPostCreate(Landroid/os/Bundle;)V",
                          "Lorg/voidptr/swpieview/ImageViewActivity;->toggle()V"])
        reference = json.loads((root / "compatibility/simple-calculator.json").read_text())
        calc = apk("SimpleCalculator.apk", "uk.ac.nott.cs.itxpm")
        # The display and key both read 0 after the first press. Only the key can handle the next click.
        replay(calc, [{"click": "0"}, {"expect": ["0"]}, {"click": "0"}, {"expect": ["0"]}], size=reference["size"])
        for case in reference["scenarios"]:
            steps = [{"keyBackground": "7"}]
            for key, display in zip(case["keys"], case["displays"], strict=True):
                steps.extend([{"click": key}, {"expect": [display]}])
            steps.append({"keyBackground": "7", "reuse": True})
            replay(calc, steps, trace=case["trace_sha256"], size=reference["size"])
        replay(apk("KasCalc.apk", "com.kasroudra.kascalc"),
               [{"click": "9"}, {"click": "√"}, {"expect": "3.0"}])
        replay(apk("KasCalc.apk", "com.kasroudra.kascalc"), [{"keys": "7-5="}, {"expect": "2.0"}],
               trace="84850468f7772b0573ff171146185d7ab643d358aa41ef7fe9ae95309223a5cc",
               callbacks=["Lcom/kasroudra/kascalc/Calculator$31;->onKey(Landroid/view/View;ILandroid/view/KeyEvent;)Z"])
