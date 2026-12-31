# Benchmark Droidless

Measured on **31 December 2026** on an Apple M2 with 16 GiB, macOS 26.6 (25G72), arm64. [Blood build `81e6b9b`](https://github.com/OthmaneBlial/droidless/tree/81e6b9b6a9b61e689b28501dda15571a08f08fcc) used Blood 0.0.27 (`fcb6d629`) and Apple Clang 21.0.0. The [historical build](rust-reference.md#prepare-the-historical-executable-for-paired-appkit-runs) used Rust 1.95.0 at [`cf809ff`](https://github.com/OthmaneBlial/droidless/tree/cf809ff87f694e3a598e749faff1e103109adf25) with the documented background-window patch. Python 3.15.3 and Node 26.15.1 drove the tests.

Each cell gives the **median (Q1–Q3)** of 11 rounds after one warm-up. Wall times are in milliseconds. Use the [native samples](native.json) and [Chrome samples](web.json) for individual timings, digests and unrounded values.

## Native release results

| AppKit path | Engine | First frame, ms | All actions, ms | Peak RSS, MiB | Largest peak, MiB |
|:--|:--|--:|--:|--:|--:|
| Simple Calculator · 37 presses | Rust | 206.0 (205.4–206.3) | 88.8 (88.3–89.0) | 84.6 (84.5–84.6) | 84.7 |
| Simple Calculator · 37 presses | Blood | 193.9 (193.5–194.2) | 94.0 (93.4–94.3) | 86.5 (86.5–86.6) | 86.6 |
| KasCalc · 9 then √ | Rust | 218.0 (216.7–219.2) | 9.9 (9.9–9.9) | 86.7 (86.7–86.7) | 86.7 |
| KasCalc · 9 then √ | Blood | 208.1 (206.7–209.5) | 8.4 (8.4–8.4) | 88.0 (87.9–88.0) | 88.2 |
| Notepad · open editor | Rust | 1,064.9 (1,064.0–1,066.2) | 456.4 (455.6–456.5) | 105.5 (105.5–105.6) | 105.7 |
| Notepad · open editor | Blood | 222.9 (221.7–223.3) | 24.5 (24.1–24.7) | 111.4 (111.4–111.4) | 111.5 |

The native CLI binaries were 7,244,614 bytes (Blood) and 6,450,064 bytes (Rust). These are standalone release executables before application packaging.

| Headless Notepad | Save, ms | Fresh process reopen, ms | Peak RSS, MiB |
|:--|--:|--:|--:|
| Rust | 2,290.7 (2,288.2–2,298.8) | 1,001.7 (1,001.4–1,002.3) | 34.2 (34.1–34.2) |
| Blood | 72.2 (72.1–72.4) | 48.6 (48.5–48.7) | 35.4 (35.4–35.5) |

## Chrome release results

Google Chrome 159.0.8154.113 in headless mode, Playwright Core 1.66.1, same Mac, local HTTP. The standalone WASM module was **7,995,443 bytes** before compression. The first frame includes the full path from file selection. The phases below are measured separately inside the worker. Their medians do not sum to the end-to-end median.

| Phase, ms | Simple Calculator | KasCalc | Notepad |
|:--|--:|--:|--:|
| Fetch WASM | 16.9 (16.9–17.0) | 16.9 (16.9–17.1) | 16.9 (16.8–17.1) |
| Compile WASM | 9.6 (9.5–9.7) | 9.5 (9.4–9.5) | 9.6 (9.5–9.6) |
| Instantiate | 0.2 (0.2–0.3) | 0.2 (0.2–0.2) | 0.3 (0.2–0.3) |
| Read APK | 0.3 (0.3–0.4) | 0.6 (0.5–0.6) | 1.0 (1.0–1.0) |
| Parse APK | 8.6 (8.5–8.7) | 12.7 (12.7–12.8) | 50.6 (50.5–50.6) |
| Start activity | 19.9 (19.9–20.5) | 19.9 (19.9–21.1) | 120.2 (119.5–120.4) |
| First frame | 76.6 (76.0–77.0) | 77.5 (77.2–78.2) | 227.8 (226.2–228.7) |
| Actions | 192.1 (191.1–192.9) | 96.7 (96.5–97.2) | 48.3 (48.2–48.4) |

The first Chrome run took 95.6 ms, 90.6 ms and 266.0 ms respectively. The warm-up AppKit rounds measured 194.6, 208.1 and 225.1 ms with Blood. Each native launch starts a new process. No OS file cache was flushed, so these first observations do not establish cold-boot latency. Loopback HTTP does not measure GitHub Pages network time.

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

[Blood profiling and optimizations](profiling.md) covers view storage, allocation pressure DEX class lookup and AppKit bitmap reuse.

## Historical measurements

The [earlier calculator report](macos-arm64-blood.json) used a shared Rust framework and a small bytecode experiment. The [first headless measurements](macos-arm64-initial.json) predate the current host. See the [pinned release](rust-reference.md) for reproduction.
