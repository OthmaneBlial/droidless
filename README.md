<a href="https://othmaneblial.github.io/droidless/play/"><img src="docs/assets/cover.png" width="100%" alt="Droidless · One APK, two screens. The original Simple Calculator displays 12 in AppKit and Chrome."></a>

<p align="center">
  <strong><a href="https://othmaneblial.github.io/droidless/play/">▶ &nbsp;Try it in Chrome</a></strong>
  &nbsp;&nbsp; · &nbsp;&nbsp; <a href="#run-on-macos">Run on macOS</a>
  &nbsp;&nbsp; · &nbsp;&nbsp; <a href="https://othmaneblial.github.io/droidless/apps.html">Tested APKs</a>
  &nbsp;&nbsp; · &nbsp;&nbsp; <a href="benchmarks/README.md">Benchmarks</a>
  &nbsp;&nbsp; · &nbsp;&nbsp; <a href="https://othmaneblial.github.io/droidless/">Website ↗</a>
</p>

**Run real Android APKs on macOS and in your browser.** Droidless is an experimental Android compatibility runtime written in [Blood](runtime/). It reads the APK, interprets its DEX instructions and turns Android views into native AppKit controls or a web interface.

[**Open the player**](https://othmaneblial.github.io/droidless/play/) and press **Try Counter → Increment**. Type something and press **Copy input**. The app running in your tab is a [compiled Android fixture](examples/counter/). Switch on tracing and restart to see the exact method behind each click.

## Run on macOS

Use an Apple Silicon Mac with Xcode Command Line Tools and [Blood 0.0.27](https://github.com/anomalyco/blood/releases/tag/v0.0.27). No Android SDK or emulator is required.

```sh
git clone https://github.com/OthmaneBlial/droidless.git
cd droidless
sh tools/build.sh
target/blood/droidless run fixtures/generated/counter.apk
```

For a local app bundle, run `sh tools/macos-app.sh` with Python 3.12+ and open `artifacts/DROIDLESS.app`. Choose a trusted APK in the file picker. Press **Escape** for Android Back. The bundle is signed ad hoc and has no Apple notarization. [Build and verify a release archive](docs/build.md).

### Put the same APK on both screens

```sh
sh tools/fetch-simple-calculator.sh
target/blood/droidless run artifacts/apks/SimpleCalculator.apk
```

Drop that same file into the [browser player](https://othmaneblial.github.io/droidless/play/). Both hosts run the original button handlers. Your APK stays on your device.

| Press | Watch the display | DEX instructions¹ |
|:--|:--|--:|
| `7` `+` `5` `=` | 7 → blank → 5 → **12** | 381 |
| `8` `x` `8` `=` | 8 → blank → 8 → **64** | 381 |
| `9` `/` `3` `=` | 9 → blank → 3 → **3** | 387 |

¹ From a fresh launch, including startup. [All eight recorded paths](compatibility/simple-calculator.json) match the reference at every display change and across the full instruction traces.

## Which APKs work?

[Browse the searchable catalog](https://othmaneblial.github.io/droidless/apps.html) for upstream APKs, exact versions, checksums and the first missing Android API in each blocked path.

| App | Verified interaction | macOS | Chrome |
|:--|:--|:--:|:--:|
| [Simple Calculator](tools/fetch-simple-calculator.sh) | Arithmetic, decimals and clear | ✓ | ✓ |
| [KasCalc](tools/fetch-kascalc.sh) | Square root of 9 | ✓ | ✓ |
| [Notepad](tools/fetch-notepad.sh) | Write, reopen, back up and restore a note | ✓ | ✓ |
| [SwpieView](tools/fetch-swpieview.sh) | Choose a folder, open an image and go back | ✓ | ✓ |
| [Holo Counter, Bad Pixel Detector and Simple Chess Clock](compatibility/README.md) | Reset a count, swipe through colors, switch and pause clocks | ✓ | ✓ |
| [ND Filter, Page and Bodha Converter](compatibility/README.md) | Recalculate exposure, change the note font, convert 255 to ff | ✓ | ✓ |
| [Charmap and Cowsay](compatibility/README.md) | Compose Ωβ, change an ASCII balloon and expression | ✓ | ✓ |
| [Tallyphant and DieDroid](compatibility/README.md) | Change a saved count, choose a die and roll it | ✓ | ✓ |
| [Timesheet and MoneyBalance](compatibility/README.md) | Start and stop a task, split two expenses totaling $36.50 | ✓ | ✓ |
| [Shopt](compatibility/README.md) | Price an item, tag it and check it off a shopping list | ✓ | ✓ |
| [Rule of Three](compatibility/README.md) | Price 5 kg at 6 USD per 2 kg and get 15.00 USD | ✓ | ✓ |
| [Bander Notepad and Trolly](compatibility/README.md) | Reopen a saved note, check out Milk and find it again through autocomplete | ✓ | ✓ |
| [Diary and Hayago](compatibility/README.md) | Reopen a leap day entry, pause two clocks and reset them | ✓ | ✓ |
| [Shopping List Calculator](compatibility/README.md) | Check off two items at $3.25 each and reopen at $6.50 | ✓ | ✓ |
| [Counter](examples/counter/) · fixture | Increment and copy an edited string | ✓ | ✓ |

Compatibility is per interaction. Use trusted APKs. Droidless implements a small subset of Android and does not provide an Android security sandbox. [Check the version, evidence and first blocker for each app →](compatibility/README.md)

## Follow a click

1. **Open the archive.** Blood reads [ZIP entries](runtime/src/archive.blood), the [manifest](runtime/src/manifest.blood), [resources](runtime/src/resources.blood) and [DEX files](runtime/src/dex.blood).
2. **Launch the activity.** The [interpreter](runtime/src/interpreter.blood) runs the app's methods. Calls into the [Android framework](runtime/src/framework.blood) create a tree of views and listeners.
3. **Dispatch the event.** [AppKit](runtime/native/host.m) or the [browser](web/app.js) sends a control handle back to the [same Blood session](runtime/src/session.blood). The app's callback changes guest state and the host draws the next frame.

<details>
<summary><strong>Inspect an APK and replay a click without a window</strong></summary>

```sh
target/blood/droidless inspect fixtures/generated/counter.apk
target/blood/droidless run --headless --ephemeral fixtures/generated/counter.apk --click Increment
python3 tools/check-calculator.py --binary target/blood/droidless
```

Use `--trace-bytecode` to print the method, program counter and instruction word on stderr. The headless view tree goes to stdout.

</details>

<details>
<summary><strong>Build the WebAssembly player locally</strong></summary>

The web build needs Blood, a WebAssembly linker and Python 3 to serve static files. On macOS, if Blood cannot find `wasm-ld`, point `BLOOD_WASM_LD` at its absolute path.

```sh
sh tools/build-web.sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory target/web
```

Open [localhost:8765](http://127.0.0.1:8765/). The server exposes the player and Counter. Files chosen through the picker are read directly by the browser.

</details>

## Benchmarks

The [historical Rust reference](benchmarks/rust-reference.md) is pinned at [`cf809ff`](https://github.com/OthmaneBlial/droidless/tree/cf809ff87f694e3a598e749faff1e103109adf25). The earlier 206 ms AppKit result measured a different runtime. [Reproduction and scope →](benchmarks/README.md)

## Help another APK run

A small, repeatable failure is useful. [Report an incompatible APK](https://github.com/OthmaneBlial/droidless/issues/new/choose) with its public source, version, exact steps and first error. Please leave private files and personal data out of reports.

For a code change, add a focused test, run [local CI](docs/build.md#local-checks) with `sh tools/ci.sh` and replay the affected APK. [Apache 2.0](LICENSE) · [Changelog](CHANGELOG.md)
