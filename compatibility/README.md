# Which Android APKs work?

These results are for the Blood runtime. Each pass requires the interaction and its outcome. Parsing an APK alone earns no check mark. For download URLs, exact versions and SHA-256 values see the [catalog](catalog.json). Its older observations describe previous releases.

| Public APK | Path | Headless | AppKit | Chrome | First limitation |
|:--|:--|:--:|:--:|:--:|:--|
| [Simple Calculator 1.0](../tools/fetch-simple-calculator.sh) | [Eight scenarios](simple-calculator.json), 37 clicks | Pass | Pass | Pass | Layout and theme fidelity |
| [KasCalc 1.0](../tools/fetch-kascalc.sh) | 9 → √ → 3.0 | Pass | Pass | Pass | Menus untested |
| [Notepad 1.0.0](../tools/fetch-notepad.sh) | Add and reopen a note | Blocked | — | — | `FlowManager.a` calls `Class.forName` |
| [SwpieView 1.3.2](../tools/fetch-swpieview.sh) | Select folder → image → Back | Blocked | — | — | `ImageListView.<clinit>` calls `Class.desiredAssertionStatus` |

A dash means this path has no independent result on that target. The two calculators are upstream binaries. The [Counter sample](../examples/counter/) and [other fixtures](../fixtures/generated/) are maintained here and counted separately.

## Check the evidence

```sh
sh tools/build.sh
sh tools/fetch-simple-calculator.sh
sh tools/fetch-kascalc.sh
python3 tools/check-contract.py --binary target/blood/droidless SimpleCalculator KasCalc counter collections
python3 tools/check-calculator.py --binary target/blood/droidless
python3 tools/check-native.py --binary target/blood/droidless
```

The native driver posts mouse and keyboard events to AppKit's own event queue, including hit testing and field editing. It keeps test windows in the background. The browser check uses Google Chrome and compares each display and the SHA-256 of every complete calculator instruction trace.

```sh
sh tools/build-web.sh
npm install --prefix artifacts/browser --no-save playwright-core@1.66.1
python3 -m http.server 8765 --bind 127.0.0.1 --directory target/web
```

In a second terminal at the repository root run `NODE_PATH="$PWD/artifacts/browser/node_modules" node tools/check-web.cjs`. The default is background Chrome. To see the test, set `DROIDLESS_SHOW_BROWSER=1`.

[Report a new failure](https://github.com/OthmaneBlial/droidless/issues/new?template=incompatible-apk.md) · [Historical baseline](../benchmarks/rust-reference.md)
