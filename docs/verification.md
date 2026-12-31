# What the tests prove

The [build guide](build.md) contains the setup and commands. The [public matrix](../compatibility/README.md) separates interactive results, static screens and failures. The same source release and SHA-256 are used in each host test. Release binaries exclude third-party APKs.

## Quick checks

```sh
sh tools/ci.sh
```

The [local script](../tools/ci.sh) checks frozen Blood sources and release tests, runs the authored APKs and native checks, builds the site and verifies WebAssembly exports and imports. No external Android app is needed for this command. Initial Blood dependency fetching may require the network.

| Evidence | Assertion | Boundary |
|:--|:--|:--|
| [Blood tests](../runtime/src/vm_tests.blood) | Guest state, values, callbacks, failures, lifetime and collection | Internal runtime behavior |
| [Format tests](../runtime/src/formats_tests.blood) | Bounded decoding, truncations and deterministic input mutations | No guarantee against all malformed files |
| [Headless contracts](../tools/check-contract.py) | Short input sequences and visible labels, image counts or exact failures | No host controls |
| [Calculator](../tools/check-calculator.py) | Button IDs, active listeners, display after every click, total trace length and SHA-256 | Eight recorded paths |
| [Full replay](../tools/compatibility.py) | Public calculators, Notepad database contents, backup bytes, restart, gallery images, gestures and limits | Scripted CLI actions and virtual time |
| [Storage](../tools/check-storage.py) | Isolation, UTF-8, invalid data preservation, symlinks, hard links and folder grants | Temporary directories |
| [AppKit](../tools/check-native.py) | Actual native controls, field editing, window events, dialogs and screen state | Automated Mac tests |
| [WASM module](../tools/check-engine.mjs) | Single platform import, standalone load, callback and restart | Node, without the DOM |
| [Chrome](../tools/check-web.cjs) | File selection, input, clicks, gestures, reload, image bytes, DEX traces and recovery | Installed Chrome driven by Playwright |
| [Site](../tools/check-site.cjs) | Player, embedded sample, guide and catalog at four widths, plus video seeking and synchronized English and French text tracks | Separate from Android behavior |
| [Archive](../tools/package-macos.py) | Signed app, executable hashes and extracted CLI in a new directory | Local build, without notarization |

## Compare one trace

```sh
sh tools/fetch-simple-calculator.sh
python3 tools/check-calculator.py
```

The [recorded calculator states](../compatibility/simple-calculator.json) include an initial display and the exact keys and trace hashes. Each prefix is replayed from launch. For `7+5=`, expect **7 → empty → 5 → 12**. Use `--trace-bytecode` to capture a failing prefix. Compare the first differing line. The address identifies the method and offset in DEX code units. For a larger app, try `--trace-lifecycle` or `--trace-framework` first.

## Cross-host coverage

The [twelve fixture apps](../fixtures/generated/) cover targeted contracts. Counter ships in both single-DEX and three-DEX layouts. The [public APK catalog](../compatibility/catalog.json) has separate records for downloaded applications. The original four have dedicated replay scripts. Additional releases use the same ordered actions, expected states and callback descriptors in all three hosts. A blocker is tested by matching its first error and, when available, the nearest DEX location. Reproducing a blocker counts as a diagnostic check only.

The native tests create background windows with their own event queue. A locked Mac uses programmatic control actions and the field editor. Folder grants and some setup steps can be supplied before showing the window. No physical input or approval of a system file dialog is implied. Chrome runs headless by default, using browser pointer and keyboard events. The tests use a fresh browser context with opt-in package storage for restart cases.

### Follow calls across DEX files

[Counter in three modules](../fixtures/generated/counter-multidex.apk) puts the launcher in `classes3.dex`, its button listeners in `classes2.dex` and the recursive frame and exception checks in `classes.dex`. ZIP order is reversed. All three hosts follow the sequence **0 → 1 → 2 → 1** and check the same 252-instruction [trace digest](../compatibility/catalog.json) as the pinned reference. The Blood test also exercises interface dispatch across modules.

```sh
target/blood/droidless dex fixtures/generated/counter-multidex.apk
python3 tools/check-contract.py counter-multidex
python3 tools/check-native.py --fixtures-only
```

The standard Chrome run checks the same trace after opening the single-DEX sample. Only regeneration requires a JDK and Android SDK. The checked-in files were built with JDK 17, Build Tools 37.0.0 and `python3 tools/build-fixtures.py --app counter`. A different D8 build may change the instruction words.

### Work through a full timer

The default Pomodoro path starts and cancels a focus session twice. The headless check also jumps the virtual clock through work and rest, asserts both alert screens and checks that the original receiver and button listeners ran. The two optional host runs below each wait about 30 minutes on a real clock. Start the local player server first, as described in the [build guide](build.md).

```sh
python3 tools/catalog.py Pomodoro
python3 tools/check-contract.py --corpus Pomodoro
python3 tools/check-native.py --long-timers
node tools/check-web.cjs --long-timers
```

The [78af686 build](https://github.com/OthmaneBlial/droidless/commit/78af68656367e0956bd068d873f185e59842c39a) passed both real-time runs on 31 December 2026. AppKit took 30 min 10 s with programmatic control actions in a locked session. Headless Chrome took 30 min 13 s. Each run includes startup and waits of 1,503 and 303 seconds. Both displayed `Working` → `Your tomato is up!` → `Break` → `Break is over` → `0:0`. Keep the app open during this test. Timers are scoped to a running session.

## Differences from the historical reference

- The [pinned baseline](../benchmarks/rust-reference.md) records the pre-migration commands and results. Its [verification history](https://github.com/OthmaneBlial/droidless/blob/cf809ff87f694e3a598e749faff1e103109adf25/docs/verification.md) applies to that checkout.
- The previous runtime explicitly disabled the support RecyclerView item animator during measurement. Blood keeps the app's animator. The [Counter layout contract](../examples/counter/TextLayoutContract.java) guards against clearing it. The Notepad replay advances the guest animation clock before checking that outgoing rows have disappeared.
- Blood now invokes `onPostCreate` after the first `onStart`. SwpieView 1.3.2 uses that callback to schedule its own fullscreen transition. The [headless replay](../tools/compatibility.py) requires visible controls at 99 ms and hidden controls at 100 ms. The first confirmed tap now restores the controls and the second hides them. The original tap sequence started with visible controls. KanaDrill also creates its settings from this callback.
- The current [reflection tests](reflection.md) cover selected primitive constructor arguments and declared field access. These contracts remain limited to the supported signatures.

For timing boundaries, warm-up, sample counts and dispersion, see [benchmarks](../benchmarks/README.md).
