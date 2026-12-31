# Which Android APKs work?

These results are for the Blood runtime. Each pass requires the interaction and its outcome. Parsing an APK alone earns no check mark. For download URLs, exact versions and SHA-256 values see the [catalog](catalog.json). The [pre-migration catalog](https://github.com/OthmaneBlial/droidless/blob/cf809ff87f694e3a598e749faff1e103109adf25/compatibility/catalog.json) keeps the observations from previous releases.

| Public APK | Path | Headless | AppKit | Chrome | First limitation |
|:--|:--|:--:|:--:|:--:|:--|
| [Simple Calculator 1.0](../tools/fetch-simple-calculator.sh) | [Eight scenarios](simple-calculator.json), 37 clicks | Pass | Pass | Pass | Layout and theme fidelity |
| [KasCalc 1.0](../tools/fetch-kascalc.sh) | 9 → √ → 3.0 and keyboard 7 − 5 = 2.0 | Pass | Pass | Pass | Menus untested |
| [Notepad 1.0.0](../tools/fetch-notepad.sh) | Create, save, reopen, back up, edit, restore, delete, undo | Pass | Pass | Pass | Opt into storage for a page reload |
| [SwpieView 1.3.2](../tools/fetch-swpieview.sh) | Select a folder → open JPEG → swipe through PNG and WebP → return to JPEG → toggle controls → Back | Pass | Pass | Pass | Automatic slideshow stops on worker UI access |
| [Holo Counter 1.0](https://github.com/omegavesko/HoloCounter) | Increment twice → decrement → reset → set step to 5 → increment → restart and increment by 5 | Pass | Pass | Pass | Custom title untested |
| [Bad Pixel Detector 0.2](https://github.com/SibDev/BadPixels) | Swipe left twice, right once → red, green, red | Pass | Pass | Pass | Single pointer only |
| [Simple Chess Clock 2.12.0](https://github.com/simenheg/simple-chess-clock) | Switch sides → pause → both clocks hold at 9:59 | Pass | Pass | Pass | No system ringtone or vibration |
| [ND Filter 1.2](https://github.com/nciric/NDFilter) | Change shutter speed and filter → 1/250 s then 1/125 s | Pass | Pass | Pass | Drop-downs for Android number wheels |
| [Page 1.2](https://github.com/8izzle/page) | Type a draft → Font size → 28 → Save → Copy → reopen → Clear | Pass | Pass | Pass | Guest-only clipboard. Sharing untested |
| [Bodha Converter 1.0](https://github.com/dillbyrne/Bodha-Converter) | 255 → Hex ff → Binary 11111111 → ASCII table → scroll to DEL → Back | Pass | Pass | Pass | Approximate column spacing |
| [Charmap 1.0.1](https://github.com/kkinder/Charmap) | Greek and Coptic → Show Editor → Ωβ → scroll → ΩβϿ → Hide Editor → Ω closes the app | Pass | Pass | Pass | Clipboard is private to the VM |
| [Cowsay 1.4](https://github.com/rorist/Cowsay-android) | Type Droidless → Say → Think → Paranoid eyes | Pass | Pass | Pass | Image export and sharing untested |
| [Tallyphant 0.4](https://gitlab.com/CiaranG/tallyphant) | Count 1 → 2 → 3 → 2, cancel port edit → 9999, add Pear and Pears → 2 Pears → reopen → 1 Pear | Pass | Pass | Pass | UDP remains disabled |
| [DieDroid 1.3.0](https://github.com/logomancer/diedroid) | Roll a d4 → verify 1 to 4 → roll a d3 in Dice Pool → verify 1 to 3 → Back | Pass | Pass | Pass | Single die per roll |
| [Timesheet 1.5](https://github.com/ambrice/timesheet) | Add a billable task → start Design → stop it | Pass | Pass | Pass | Widget updates stay in the guest session |
| [MoneyBalance 1.0](https://github.com/inguin/moneybalance) | Validate a title → replace Anna → add Pizza twice using autocomplete → verify $36.50 | Pass | Pass | Pass | Basic USD split. Currency picker untested |
| [Shopt 1.0](https://gitlab.com/shopt/shopt) | Add two shops → price Tea at $3.25 → tag Breakfast → check the item | Pass | Pass | Pass | Change fields before Back to commit the price |
| [Rule of Three 1.0.1](https://github.com/jufickel/rdt) | 2 kg for 6 USD → request 5 kg → 15.00 USD → Reset all | Pass | Pass | Pass | Bounded decimal precision |
| [Bander Notepad 1.06](https://code.google.com/archive/p/banderlabs/source) | Write Paper lantern → discard Throwaway → reopen the first note | Pass | Pass | Pass | Context-menu actions untested |
| [Trolly 1.4](https://archive.softwareheritage.org/browse/origin/http://trolly.googlecode.com/svn//directory/) | Add Milk and Apples → strike Milk → Checkout → restore Milk from suggestions → cancel then confirm Clear List | Pass | Pass | Pass | List sharing untested |
| [Diary 1.0](https://git.savannah.gnu.org/cgit/diary.git) | Enter Café → choose Feb 29, 2024 → enter Leap day → Today, Previous, Next → reopen both entries | Pass | Pass | Pass | UTC calendar, private UTF-8 files |
| [Hayago 1.09](https://archive.softwareheritage.org/browse/origin/https://gitlab.com/biotstoiq/hayago/directory/) | Save the one-minute preset → start → switch → pause at 00:59 each → reset → reopen | Pass | Pass | Pass | Short MP3 effects only, external links unsupported |
| [Shopping List Calculator 2.5](https://github.com/buildsbyben/shopping-list-calc) | Add Tea → enter $3.25 → increase quantity → check off → reopen at $6.50 → uncheck | Pass | Pass | Pass | Default price input, tax and budget untested |
| [Pomodoro 1.2](https://github.com/lithium/pomodoro) | Start work → watch the countdown → stop → restart and stop | Pass | Pass | Pass | In-session alarms only, no system ringtone or vibration |
| [OpenTimer 2.2](https://github.com/wkillerud/hiofenigma-android) | Set six seconds → start → see countdown → hold to reset | Pass | Pass | Pass | No alarm outside the session |
| [KanaDrill 1.1.0](https://archive.softwareheritage.org/browse/origin/https://github.com/jorgecastillo/KanaDrill/directory/) | Choose linear order → Train → あ, い, う → reopen → あ, い | Pass | Pass | Pass | Linear training only |
| [Anstop 1.5](https://github.com/jdmonin/anstop) | Swipe to countdown → set 15 s → Refresh → swipe back → start, lap, stop | Pass | Pass | Pass | Single-stroke gestures, no motion sensors |
| [Geological Time Scale 0.7.1](https://github.com/tengel/GeologicalTimescale) | Cenozoic → Holocene → Meghalayan → Back to eons | Pass | Pass | Pass | Table typography and column sizing are approximate |
| [Mathdroid 2.9.3](https://archive.softwareheritage.org/browse/origin/http://enh.googlecode.com/svn//directory/) | Switch keypads, run 7 + 5 × 3, 9 ÷ 3, 2^10 and 1.5 + 2.25, check history | Pass | Pass | Pass | Bounded number precision, plotting untested |
| [Simple Deadlines 2.3.2](https://github.com/chibibi/simpleDeadlines) | Create a leap-day task, complete it, switch filters, cancel a long press, reopen and delete it | Pass | Pass | Pass | Three date fields, French labels |
| [Budget 3.0](https://github.com/notriddle/budget-envelopes) | Create Travel, return to the envelope grid, open it and check it again after restarting | Pass | Pass | Pass | Transfers and charting outside this test |
| [DroidWeight 1.5.4](https://github.com/yashima/droidweight) | Check 200 and 80 → `bmi = 20.00`, redraw History for 2 weeks and All, enter 78 kg and reopen the saved row | Pass | Pass | Pass | Estimated chart glyph widths. Saved height is unset in this test |
| [Scribbler 0.1.8](https://github.com/taky/effy) | Start → open its notification → draw a cross → change the pen to Extra Bold → reopen and check its new width | Pass | Pass | Pass | Guest surface only. Color selector unsupported |

The [Counter sample](../examples/counter/) and [other fixtures](../fixtures/generated/) are maintained here and counted separately. A pass refers to the path in that row. This is a compatibility experiment. Only use trusted APKs and isolated test data.

## Other public APKs

Across 43 third-party binaries, 33 have a verified multi-action path. [SmallestAPK](https://github.com/krossovochkin/SmallestAPK/tree/c6e1063d8b6c3b3ad852db534a8ccd63b877e92e) displays **OK** headless, in AppKit and Chrome. [Quizz’n World Capitals 1.0](https://github.com/xenotropic/quizzn) displays the license agreement with both buttons on all three targets. Choosing **Refuse** closes the activity. No terms are accepted. Neither screen counts as an interactive path. The 8 cases below check the first failure on all three targets. A rejection during native startup happens before AppKit draws a window.

The file stem in the second column is accepted by both commands. The [catalog](catalog.json) records the source, artifact URL, digest, full signature and first guest program counter when execution reached a DEX call.

```sh
python3 tools/catalog.py MicroTimer
python3 tools/check-contract.py --binary target/blood/droidless --corpus MicroTimer
```

| APK | File stem | Trigger | Headless | Native | Chrome | First blocker |
|:--|:--|:--|:--:|:--:|:--:|:--|
| Color Picker 2.2 | `ColorPicker` | Open | Blocked | Blocked | Blocked | `AbsoluteLayout` |
| Dew Point 1.06-21 | `DewPoint` | Open | Blocked | Blocked | Blocked | `classes.dex: format: DEX SHA-1 mismatch` |
| GameMaster Dice 1.1 | `GMDice` | Open | Blocked | Blocked | Blocked | `classes.dex: format: DEX SHA-1 mismatch` |
| Giant Stopwatch 1.31 | `Stopwatch` | Open | Blocked | Blocked | Blocked | `classes.dex: format: DEX SHA-1 mismatch` |
| HandyNotes 1.6 | `HandyNotes` | Open | Blocked | Blocked | Blocked | `manifest has no enabled MAIN/LAUNCHER Activity` |
| Micro Timer 1.9 | `MicroTimer` | Open | Blocked | Blocked | Blocked | `unsupported implicit intent android.settings.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` |
| Pizza Cost 1.05-12 | `PizzaCost` | Open | Blocked | Blocked | Blocked | `classes.dex: format: DEX SHA-1 mismatch` |
| RPN 2.0.4 | `Rpn` | Refuse | Blocked | Blocked | Blocked | `ObjectOutputStream.<init>` |

## Check the evidence

```sh
sh tools/build.sh
python3 tools/catalog.py
python3 tools/check-contract.py --binary target/blood/droidless
python3 tools/check-contract.py --binary target/blood/droidless --corpus
python3 tools/compatibility.py --binary target/blood/droidless
python3 tools/check-calculator.py --binary target/blood/droidless
python3 tools/check-native.py --binary target/blood/droidless
python3 tools/check-native.py --binary target/blood/droidless --corpus
```

Run `python3 tools/catalog.py` to fetch every public input, or pass one or more file stems, e.g. `python3 tools/catalog.py SimpleCalculator notepad-v1.0.0`. The existing `sh tools/fetch-*.sh` helpers select individual files. The extra corpus uses the same [catalog](catalog.json) for all three targets. The download script checks file hashes against the pinned [F-Droid repository and archive](https://f-droid.org/en/docs/All_our_APIs/) releases. The repository includes the [licensed SmallestAPK sample](../fixtures/third-party/). The other public APKs are fetched locally. Use `python3 tools/catalog.py --offline` to recheck cached files.

For Scribbler and DroidWeight, headless checks follow image handles and DEX entries. The AppKit and Chrome drivers also decode the rendered images. They sample clear and painted pixels, verify that both strokes survive in the same frame, compare two pen widths across a restart and check that changing a chart interval changes its pixels.

The AppKit driver uses background windows. In a locked session it sends button actions and edits through the native field editor. The swipe test posts mouse events to the window queue. The native gallery check supplies the folder through the CLI and compares each visible image with a separate AppKit decode of the expected file after every swipe. These are automated interactions. The Chrome tests use the browser's file chooser, pointer and keyboard. All three hosts check DEX method entry traces for the extra corpus and the complete instruction hashes for Simple Calculator.

```sh
sh tools/build-web.sh
npm install --prefix artifacts/browser --no-save playwright-core@1.66.1
python3 -m http.server 8765 --bind 127.0.0.1 --directory target/web
```

Run both checks from a second terminal at the repository root with Google Chrome installed.

```sh
export NODE_PATH="$PWD/artifacts/browser/node_modules"
node tools/check-web.cjs
node tools/check-web.cjs --corpus
```

The default is background Chrome. To see the tests, set `DROIDLESS_SHOW_BROWSER=1`.

[Report a new failure](https://github.com/OthmaneBlial/droidless/issues/new?template=incompatible-apk.md) · [Historical baseline](../benchmarks/rust-reference.md)
