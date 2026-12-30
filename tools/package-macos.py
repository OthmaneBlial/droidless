#!/usr/bin/env python3
"""Package the verified Blood release and first-party examples for Apple Silicon."""
import argparse
import hashlib
import io
import json
from pathlib import Path
import platform
import plistlib
import shutil
import subprocess
import sys
import tarfile
import tempfile

root = Path(__file__).resolve().parents[1]
if sys.platform != "darwin" or platform.machine() not in ("arm64", "aarch64"):
    raise SystemExit("This package target requires a native macOS ARM64 host")
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--app-only", action="store_true", help="build the local app without archiving a release")
args = parser.parse_args()
subprocess.run(["sh", "tools/build.sh"], cwd=root, check=True)
binary = root / "target/blood/droidless"
version = subprocess.check_output([binary, "--version"], text=True).strip().split()[1]
binary_sha = hashlib.sha256(binary.read_bytes()).hexdigest()
bundle = root / "artifacts/DROIDLESS.app"
contents = bundle / "Contents"
app = contents / "MacOS/DROIDLESS"
# Never include unrelated files from an earlier development bundle.
expected = {"Info.plist", "MacOS/DROIDLESS", "Resources/Droidless.icns", "_CodeSignature/CodeResources"}
if bundle.is_symlink() or any(p.is_symlink() or (not p.is_dir() and
        (not p.is_relative_to(contents) or p.relative_to(contents).as_posix() not in expected))
        for p in bundle.rglob("*")):
    raise SystemExit(f"Unexpected files or links in {bundle}. Move the bundle aside before building.")
app.parent.mkdir(parents=True, exist_ok=True)
shutil.copy2(binary, app)
info = {
    "CFBundleName": "DROIDLESS", "CFBundleDisplayName": "Droidless",
    "CFBundleIdentifier": "org.droidless.desktop", "CFBundleExecutable": app.name,
    "CFBundlePackageType": "APPL", "CFBundleIconFile": "Droidless.icns",
    "CFBundleShortVersionString": version, "CFBundleVersion": version,
    "NSHighResolutionCapable": True,
}
(contents / "Info.plist").write_bytes(plistlib.dumps(info))
icon = contents / "Resources/Droidless.icns"
icon.parent.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory(prefix="droidless-icons-") as directory:
    icons = Path(directory) / "Droidless.iconset"
    icons.mkdir()
    for points in [16, 32, 128, 256, 512]:
        for scale in [1, 2]:
            px = str(points * scale)
            path = icons / f"icon_{points}x{points}{'@2x' if scale == 2 else ''}.png"
            subprocess.run(["sips", "-s", "format", "png", "-z", px, px, root / "site/assets/favicon.svg",
                            "--out", path], stdout=subprocess.DEVNULL, check=True)
    subprocess.run(["iconutil", "-c", "icns", icons, "-o", icon], check=True)
subprocess.run(["codesign", "--force", "--sign", "-", "--timestamp=none", bundle], check=True)
subprocess.run(["codesign", "--verify", "--strict", bundle], check=True)
print(f"Built {bundle.relative_to(root)} (ad hoc signature, no notarization)", flush=True)
if args.app_only:
    raise SystemExit(0)

receipt = root / "artifacts/public-replay-runtime.json"
replay = json.loads(receipt.read_text()) if receipt.is_file() else {}
if not replay.get("verified") or replay.get("cli_sha256") != binary_sha:
    subprocess.run([sys.executable, "tools/compatibility.py", "--binary", binary], cwd=root, check=True)
    replay = json.loads(receipt.read_text())
if not replay["verified"] or replay["cli_sha256"] != binary_sha:
    raise SystemExit("Full public replay did not use this exact binary")
provenance = {
    "version": version, "platform": "macos-arm64", "cli_sha256": binary_sha,
    "source_commit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=root, text=True).strip(),
    "full_public_replay_verified": True,
    "app_sha256": hashlib.sha256(app.read_bytes()).hexdigest(),
    "signing": "ad hoc", "notarized": False,
    "compiler": subprocess.check_output(["blood", "--version"], cwd=root / "runtime", text=True).strip(),
}
name = f"droidless-{version}-macos-arm64"
output = root / "artifacts/releases" / f"{name}.tar.gz"
output.parent.mkdir(parents=True, exist_ok=True)
readme = f"""DROIDLESS {version} — experimental macOS ARM64 preview

Open DROIDLESS.app, select a trusted APK and use Escape for Android Back.
You can also run the command-line release from this folder.

  ./droidless run fixtures/counter.apk --ephemeral
  ./droidless run --headless --ephemeral fixtures/counter.apk --click Increment
  ./droidless run --headless --ephemeral fixtures/intents.apk --click 'Open detail' --back

To save a note and read it in a second process, use curl and Python 3 to fetch Notepad.

  sh tools/fetch-notepad.sh
  ./droidless run --headless --size 390x844 --data-dir ./test-apps \\
    --click '＋' --input 'Hello, desktop' --back artifacts/apks/notepad-v1.0.0.apk
  ./droidless run --headless --size 390x844 --data-dir ./test-apps artifacts/apks/notepad-v1.0.0.apk

The other fetch scripts download Simple Calculator, KasCalc and SwpieView.
Each script checks the upstream SHA-256 digest. Only first-party fixtures ship here.

This preview runs a subset of Android without an Android security sandbox.
Use trusted APKs. Apps that declare the same package name share a data directory.
The bundle is signed ad hoc and has no Apple Developer ID or notarization.
Gatekeeper may block downloaded copies. You can build the same release from source.

CLI SHA-256  {binary_sha}
See RELEASE.json for the source revision, compiler and replay evidence.

https://othmaneblial.github.io/droidless/apps.html
https://github.com/OthmaneBlial/droidless/tree/{provenance["source_commit"]}
""".encode()
with tarfile.open(output, "w:gz") as archive:
    archive.add(bundle, arcname=f"{name}/{bundle.name}")
    for source, target in [
        (binary, "droidless"),
        (root / "LICENSE", "LICENSE"),
        (root / "tools/catalog.py", "tools/catalog.py"),
        (root / "compatibility/catalog.json", "compatibility/catalog.json"),
    ] + [
        (root / f"fixtures/generated/{fixture}.apk", f"fixtures/{fixture}.apk")
        for fixture in ["counter", "intents", "preferences", "scheduling", "images"]
    ] + [
        (root / f"tools/{helper}", f"tools/{helper}")
        for helper in ["fetch-kascalc.sh", "fetch-notepad.sh", "fetch-simple-calculator.sh", "fetch-swpieview.sh"]
    ]:
        archive.add(source, arcname=f"{name}/{target}")
    for filename, contents in [("README.txt", readme), ("RELEASE.json", (json.dumps(provenance, indent=2) + "\n").encode())]:
        entry = tarfile.TarInfo(f"{name}/{filename}")
        entry.size = len(contents)
        entry.mode = 0o644
        archive.addfile(entry, io.BytesIO(contents))
