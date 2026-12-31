#!/usr/bin/env python3
"""Build a static, searchable view of the existing compatibility ledger."""
from html import escape
from pathlib import Path
import re
from urllib.parse import urlparse

from catalog import catalog, root


def row(app):
    title = escape(app["title"])
    version = escape(app["version"])
    package = escape(app["package"])
    digest = app["sha256"]
    url = app["artifact_url"]
    if not re.fullmatch(r"[a-f0-9]{64}", digest) or urlparse(url).scheme != "https":
        raise ValueError(f"Bad release data for {package}")
    if "fetch" in app:
        script = app["fetch"]
        if not re.fullmatch(r"tools/fetch-[a-z-]+\.sh", script) or not (root / script).is_file():
            raise ValueError(f"Unknown fetch script for {package}")
        command = "sh " + script
    else:
        stem = Path(app["file"]).stem
        if not re.fullmatch(r"[A-Za-z0-9_-]+", stem):
            raise ValueError(f"Unexpected APK name for {package}")
        command = f"python3 tools/catalog.py {stem}\npython3 tools/check-contract.py --binary target/blood/droidless --corpus {stem}"
    link = f'<a href="{escape(url)}" rel="noreferrer">Get upstream APK ↗</a>'
    if "blocker" in app:
        status, label = "blocked", "Blocked"
        trigger = 'Click ' + ' → '.join(app["trigger"]) if app.get("trigger") else 'Open'
        reason = app["blocker"]
        short = reason.split("(", 1)[0].replace("unsupported API ", "").replace("->", ".")
        path = escape(f"{trigger} · {short}")
        info = f'<code>{escape(reason)}<br>{escape(app.get("location", ""))}</code>'
        link = ""
    else:
        status, label = ("screen", "Screen only") if app["status"] == "ui-created" else ("interactive", "Interactive")
        path = escape(app.get("verified_path") or app["notes"])
        info = "Download the original APK and open it locally in the player."
        if app.get("archive_url"):
            info = "Use the script for this archived APK. It checks the SHA-256 digest before saving."
            link = f'<a href="https://github.com/OthmaneBlial/droidless/blob/main/{script}">Fetch script ↗</a>'
        link += '<a href="play/">Open player →</a>'
    return f"""<details data-status="{status}">
  <summary><span class="kind">{label}</span><strong>{title}<small>{version}</small></strong><span>{path}</span></summary>
  <div class="detail">
    <div><code>{package}</code><p>{info}</p><p><code>SHA-256 · {digest}</code></p>{link}</div>
    <div class="code"><div>From the repo root <button data-copy="{package}">Copy</button></div><pre><code id="{package}">{escape(command)}</code></pre></div>
  </div>
</details>"""


apps = [app for app in catalog if app["origin"].startswith("third-party")]
if len({a["package"] for a in apps}) != len(apps):
    raise ValueError("Duplicate package in compatibility catalog")
apps.sort(key=lambda a: ("blocker" in a, a["status"] == "ui-created"))
source = (root / "site/apps.html").read_text()
if source.count("<!-- catalog -->") != 1:
    raise ValueError("Missing or repeated catalog marker")
(root / "target/site/apps.html").write_text(source.replace("<!-- catalog -->", "\n".join(map(row, apps))))
