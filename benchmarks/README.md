# Benchmark Droidless

Build the release with `sh tools/build.sh`, fetch Simple Calculator, KasCalc and Notepad using the [build guide](../docs/build.md) and run

```sh
python3 tools/bench-calculator.py
```

The [historical reference](rust-reference.md#prepare-the-historical-executable-for-paired-appkit-runs) is optional. Pass its background-enabled executable with `--reference PATH` for paired runs on the same Mac. The script alternates order and rejects mismatched APKs, missing controls and unexpected outputs. All runs start in separate processes with the same window size and input for a given case.

- The driver times its constructor through the first AppKit display flush. Windows are ordered behind other windows with zero opacity. This checks that the expected controls exist and are ready for actions. The desktop compositor and physical input latency are outside the measurement.
- Action time covers NSButton target dispatch, guest updates and the next display flush. Simple Calculator uses eight fresh launches per round. Each round reports the median first frame, the sum of all 37 actions and the largest process peak. KasCalc presses `9` and `√`. Notepad presses `＋` and must present both editors.
- The separate headless Notepad row writes title `Café` and body `Body` and goes Back. The next process reopens the same database. Both outputs must show both values exactly once. Durations include process creation, output and exit. Each round uses an empty temporary data root.
- `/usr/bin/time -l` measures peak RSS in bytes, converted to MiB. The output in `artifacts/native.json` includes the first warm-up, 11 measured rounds and inclusive quartiles. The warm-up includes the first launch of the series. These runs do not flush the operating system file cache.

## Chrome

[Serve the site and set up Playwright Core](../docs/build.md#webassembly-and-chrome), then run

```sh
node tools/check-web.cjs --benchmark
```

The default player address is `http://127.0.0.1:8765/`. Set `DROIDLESS_URL=http://127.0.0.1:8766/play/` for the whole site. The driver uses installed Chrome. Each app opens in a fresh worker in the same profile, with tracing and persistence off. The first frame runs from local selection to two animation frame callbacks after the controls are drawn. Module fetch, compilation, instantiation, APK file read, parse and activity launch are measured inside the worker. Total time also includes worker startup, messaging and rendering. Click time starts inside the browser's click listener and ends after the updated frame. It includes refresh scheduling. These timings have a different boundary from AppKit.

`artifacts/web.json` contains 11 measured samples after one warm-up per APK, a digest of the served module and its uncompressed byte count. Browser and OS caches may be warm. The calculator path here is `7+5=`. The other two paths use the same buttons as AppKit.

[Blood profiling and optimizations](profiling.md) covers view storage, allocation pressure and DEX class lookup.

## Historical measurements

The [earlier calculator report](macos-arm64-blood.json) used a shared Rust framework and a small bytecode experiment. The [first headless measurements](macos-arm64-initial.json) predate the current host. See the [pinned release](rust-reference.md) for reproduction.
