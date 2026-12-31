# Changelog

## 0.4.0 · In development

[Run the player](https://othmaneblial.github.io/droidless/play/) · [Build on macOS](docs/build.md) · [Tested APKs](compatibility/README.md)

### Runtime

- Moved APK loading, binary XML, resources, DEX execution, guest objects, Android services and the CLI to one [Blood package](runtime/). The desktop and WebAssembly builds use the same event and view model.
- Replaced the calculator-specific browser demo with a local APK picker, background worker, keyboard input, Back, menus, dialogs and error recovery. Browser persistence is optional and per package.
- Verified 33 multi-step paths across 43 public APKs on the CLI, AppKit and Chrome. Two more APKs reached a screen. Eight have reproducible blockers in the [compatibility matrix](compatibility/README.md).
- Added real APK interactions across calculators, text editing, local files, images, menus, pickers and timers. Calculator tests compare every recorded display and complete instruction traces. Notepad tests verify restart, backup and restore. SwpieView checks use explicitly selected files.
- Added a bounded Canvas for custom views and bitmaps. Scribbler draws strokes from guest touch events. DroidWeight redraws its History graph when the date range changes.
- Reclaimed view storage when detached controls become unreachable. Simplified method, field and type lookup for common classes. AppKit reuses decoded images while controls display them. [Release measurements](benchmarks/README.md) and [profiling results](benchmarks/profiling.md)

### Developer tools and delivery

- Kept DEX locations in Mac error alerts. The picker can open another APK after a failure, and terminal launches still return an error status without prompting.
- Added local [Apple Silicon app packaging](docs/build.md#app-bundle-and-release-archive) with an APK picker and clean extraction checks. The bundle is ad hoc signed. There is no notarized release for this version.
- Replaced the former build with frozen Blood dependencies and [local checks](tools/ci.sh). The [historical reference](benchmarks/rust-reference.md) remains available by commit for comparison.
- Added a [76-second demo](https://othmaneblial.github.io/droidless/#demo) with English narration, English captions and French subtitles. Follow a click in Simple Calculator and reopen a saved note in Chrome.
- Checked a three-DEX Counter build against the reference trace. The launcher, recursion checks and click listeners run in separate modules.
- Added [cross-host replays](docs/verification.md), a [searchable compatibility catalog](https://othmaneblial.github.io/droidless/apps.html) and an [incompatible APK template](.github/ISSUE_TEMPLATE/incompatible-apk.md).

## Earlier releases

| Release | Scope |
|:--|:--|
| [0.3.0](docs/releases/0.3.0.md) | Bounded app files, backup and restore |
| [0.2.0](docs/releases/0.2.0.md) | Notes, photos and native views |
| [0.1.0](docs/releases/0.1.0.md) | First Apple Silicon preview |

[Complete pre-migration changelog](https://github.com/OthmaneBlial/droidless/blob/cf809ff87f694e3a598e749faff1e103109adf25/CHANGELOG.md)
