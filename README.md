<a href="https://othmaneblial.github.io/droidless/play/"><img src="docs/assets/cover.png" width="100%" alt="Droidless · One APK, two screens. The original Simple Calculator displays 12 in AppKit and Chrome."></a>

<p align="center">
  <strong><a href="https://othmaneblial.github.io/droidless/play/">Try&nbsp;it&nbsp;in&nbsp;Chrome&nbsp;↗</a></strong>
  &nbsp;&nbsp;&nbsp; <a href="https://othmaneblial.github.io/droidless/#demo">▶&nbsp;Watch&nbsp;demo&nbsp;(1:16)</a>
  &nbsp;&nbsp;&nbsp; <a href="#run-on-macos">Run&nbsp;on&nbsp;macOS</a>
  &nbsp;&nbsp;&nbsp; <a href="https://othmaneblial.github.io/droidless/apps.html">Tested&nbsp;APKs</a>
  &nbsp;&nbsp;&nbsp; <a href="benchmarks/README.md">Benchmarks</a>
</p>

**Run real Android APKs on macOS and in your browser.** Droidless is an experimental Android compatibility runtime written in [Blood](runtime/). It reads the APK, interprets its DEX instructions and turns Android views into native AppKit controls or a web interface. [33 public APKs](compatibility/README.md) passed multi-step tests on both hosts.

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

**33 of 43 public APKs** completed a multi-step test on all three targets. Two more reached a screen. Eight stopped at a [reproducible error](compatibility/README.md#other-public-apks). The twelve fixture apps, including [Counter in three DEX files](docs/verification.md#follow-calls-across-dex-files), are counted separately.

| Try this app | Verified interaction | Headless | AppKit | Chrome |
|:--|:--|:--:|:--:|:--:|
| [Simple Calculator](tools/fetch-simple-calculator.sh) | Follow the same 37 key presses and DEX instructions | ✓ | ✓ | ✓ |
| [Notepad](tools/fetch-notepad.sh) | Save a note, restart, back it up and restore it | ✓ | ✓ | ✓ |
| [SwpieView](tools/fetch-swpieview.sh) | Choose a folder, open an image, swipe and go back | ✓ | ✓ | ✓ |
| [Mathdroid](compatibility/README.md) | Enter `7 + 5 × 3`, check 22 and find it in history | ✓ | ✓ | ✓ |
| [KanaDrill](compatibility/README.md) | Pick linear order, train on あ → い → う and reopen | ✓ | ✓ | ✓ |
| [Budget](compatibility/README.md) | Add a Travel envelope and open it after a restart | ✓ | ✓ | ✓ |
| [Scribbler](runtime/src/canvas.blood) | Open its notification, draw two crossing strokes and press Back | ✓ | ✓ | ✓ |
| [Pomodoro](docs/verification.md#work-through-a-full-timer) | Finish a work interval, acknowledge the alarm and take a break | ✓ | ✓ | ✓ |

[**All 43 APKs and test steps →**](https://othmaneblial.github.io/droidless/apps.html) &nbsp; · &nbsp; [Versions, sources and checksums](compatibility/catalog.json)

Each result applies to the path shown. For example, Scribbler draws inside the Droidless window. It cannot draw over other apps. Use trusted APKs and test data. Droidless has no Android security sandbox. In Chrome, persistence is off by default. Enabling it shares local data between APKs with the same package name.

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

Both release builds ran on the same Apple M2 with 16 GiB and macOS 26.6. The [Rust reference](benchmarks/rust-reference.md) is pinned at [`cf809ff`](https://github.com/OthmaneBlial/droidless/tree/cf809ff87f694e3a598e749faff1e103109adf25). These are new medians from 11 paired rounds after warm-up, with AppKit windows drawn in the background.

| AppKit path | Engine | First frame (ms) | Actions (ms) | Peak RSS (MiB) |
|:--|:--|--:|--:|--:|
| Simple Calculator · 37 presses | Rust | 206.0 | 88.8 | 84.5 |
| Simple Calculator · 37 presses | Blood | 194.1 | 94.0 | 86.5 |
| KasCalc · 9 then √ | Rust | 217.6 | 9.9 | 86.5 |
| KasCalc · 9 then √ | Blood | 209.2 | 8.4 | 87.8 |
| Notepad · open editor | Rust | 1,065.2 | 455.9 | 105.4 |
| Notepad · open editor | Blood | 220.7 | 24.5 | 111.1 |

Blood opened the Notepad editor in 24.5 ms after the button press. The 37 calculator actions took 5.2 ms longer than the reference. The [bitmap reuse profile](benchmarks/profiling.md#appkit-bitmap-reuse) shows how caching the key backgrounds reduced work on each redraw.

In **Chrome 159**, the 8,077,297-byte WASM module produced the first calculator screen in **77.1 ms** on localhost. That interval starts at file selection and includes worker startup. The four clicks for `7 + 5 =` took 191.8 ms including frame scheduling.

[**See all timings, quartiles and commands →**](benchmarks/README.md)

## Help another APK run

A small, repeatable failure is useful. [Report an incompatible APK](https://github.com/OthmaneBlial/droidless/issues/new/choose) with its public source, version, exact steps and first error. Please leave private files and personal data out of reports.

For a code change, add a focused test, run [local CI](docs/build.md#local-checks) with `sh tools/ci.sh` and replay the affected APK. [Apache 2.0](LICENSE) · [Changelog](CHANGELOG.md)