with tempfile.TemporaryDirectory(prefix="droidless-consumer-") as consumer:
    with tarfile.open(output) as archive:
        archive.extractall(consumer, filter="data")
    installed = Path(consumer) / name
    installed_bundle = installed / bundle.name
    installed_app = installed_bundle / app.relative_to(bundle)
    subprocess.run(["codesign", "--verify", "--strict", installed_bundle], check=True)
    if hashlib.sha256(installed_app.read_bytes()).hexdigest() != provenance["app_sha256"]:
        raise SystemExit("Packaged app differs from the signed executable")
    subprocess.run([sys.executable, root / "tools/check-native.py", "--fixtures-only", "--binary", installed_app],
                   cwd=installed, check=True)
    invalid = installed / "invalid.apk"
    invalid.write_bytes(b"not an APK")
    result = subprocess.run([installed_app, "run", "--headless", invalid], cwd=installed, capture_output=True, timeout=10)
    if result.returncode != 1 or b"invalid.apk: format:" not in result.stderr:
        raise SystemExit(f"Unexpected APK diagnostic {result.stderr!r}")

    def texts(node):
        return [node["view"]["text"]] + [text for child in node["children"] for text in texts(child)]
    def run(fixture, actions, data=None):
        isolation = ["--data-dir", str(data)] if data else ["--ephemeral"]
        process = subprocess.run([
            installed / "droidless", "run", "--headless", "--size", "390x844", *isolation,
            *actions, fixture,
        ], cwd=installed, text=True, capture_output=True, timeout=120)
        if process.returncode:
            raise SystemExit("Packaged consumer failed:\n" + process.stderr)
        return texts(json.loads(process.stdout))
    if hashlib.sha256((installed / "droidless").read_bytes()).hexdigest() != binary_sha:
        raise SystemExit("Extracted release executable does not match public replay")
    if "1" not in run(installed / "fixtures/counter.apk", ["--click", "Increment"]):
        raise SystemExit("Packaged consumer DEX callback did not increment the counter")
    if "Original extras" not in run(installed / "fixtures/intents.apk", ["--click", "Open detail"]):
        raise SystemExit("Packaged consumer did not open the detail screen")
    if "Home resume 2" not in run(installed / "fixtures/intents.apk", ["--click", "Open detail", "--back"]):
        raise SystemExit("Packaged consumer did not return through Back")
    preferences = installed / "fixtures/preferences.apk"
    data = installed / "test-apps"
    saved = "Release check · café"
    if saved not in run(preferences, ["--click", "Edit note", "--input", saved, "--click", "Save note"], data):
        raise SystemExit("Packaged consumer did not save its UTF-8 preference")
    if saved not in run(preferences, [], data):
        raise SystemExit("Packaged consumer did not restore its preference after restart")
    # Test the unmodified public APK outside the archive; never redistribute it.
    notepad = root / "artifacts/apks/notepad-v1.0.0.apk"
    if hashlib.sha256(notepad.read_bytes()).hexdigest() != "2c35d3dc1d41d2c761b52785c591973886fb671a2cc2e7ab047ede89599db47f":
        raise SystemExit("Public consumer APK checksum mismatch")
    copied_apk = installed / "artifacts/apks" / notepad.name
    copied_apk.parent.mkdir(parents=True)
    copied_apk.write_bytes(b"existing file")
    mismatch = subprocess.run(["sh", "tools/fetch-notepad.sh"], cwd=installed, capture_output=True)
    if mismatch.returncode == 0 or copied_apk.read_bytes() != b"existing file" or b"left intact" not in mismatch.stderr:
        raise SystemExit("Packaged downloader replaced or accepted an unverified file")
    copied_apk.write_bytes(notepad.read_bytes())
    subprocess.run(["sh", "tools/fetch-notepad.sh"], cwd=installed, check=True)
    if saved not in run(copied_apk, ["--click", "＋", "--input", saved, "--back"], data):
        raise SystemExit("Packaged public Notepad did not save and return to Notes")
    if saved not in run(copied_apk, [], data):
        raise SystemExit("Packaged public Notepad did not restore its note after restart")
print("PASS extracted CLI and app, native fixtures, diagnostic, navigation, UTF-8 preferences and public Notepad restart")
digest = hashlib.sha256(output.read_bytes()).hexdigest()
output.with_name("SHA256SUMS").write_text(f"{digest}  {output.name}\n")
print(output.relative_to(root))
print(f"SHA-256: {digest}")
