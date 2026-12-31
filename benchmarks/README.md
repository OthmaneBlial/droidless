# Benchmark Droidless

Measured on **31 December 2026** on an Apple M2 with 16 GiB, macOS 26.6 (25G72), arm64. [Blood build `e2821dc`](https://github.com/OthmaneBlial/droidless/tree/e2821dc3822f3163208255273ffa8afe7f3a5462) used Blood 0.0.27 (`fcb6d629`) and Apple Clang 21.0.0. The [historical build](rust-reference.md#prepare-the-historical-executable-for-paired-appkit-runs) used Rust 1.95.0 at [`cf809ff`](https://github.com/OthmaneBlial/droidless/tree/cf809ff87f694e3a598e749faff1e103109adf25) with the documented background-window patch. Python 3.15.3 and Node 26.15.1 drove the tests.

Each cell gives the **median (Q1–Q3)** of 11 rounds after one warm-up. Wall times are in milliseconds. Use the [native samples](native.json) and [Chrome samples](web.json) for individual timings, digests and unrounded values.

## Native release results

| AppKit path | Engine | First frame, ms | All actions, ms | Peak RSS, MiB | Largest peak, MiB |
|:--|:--|--:|--:|--:|--:|
| Simple Calculator · 37 presses | Rust | 206.0 (205.7–206.2) | 88.8 (88.4–89.2) | 84.5 (84.4–84.5) | 84.5 |
| Simple Calculator · 37 presses | Blood | 194.1 (193.7–194.6) | 94.0 (93.9–94.5) | 86.5 (86.4–86.5) | 86.5 |
| KasCalc · 9 then √ | Rust | 217.6 (216.6–220.4) | 9.9 (9.8–10.0) | 86.5 (86.5–86.5) | 86.6 |
| KasCalc · 9 then √ | Blood | 209.2 (207.2–210.6) | 8.4 (8.4–8.5) | 87.8 (87.8–87.9) | 87.9 |
| Notepad · open editor | Rust | 1,065.2 (1,064.5–1,066.2) | 455.9 (455.4–456.1) | 105.4 (105.3–105.4) | 105.5 |
| Notepad · open editor | Blood | 220.7 (219.5–221.0) | 24.5 (24.5–24.7) | 111.1 (111.0–111.2) | 111.2 |

The native CLI binaries were 7,311,238 bytes (Blood) and 6,450,064 bytes (Rust). These are standalone release executables before application packaging.

| Headless Notepad | Save, ms | Fresh process reopen, ms | Peak RSS, MiB |
|:--|--:|--:|--:|
| Rust | 2,289.4 (2,288.4–2,298.9) | 1,002.6 (1,000.0–1,004.5) | 34.2 (34.2–34.2) |
| Blood | 72.2 (71.9–72.3) | 48.4 (48.3–48.6) | 35.4 (35.4–35.4) |

## Chrome release results

Google Chrome 159.0.8154.113 in headless mode, Playwright Core 1.66.1, same Mac, local HTTP. The standalone WASM module was **8,077,297 bytes** before compression. The first frame includes the full path from file selection. The phases below are measured separately inside the worker. Their medians do not sum to the end-to-end median.

| Phase, ms | Simple Calculator | KasCalc | Notepad |
|:--|--:|--:|--:|
| Fetch WASM | 17.0 (16.9–17.1) | 17.0 (16.9–17.1) | 17.0 (16.9–17.1) |
| Compile WASM | 9.6 (9.5–9.6) | 9.6 (9.6–9.6) | 9.6 (9.6–9.7) |
| Instantiate | 0.2 (0.2–0.3) | 0.2 (0.2–0.3) | 0.2 (0.2–0.3) |
| Read APK | 0.3 (0.3–0.4) | 0.5 (0.5–0.6) | 1.1 (1.0–1.1) |
| Parse APK | 8.6 (8.6–8.6) | 12.8 (12.7–12.8) | 50.8 (50.6–51.0) |
| Start activity | 20.0 (19.9–20.3) | 20.9 (20.4–21.5) | 120.6 (119.7–123.5) |
| First frame | 77.1 (76.7–77.9) | 78.0 (77.6–79.3) | 228.2 (227.9–228.4) |
| Actions | 191.8 (191.2–193.1) | 96.3 (95.5–97.5) | 48.2 (48.0–48.3) |

The first Chrome run took 94.7, 91.7 and 268.7 ms respectively. The warm-up AppKit rounds measured 196.6, 210.7 and 223.5 ms with Blood. Each native launch starts a new process. No OS file cache was flushed, so these first observations do not establish cold-boot latency. Loopback HTTP does not measure GitHub Pages network time.

## Reproduce the native run

From a clean checkout with the [build prerequisites](../docs/build.md), run

```sh
sh tools/build.sh
sh tools/fetch-simple-calculator.sh
sh tools/fetch-kascalc.sh
sh tools/fetch-notepad.sh
python3 tools/bench-calculator.py
```

The [historical reference](rust-reference.md#prepare-the-historical-executable-for-paired-appkit-runs) is optional. Pass its background-enabled executable with `--reference PATH` for paired runs on the same Mac. The script alternates order and rejects mismatched APKs, missing controls and unexpected outputs. All runs start in separate processes with the same window size and input for a given case. Simple Calculator uses 192 × 400. KasCalc and Notepad use 390 × 844.

- The driver times its constructor through the first AppKit display flush. Windows are ordered behind other windows with zero opacity. This checks that the expected controls exist and are ready for actions. The desktop compositor and physical input latency are outside the measurement.
- Action time covers NSButton target dispatch, guest updates and the next display flush. Simple Calculator uses eight fresh launches per round. Each round reports the median first frame, the sum of all 37 actions and the largest process peak. KasCalc presses `9` and `√`. Notepad presses `＋` and must present both editors.
- The separate headless Notepad row writes title `Café` and body `Body` and goes Back. The next process reopens the same database. Both outputs must show both values exactly once. Durations include process creation, output and exit. Each round uses an empty temporary data root.
- `/usr/bin/time -l` measures peak RSS in bytes, converted to MiB. The output in `artifacts/native.json` includes the first warm-up, 11 measured rounds and inclusive quartiles. The warm-up includes the first launch of the series. These runs do not flush the operating system file cache.

## Reproduce the Chrome run

[Serve the site and set up Playwright Core](../docs/build.md#webassembly-and-chrome), then run

```sh
node tools/check-web.cjs --benchmark
```

The player uses a 390 × 620 guest viewport. The default player address is `http://127.0.0.1:8765/`. Set `DROIDLESS_URL=http://127.0.0.1:8766/play/` for the whole site. The driver uses installed Chrome. Each app opens in a fresh worker in the same profile, with tracing and persistence off. The first frame runs from local selection to two animation frame callbacks after the controls are drawn. Module fetch, compilation, instantiation, APK file read, parse and activity launch are measured inside the worker. Total time also includes worker startup, messaging and rendering. Click time starts inside the browser's click listener and ends after the updated frame. It includes refresh scheduling. These timings have a different boundary from AppKit.

`artifacts/web.json` contains 11 measured samples after one warm-up per APK, a digest of the served module and its uncompressed byte count. Browser and OS caches may be warm. The calculator path here is `7+5=`. The other two paths use the same buttons as AppKit.

[Blood profiling and optimizations](profiling.md) covers view storage, allocation pressure, DEX class lookup and AppKit bitmap reuse.

## Historical measurements

The [earlier calculator report](macos-arm64-blood.json) used a shared Rust framework and a small bytecode experiment. The [first headless measurements](macos-arm64-initial.json) predate the current host. See the [pinned release](rust-reference.md) for reproduction.
