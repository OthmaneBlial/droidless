#!/usr/bin/env python3
"""Exercise private storage from fresh processes, including hostile directory entries."""
import argparse
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--binary", type=Path, default=root / "target/blood/droidless")
args = parser.parse_args()
apk = root / "fixtures/generated/preferences.apk"
package = "org.droidless.preferences"


def run(data, *actions, error=None):
    cmd = [args.binary, "run", "--headless", apk]
    cmd += ["--ephemeral"] if data is None else ["--data-dir", data]
    p = subprocess.run([*cmd, *actions], text=True, capture_output=True, timeout=30)
    if error:
        assert p.returncode == 1 and error in p.stderr, (p.returncode, p.stderr)
    else:
        assert p.returncode == 0, p.stderr
        return p.stdout


with tempfile.TemporaryDirectory(prefix="droidless-storage-") as tmp:
    data = Path(tmp)
    app = data / package
    prefs = app / "shared_prefs"
    note = prefs / "6e6f7465.json"
    marker = app / ".droidless-package"
    sample = "Keep this café 📓"
    assert sample in run(data, "--click", "Edit note", "--input", sample, "--click", "Save note")
    assert sample in run(data) and "No saved note" in run(None)
    assert note.stat().st_mode & 0o777 == stat.S_IRUSR | stat.S_IWUSR
    assert json.loads(note.read_bytes()) == {"schema": 1, "values": {"text": {"String": sample}}}
    note.write_text('{"schema":1,"values":{"text":{"String":"Existing note"}}}')
    assert "Existing note" in run(data)
    for invalid in [b"damaged", b'{"schema":0,"values":{}}', b'{"schema":1,"values":{},"unknown":true}',
                    b'{"schema":1,"values":{"name":{"Int":4294967296}}}']:
        note.write_bytes(invalid)
        run(data, error="invalid preference file")
        assert note.read_bytes() == invalid
    note.write_bytes(b" " * 1048577)
    run(data, error="exceeds 1 MiB")
    note.unlink()
    outside = data / "outside"
    outside.write_bytes(b"private host data")
    note.symlink_to(outside)
    run(data, error="cannot read private file")
    note.unlink()
    os.link(outside, note)
    run(data, error="cannot read private file")
    note.unlink()
    prefs.rename(app / "saved")
    prefs.symlink_to(data)
    run(data, error="cannot read private file")
    prefs.unlink()
    marker.write_text(package.upper())
    run(data, error="cannot open private package data")
    marker.unlink()
    marker.symlink_to(outside)
    run(data, error="cannot open private package data")
    app.rename(data / "previous")
    app.symlink_to(data)
    run(data, error="cannot open private package data")
    assert outside.read_bytes() == b"private host data"
print("PASS persistent and ephemeral data, schema, modes, corruption, links and package identity")

with tempfile.TemporaryDirectory(prefix="droidless-picker-") as tmp:
    data = Path(tmp)
    folder = data / "grant"
    folder.mkdir()
    contents = (root / "examples/images/assets/sample.jpg").read_bytes()
    outside = data / "secret.jpg"
    outside.write_bytes(contents)
    (folder / "link.jpg").symlink_to(outside)
    (folder / "hard.jpg").hardlink_to(outside)
    os.mkfifo(folder / "fifo")
    (folder / ".hidden.jpg").write_bytes(contents)
    (folder / "nested").mkdir()
    (folder / "nested" / "nested.jpg").write_bytes(contents)
    (folder / "Résumé 100%.jpg").write_bytes(contents)
    apk = root / "fixtures/generated/documents.apk"
    pick = ["--click", "Pick image folder"]
    assert "Folder selection cancelled" in run(None, *pick, "--cancel-documents")
    assert "1 images · document streams" in run(None, *pick, "--documents", folder)
    run(None, "--documents", folder, error="no folder request pending")
    (data / "alias").symlink_to(folder)
    run(None, *pick, "--documents", data / "alias", error="cannot open the selected folder")
    with (folder / "large").open("wb") as file:
        file.truncate(16 * 1024 * 1024 + 1)
    run(None, *pick, "--documents", folder, error="folder limit")
    assert outside.read_bytes() == contents
print("PASS explicit directory grant, cancellation, Unicode, links, special files and limits")
