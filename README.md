<div align="center">

<img src="docs/assets/droidless-banner.svg" alt="DROIDLESS — Android apps. New desktop habitat. An experimental Rust runtime with native views." width="100%">

<br>

[![Release](https://img.shields.io/github/v/release/OthmaneBlial/droidless?style=for-the-badge&color=d9ff63&labelColor=171c21)](https://github.com/OthmaneBlial/droidless/releases/latest) [![Rust](https://img.shields.io/badge/Rust-1.95-83b8ff?style=for-the-badge&logo=rust&labelColor=171c21)](rust-toolchain.toml) [![License](https://img.shields.io/badge/license-Apache%202.0-d9ff63?style=for-the-badge&labelColor=171c21)](LICENSE) [![Checks](https://img.shields.io/badge/CI-local%20only-fffdf7?style=for-the-badge&labelColor=171c21)](tools/ci.sh)

**[📦 Download v0.3.0](https://github.com/OthmaneBlial/droidless/releases/tag/v0.3.0)** · **[🌐 Explore the website](https://othmaneblial.github.io/droidless/)** · **[📖 Open the notebook](https://othmaneblial.github.io/droidless/docs.html)**

**Original APK bytecode → native desktop views.** · [Run the Blood and WebAssembly demo](#blood-dex-and-webassembly)

</div>

## 👋 A little runtime with a big idea

Give an Android app a new home on your desktop. Open a note, change its title and
body, save it, then restart: the original APK brings your edits back. ✍️

**DROIDLESS is an experimental Android compatibility runtime written in Rust.**
It owns the DEX interpreter, managed heap, resource system, Android API bridge
and View model. AppKit supplies native macOS controls; clicks and keyboard input
return to the APK's own callbacks.

The execution path runs without an Android emulator, ART, Dalvik or a hidden
Android installation. Android SDK tools are used only to compile authored test
fixtures. Compatibility is narrow, and unsupported APIs report explicit errors.

## ✨ What can it actually do?

| Real app | Verified native interaction | Verified headless replay |
|---|---|---|
| 📓 **[Notepad 1.0.0](https://github.com/MohMah/android-notepad/releases/tag/v1.0.0)** | Mouse selection, keyboard title/body edits, Back save and exact restoration in a fresh process | Two persistent SQLite notes; edit/restart; Delete/Undo; drawer; folder create/rename/delete; exact database backup/restore and fresh-launch recovery |
| 🖼️ **[SwpieView 1.3.2](https://f-droid.org/en/packages/org.voidptr.swpieview/)** | Folder chooser → three thumbnails → JPEG/PNG/WebP viewer → Escape back; taps hide/show controls | Original image swipes, first/last bounds, control visibility, Parcelable transfer and Back |
| 🧮 **[Simple Calculator 1.0](#blood-dex-and-webassembly)** | Original clicks produce `7 + 5 = 12`, `8 × 8 = 64` and `9 / 3 = 3` | Seven public replay cases plus `9 / 3 =` in the eight-case comparison |

Public APKs are pinned, SHA-256 checked and executed unchanged. They are fetched
from upstream or an exact archive copy and **never bundled in our release**. Native observations and
headless checks have separate evidence; authored fixtures establish engine
contracts, not arbitrary APK compatibility. [Read the verification record](docs/verification.md).

<div align="center">
<table align="center">
<tr>
<td align="center" width="50%" valign="top">
<img src="site/assets/notepad-preview.svg" alt="Illustrated headless Notepad View tree showing two saved notes." height="320"><br>
<strong>📓 Save. Reopen. Keep writing.</strong><br>
<sub>Illustrated View-tree preview, not a native capture.</sub>
</td>
<td align="center" width="50%" valign="top">
<img src="docs/assets/simple-calculator-native.png" alt="Actual public Simple Calculator APK in a native macOS window, showing 12." height="320"><br>
<strong>🧮 Original clicks. Original result.</strong><br>
<sub>Earlier native capture at a 192 × 400 viewport.</sub>
</td>
</tr>
</table>
</div>

<div align="center">

**📥 Open → ✍️ Edit → 💾 Save → 🗂️ Back up → 🔁 Restore → 🚀 Reopen**

</div>

<sub>Backup/restore is verified on an isolated data copy. Current `main` maps the original APK's `System.exit(0)` to CLI status 0; the v0.3.0 archive predates that follow-up and reports the guest exit after data recovery.</sub>

## 🚀 Get your first APK running

**v0.3.0 is a macOS ARM64 preview.** The archive contains the CLI, five authored
fixtures, three hash-checking public APK fetch helpers and release provenance.
It has no Apple developer signature or notarization.

[Download the archive and SHA256SUMS](https://github.com/OthmaneBlial/droidless/releases/tag/v0.3.0),
then, from their download directory:

```sh
shasum -a 256 -c SHA256SUMS
tar -xzf droidless-0.3.0-macos-arm64.tar.gz
cd droidless-0.3.0-macos-arm64

# Your first guest callback 🤖
./droidless run --headless --ephemeral fixtures/counter.apk --click Increment
```

Try the **original public notes app**, using a dedicated local data directory:

```sh
sh tools/fetch-notepad.sh

# Notes → editor → save → return to the list
./droidless run --headless --size 390x844 --data-dir ./test-apps \
  --click "＋" --input "Hello, desktop" --input-at 1 "Made of Rust and curiosity." \
  --back artifacts/apks/notepad-v1.0.0.apk

# A fresh process restores your note
./droidless run --headless --size 390x844 --data-dir ./test-apps \
  artifacts/apks/notepad-v1.0.0.apk

# Open a native desktop window
./droidless run --size 390x720 --data-dir ./test-apps \
  artifacts/apks/notepad-v1.0.0.apk
```

**Escape delivers Back** in the native window. The package also includes
`fetch-simple-calculator.sh` and `fetch-swpieview.sh`.
[Release scope and known limits](docs/releases/0.3.0.md).

<details>
<summary><strong>🛠️ Prefer building from source?</strong></summary>

Use Rust **1.95.0** and Apple's Command Line Tools on macOS:

```sh
git clone https://github.com/OthmaneBlial/droidless.git
cd droidless
cargo build --release --locked
sh tools/fetch-notepad.sh
target/release/droidless run --headless --ephemeral --size 390x844 \
  --click "＋" --input "Hello, desktop" artifacts/apks/notepad-v1.0.0.apk
```

Normal builds and tests need no Android SDK or emulator. Linux has a headless
code path; Linux builds and native UI have not been verified.

</details>

## Blood DEX and WebAssembly

**One unmodified APK, three execution paths.** Simple Calculator 1.0 runs with
Rust or Blood in AppKit, and with the same [Blood interpreter](blood/src/vm.blood)
in Chrome. This experiment builds from source on `main`. Rust remains the default
and the v0.3.0 download predates the experiment.

![Chrome running the original Simple Calculator APK after pressing 7, +, 5 and =](docs/assets/simple-calculator-blood-web.png)

### Run the demo

Use [Blood 0.0.27](https://github.com/anomalyco/blood/releases/tag/v0.0.27)
([package pin](blood/package.blood)), Rust 1.95.0 via rustup, Xcode Command Line
Tools, Python 3 and curl. Blood needs `wasm-ld` for the web build. If necessary
set `BLOOD_WASM_LD` to the linker's absolute path. From the repository root run

```sh
sh tools/fetch-simple-calculator.sh
rustup target add wasm32-unknown-unknown
sh tools/build-web.sh && python3 -m http.server 8765 --bind 127.0.0.1 --directory target/web
```

Open [the local demo](http://127.0.0.1:8765/). Choose **Open local APK** and
select `artifacts/apks/SimpleCalculator.apk`, or drop the file onto the blue
panel. Press `7 + 5 =`, then `c 8 x 8 =`, then `c 9 / 3 =`. The displays should
read **12**, **64** and **3**. Expand **Last DEX trace** to inspect the method,
program counter and instruction word. Only static assets are served.
The APK stays outside its document root and the browser reads it locally.

The [fetch helper](tools/fetch-simple-calculator.sh) tries upstream revision
`3ba860b281eba34f144e4e75115f0c0a06bced31` first. The original URL returned
404 during verification. [Software Heritage's archived file](https://archive.softwareheritage.org/api/1/directory/6b178ead5091fa1437eeca950688620173bea912/bin/verysimplecalc.apk/)
matched the same 24,317 bytes. Both the helper and browser require SHA-256
`7c1adc93607c8511a3abd379f74765747d2ae72fb70c4ff5c471f13e94b98921`.
The demo bundles no APK or extracted bytecode.

### Compare the two native backends

In a second terminal, build one release CLI and run each command separately.
Close the first window before launching the second.

```sh
cargo build --release --locked -p droidless --features blood
target/release/droidless run --backend rust --ephemeral --size 192x400 artifacts/apks/SimpleCalculator.apk
target/release/droidless run --backend blood --ephemeral --size 192x400 artifacts/apks/SimpleCalculator.apk
```

The Rust reference was recorded before the port at
[`cef34254bc7458b5d095a3f28528199411c13e8d`](https://github.com/OthmaneBlial/droidless/commit/cef34254bc7458b5d095a3f28528199411c13e8d). The [comparison fixture](compatibility/simple-calculator.json)
includes its release CLI hash, the 17 button IDs, the empty initial display,
each intermediate display and a SHA-256 of each full bytecode trace. The seven
existing scenarios plus `9 / 3 =` cover **37 clicks and 33 distinct opcodes**.
Both native replays and Chrome matched all eight traces. AppKit also matched
every display through the real NSButton targets.

### Measured on 30 December 2026

Apple M2, 16 GiB, macOS 26.6 (25G72), arm64. Rust/Cargo 1.95.0, Apple Clang
21.0.0, Blood 0.0.27 (`fcb6d629`), Chrome 159.0.8154.113 and Playwright Core
1.66.1. All engines and the separate web APK loader used release builds.

| Path | Median first frame | Median for 37 actions | Peak RSS | Raw WASM |
|---|---:|---:|---:|---:|
| Rust · AppKit | 206.21 ms | 87.86 ms | 84.67 MiB | — |
| Blood · AppKit | 206.58 ms | 87.89 ms | 84.66 MiB | — |
| Blood · Chrome | 43.7 ms | — | — | 7,966 B engine + 433,330 B loader |

The [native benchmark](tools/bench-calculator.py) alternates backends in one
instrumented CLI at 192 × 400, with a fresh process for each scenario. It discards one
paired warm-up and measures 11 rounds. First frame spans the benchmark
constructor through the initial populated NSWindow display and Core Animation
flush. Each round sums button actions and redraws across all eight scenarios,
excluding launches, pointer movement and animations. Peak RSS is the maximum
from macOS `/usr/bin/time -l` across 88 measured processes per backend.
The session was locked, so the [test driver](tools/native-calculator.m)
sent actions directly to NSButton targets and checked the native text field.
The timings include shared UI costs. Neither backend shows a clear speed advantage.

Chrome runs in a separate process with a fresh browser context per sample.
The [browser test](tools/check-web.cjs) discards one warm-up and takes the
median of 11 file selections, from reading the file through hashing, fetching
and instantiating both WASM modules, launching the Activity and waiting for
two animation frames.
The page and fonts are already loaded. Browser launch, manual file selection,
physical screen scanout, browser RAM and browser action timing are excluded.
Compare startup times only within the same host. [Measurement samples](benchmarks/macos-arm64-blood.json).

<details>
<summary>Repeat the checks and measurements</summary>

Keep the local server running for Chrome. The final two commands require
Node.js (tested with 26.15.1), npm and an installed Google Chrome.

```sh
(cd blood && blood check && blood lint && blood test --release)
cargo test --workspace --locked --features blood
cargo clippy --workspace --all-targets --locked --features blood -- -D warnings
python3 tools/check-calculator.py --backend rust
python3 tools/check-calculator.py --backend blood
python3 tools/bench-calculator.py
npm install --prefix artifacts/browser --no-save --ignore-scripts playwright-core@1.66.1
NODE_PATH="$PWD/artifacts/browser/node_modules" node tools/check-web.cjs
```

The native benchmark and browser test write `artifacts/calculator-native.json` and
`artifacts/calculator-web.json`. The default `sh tools/ci.sh` stays local and
requires neither Blood nor a browser.

</details>

**Compatibility boundary.** Blood implements the [observed register and opcode
subset](docs/dex-vm.md#experimental-blood-executor), including double arithmetic,
branches, argument lists and returns. macOS shares Rust's APK parser, managed
stack, heap, Android/Java bridge and AppKit controls. The web build uses
`droidless-formats` for APK, XML and DEX decoding. JavaScript hosts frames,
objects, a small API table and DOM controls. The APK's `onCreate` registers the
listeners and its `onClick` and `doubleToString` methods run through Blood.
Both Blood hosts support up to 16 registers per frame and five argument words
per invoke. The web profile accepts only this SHA, one DEX and the tested
Activity layout.
It has no general Android lifecycle, workers, catch handlers or persistent
storage. Unsupported opcodes and unresolved methods fail explicitly. Selecting
Blood never falls back to the Rust interpreter.

## ⚙️ Follow the bytecode

<img src="docs/assets/runtime-path.svg" alt="APK → Rust DEX interpreter → Android API bridge → native AppKit controls; input returns to APK callbacks." width="100%">

| Crate | What it owns |
|---|---|
| `droidless-formats` | Bounded APK, binary XML, DEX and compiled-resource parsers |
| `droidless-runtime` | Register interpreter, managed objects, GC, lifecycle, framework APIs and Views |
| `droidless` | CLI, native macOS rendering and input bridge |

[Architecture](docs/architecture.md) · [DEX VM](docs/dex-vm.md) · [Framework](docs/framework.md)

## 🧰 Inside v0.3.0

| Capability | Implemented scope |
|---|---|
| 🧠 **Our own VM** | DEX 035–040; arithmetic, wide values, branches, arrays, fields, dispatch, managed continuations, Java throw/catch and retained DEX stack diagnostics |
| 🪟 **Native views** | Text, buttons, editors, nested layouts, bounded adapter grids, a targeted support-RecyclerView notes path and separate dialog panels |
| 🧭 **Navigation** | Same-APK Intents, typed Bundle extras, same-runtime Serializable references, retained Back stack, results, real Parcelable writers/CREATORs and lifecycle observers |
| 📓 **Persistence** | Isolated SharedPreferences and the public Notepad's SQLite save/edit/restart workflows |
| 🖼️ **Images** | Packaged XML, typed resources, PNG/JPEG/WebP decoding, granted read-only document streams and native ImageViews |
| ⏱️ **Scheduled work** | Main Handler/Looper/Message queue, guest Timer tasks, deferred workers, executor/Future results and main-thread delivery |
| 🗂️ **Java foundations** | Bounded collections, guest equality, reflection, primitive metadata, weak references and handle-based mark/sweep GC |
| ✂️ **Layout and input** | Measured text, UTF-16 ellipsis metadata, host-font ascent/descent, full accessibility labels for shortened text, clipping, focus and single-pointer gesture contracts |
| 💾 **Bounded file I/O** | App-private reads/writes and package-isolated external files; staged output commits atomically up to 64 MiB; input/output channels share position and close state, with bounded transfers |
| 🧩 **Everyday APIs** | Toast feedback, filtered file listing, selected reflected fields, UTF-8 form URLs, file-extension MIME lookup and fragment containers |

These are bounded profiles with explicit ceilings. The unchanged Notepad APK
creates a byte-exact `.nbu` backup and restores a tampered database; a fresh
process shows the original note and folder rows. On current `main`, the APK's
post-restore `System.exit(0)` returns CLI status 0; the tagged v0.3.0 archive
retains its earlier unsupported-exit behavior. Custom Bundle serializables are
same-runtime references, not Java serialization or durable snapshots.
Physical public folder/dialog input, Android font/pixel parity, GIF animation
and usable slideshow remain unverified. Broad AndroidX/Compose, JNI, networking,
JIT and games are future work. [Exact compatibility](docs/compatibility.md) · [Storage limits](docs/storage.md)

<details>
<summary><strong>🔎 Inspect, replay and trace</strong></summary>

```sh
target/release/droidless inspect app.apk
target/release/droidless manifest app.apk
target/release/droidless dex app.apk
target/release/droidless classes app.apk
target/release/droidless methods app.apk
target/release/droidless resources app.apk

target/release/droidless run --headless --ephemeral fixtures/generated/intents.apk \
  --click "Open detail" --back
target/release/droidless run --headless --ephemeral fixtures/generated/scheduling.apk \
  --click "Start timer" --advance-ms 1500 --advance-ms 1500 --advance-ms 1500
```

Use `--trace-bytecode`, `--trace-methods`, `--trace-framework` and
`--trace-lifecycle` to follow the real execution path. `--stats` and
`--heap-stats` report measured counters. `--click`, `--tap`, `--key`,
`--back`, `--input-at`, `--focus-at` and `--menu-item` replay guest input.
`--advance-ms` advances the deterministic headless clock.
[CLI reference](https://othmaneblial.github.io/droidless/docs.html#commands).

</details>

## 🧪 Small lab. Executable evidence.

**150 Rust tests**, warning-free Clippy, optimized builds, five native component
checks and **4,096 seeded parser mutations** run locally. The public APK replay
checks the original app flows and certifies one unchanged CLI SHA-256. Release
packaging extracts the archive into a clean directory and checks Counter,
navigation/Back, UTF-8 preferences and original Notepad save/restart.

```sh
# CI runs on your machine. GitHub Actions stays disabled.
sh tools/ci.sh
sh tools/fetch-kascalc.sh                 # Earlier regression fixture
sh tools/fetch-simple-calculator.sh
sh tools/fetch-notepad.sh
sh tools/fetch-swpieview.sh
python3 tools/compatibility.py
python3 tools/package-macos.py
```

[Evidence catalog](compatibility/catalog.json) · [Verification record](docs/verification.md) ·
[Changelog](CHANGELOG.md)

<details>
<summary><strong>🔧 Rebuild fixtures or a development app bundle</strong></summary>

```sh
python3 tools/build-fixtures.py --sdk "$ANDROID_SDK_ROOT"
sh tools/macos-app.sh
```

SDK tools compile fixtures only. The app bundle is unsigned and intended for
local development.

</details>

## 🗺️ On the road to 50%

The **20% milestone** demonstrated an unmodified APK rendering, accepting input,
executing its own logic and updating native UI. Everyday-app workflows now add
multiple screens, persistent notes, folders, images and scheduled callbacks.

**50% remains the active target.** These labels describe project milestones,
not measured Android API coverage. Each step needs a working app flow and a
clear compatibility boundary. [Follow the roadmap](docs/roadmap.md).

## 🔐 Bring trusted APKs

DROIDLESS is an experimental runtime, not an audited security sandbox.
Package storage is confined to the host-selected app root; external storage is
a package-isolated virtual directory. Granted document access is bounded and
read-only. General file access, networking and native-library/process APIs
remain unavailable. [Security boundaries](docs/security.md).

---

<div align="center">

<img src="docs/assets/droid.svg" alt="DROIDLESS robot explorer" width="84">

**Built in Rust. A little stubborn by design. 🤖**

Apache-2.0 · Third-party artifacts retain their upstream licenses.

[Website](https://othmaneblial.github.io/droidless/) · [Notebook](https://othmaneblial.github.io/droidless/docs.html) · [Release](https://github.com/OthmaneBlial/droidless/releases/tag/v0.3.0)

</div>
