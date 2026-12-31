# Build Droidless on Apple Silicon

Use an arm64 macOS terminal with Xcode Command Line Tools. Install [Blood 0.0.27](https://github.com/anomalyco/blood/releases/tag/v0.0.27) and add `blood` to your PATH. The [manifest](../runtime/package.blood) pins the toolchain. The [lockfile](../runtime/package.lock) fixes the source revision and content digest of the Blood XML, regex, decimal and SQLite packages. The scripts run `blood pkg fetch` before frozen builds. Allow network access for the first fetch. From `runtime/`, run that command once before invoking the compiler directly with `--frozen`.

```sh
blood --version
sh tools/build.sh
target/blood/droidless --version
target/blood/droidless run --ephemeral fixtures/generated/counter.apk
```

Press **Increment** and check for **1**. The build produces a standalone native executable. You can run it from another directory with an absolute APK path. The default CLI and app bundle share `~/Library/Application Support/DROIDLESS/apps/<package>`. Use `--ephemeral` to discard data on exit or `--data-dir DIR` for a separate root.

## App bundle and release archive

Use Python 3.12 or later for packaging. From the repository root, run

```sh
sh tools/macos-app.sh
codesign --verify --strict artifacts/DROIDLESS.app
open artifacts/DROIDLESS.app
```

The app opens a local APK picker. On a load or callback failure, the alert shows the APK path and diagnostic. Select **Choose Another APK** to retry in a fresh session or **Close** to quit. You can copy the app to `~/Applications`. To supply a path directly, run `artifacts/DROIDLESS.app/Contents/MacOS/DROIDLESS run fixtures/generated/counter.apk`. Escape goes back. Use the Options menu for guest menu items. Run only trusted APKs. Package names select storage and the runtime has no Android security sandbox.

To build the archive, fetch the [four public replay inputs](../compatibility/README.md) first.

```sh
python3 tools/catalog.py SimpleCalculator KasCalc notepad-v1.0.0 swpieview-1.3.2
python3 tools/package-macos.py
(cd artifacts/releases && shasum -a 256 -c SHA256SUMS)
```

The downloader verifies SHA-256 before writing and keeps existing files intact on mismatch. The packager checks the executable against the full public replay receipt, running the replay again if necessary. It assembles the CLI, app bundle, authored examples, license, fetch helpers and a `RELEASE.json` with the source commit and hashes. The archive excludes third-party APKs. The consumer check extracts the archive into a fresh directory, verifies the signature and both executable digests, drives native controls, checks an invalid APK and reopens saved data in another process.

The CLI has a linker ad hoc signature. The bundle is signed locally with `codesign --sign -`. Neither is signed with an Apple Developer ID or notarized. Gatekeeper can block downloaded copies. These commands create local files under `artifacts/` and do not publish a release.

## Local checks

Use Python 3.12+, Node.js 22+ and a recent `wasm-ld` (tested with LLD 23.1.8). If needed, export `BLOOD_WASM_LD` with the linker's absolute path. Homebrew's `/opt/homebrew/opt/lld/bin/wasm-ld` is detected automatically.

```sh
sh tools/ci.sh
```

This runs Blood checks, lint, release tests including 4,096 deterministic mutations, fixture replays, storage checks, AppKit tests, a WebAssembly build and direct module and site checks. The native driver uses transparent background windows and posts input to its own process. When the Mac is locked, it uses control actions and the field editor. The compiled APKs in `fixtures/generated/` are sufficient. An Android SDK is needed only to regenerate them.

To repeat the [public APK checks](../compatibility/README.md) after fetching the four inputs above, run

```sh
python3 tools/check-calculator.py
python3 tools/check-contract.py
python3 tools/compatibility.py
python3 tools/check-native.py
python3 tools/catalog.py
python3 tools/check-contract.py --corpus
python3 tools/check-native.py --corpus
```

## WebAssembly and Chrome

Use Google Chrome and the same Blood compiler. The player runs inside a worker and needs a local HTTP server.

```sh
sh tools/build-site.sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory target/site
```

Open [the player](http://127.0.0.1:8766/play/) or [the narrated demo](http://127.0.0.1:8766/#demo). The film uses captures of automated AppKit actions and Chrome clicks, with an illustrated pointer and edited timing. The English narration uses ElevenLabs. Use the player’s subtitle menu to choose English or French. For offline playback, save the [English captions](../site/assets/droidless.en.vtt) or [French subtitles](../site/assets/droidless.fr.vtt) alongside the MP4.

For automated tests, leave the server running, then use a second terminal in the repository with the public test files in place.

```sh
npm install --prefix artifacts/browser --no-save --ignore-scripts playwright-core@1.66.1
export NODE_PATH="$PWD/artifacts/browser/node_modules"
export DROIDLESS_URL=http://127.0.0.1:8766/play/
node tools/check-site.cjs
node tools/check-web.cjs
node tools/check-web.cjs --corpus
```

The tests launch the installed Google Chrome in a separate headless process. Browser storage is opt-in. Enable it before opening Notepad, save a note via Back, reload, enable storage again and choose the same file. Data belongs to the browser profile and origin, including the port.
