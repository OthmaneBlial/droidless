# Android calls in Blood

The Android environment lives in [runtime/src](../runtime/src/). At an invoke, the [interpreter](../runtime/src/interpreter.blood) resolves an APK method or enters the [platform dispatcher](../runtime/src/framework.blood). Platform handlers match types and method signatures, return a result word, raise a catchable guest exception or decline the call. If no handler accepts it, execution stops with the missing descriptor and a short DEX stack.

## Launch, Back and results

[Application and Activity](../runtime/src/activity.blood) objects have normal guest identities. The [transition queue](../runtime/src/transitions.blood) drives lifecycle changes, including explicit intents, finish and result delivery. [Implicit resolution](../runtime/src/intents.blood) is restricted to unambiguous in-package default filters with matching action and exact MIME type. A local `content` URI can supply that type through the provider’s own `getType`. The selected document tree uses a separate host request. [Intent extras](../runtime/src/extras.blood) support selected typed values. [Parcels](../runtime/src/parcel.blood) can call guest creators. Serializable references within the same VM have narrower semantics than Java object serialization. [Fragments](../runtime/src/fragments.blood) can mount guest views. There is no general Android system task manager, process recreation or fragment back stack.

```sh
target/blood/droidless run --headless --ephemeral fixtures/generated/results.apk \
  --click 'Open child' --click 'Return result' --trace-lifecycle
```

Look for `Result 7:-1:at finish:image/png`. Replace the second click with `--back` to see the cancellation path. The fixture mutates the source after finish to test when result data is copied.

## Resources and views

- The virtual environment exposes SDK 21, density 1 and 160 dpi. This selects guest code paths. It does not imply full API 21 coverage. Use `--size 390x844` for repeatable dimensions.
- [Resource lookup](../runtime/src/resources.blood), [themes](../runtime/src/themes.blood) and [typed arrays](../runtime/src/typed_array.blood) supply strings, arrays, colors, styles, dimensions, layouts and drawables. [Inflation](../runtime/src/inflater.blood) handles selected XML attributes, include, merge, guest factories and deferred inflation.
- [Layout](../runtime/src/layout.blood) covers common linear, weighted, frame, relative and grid arrangements. [Custom measurement](../runtime/src/measurement.blood) calls guest overrides. Text metrics, wrapping, styles, vector paths and system controls are approximate. There is no general Android Canvas, OpenGL or native library support.
- [Canvas](../runtime/src/canvas.blood) records lines, rectangles, text and linear or quadratic paths in mutable ARGB_8888 bitmaps. A custom View can draw after `onSizeChanged` and redraw after `invalidate`. Blood serializes the primitives as bounded SVG and gives both hosts a fresh immutable image after a change. The VM accepts surfaces up to 4096 × 4096, 1 MiB of commands per surface and paths up to 32 KiB. It supports solid colors and rotations about a pivot. Pixel reads, shaders and drawing decoded photos onto a Canvas remain outside this subset.
- Nested view groups compute separate painting and input bounds. Padding and `clipChildren` affect drawing. The [clip fixture](../examples/images/ClipContract.java) exercises seven combinations and XML inflation. Chrome also crops visible pixels at the input boundary when an ancestor allows painting outside it.
- Horizontal and vertical `RelativeLayout` rules resolve independently. Wrapping a row accounts for siblings placed below another view. A true cycle on one axis fails with a layout diagnostic.

[TableLayout](../runtime/src/table_layout.blood) shares tracks across rows and supports explicit column stretch and shrink flags. Text uses an estimated advance, so fixed-height cells can clip long labels. Geological Time Scale reads its original resource through a [read-only DOM](../runtime/src/dom.blood) built from the same bounded XML events as SAX. Its guest layout listener sizes the header, and the click and Back handlers switch tables. Manual `ViewFlipper` and `ViewAnimator` transitions change the active child immediately.

An activity targeting SDK 11–20 without a declared theme gets a dark window behind its content, approximating the [system default themes](https://github.com/aosp-mirror/platform_frameworks_base/blob/master/core/java/android/content/res/Resources.java). Explicit backgrounds take priority. A match-parent label contributes its natural line count to a wrapping scroll child. Both hosts use [20-pixel tab stops](https://github.com/aosp-mirror/platform_frameworks_base/blob/master/core/java/android/text/Layout.java) for plain tabbed labels. Bodha Converter exercises all three rules in its ASCII table. Glyph widths can still shift individual columns.

Widget inflation applies inherited layout dimensions, weights, gravity, text size, style and colors before direct XML overrides. A nine-patch bitmap with one stretch region per axis and a uniform center color uses that color on buttons. Individual edge regions are approximate. Mathdroid uses both the button styles and alternate keypads. Its lexer goes through `FilterReader` and UTF-16 `StringReader`. The app shallow-copies guest function objects and evaluates its own expressions. The [BigInteger subset](../runtime/src/integers.blood) uses Blood’s standard library with a 1,024-byte parse limit, a 4,096-bit result limit and bounded exponents. Unsupported operations and excessive precision raise errors.

[PreferenceActivity](../runtime/src/settings.blood) loads a single XML screen with read-only entries, categories, checkboxes, lists and [text preferences](https://developer.android.com/reference/android/preference/EditTextPreference). List selections persist their entry values and expose their labels through `getEntry`. Scribbler updates its summary in a DEX listener and uses a 13-pixel pen after reopening. OK in a text dialog sends the edited string to the guest change listener before saving. Cancel and Back discard edits. The [fixture](../examples/preferences/Settings.java) rejects a list entry and a zero step in DEX. Holo Counter uses the new step after restart. Tallyphant reopens the original port after Cancel with UDP disabled. Selecting a plural label in its editor reveals a new field between two existing ones. The hosts retain controls in guest order so typing into the second field edits the plural name. Custom dialog layouts and preference fragments remain unsupported.

KanaDrill reads the saved order on a fresh launch. Intrinsic text width uses Blood’s Unicode column widths to accommodate Japanese glyphs. It remains an estimate.

[TreeMap and TreeSet](../runtime/src/collections.blood) compare keys through guest `compareTo` or the supplied comparator. They use a sorted array and binary search. Mutating the collection inside a comparator invalidates the search. The Shopt replay also exercises `CREATE VIEW`, SQL joins and focus callbacks that commit edited prices.

[ListActivity](../runtime/src/list_activity.blood) installs a default list or finds `android.R.id.list` in a custom layout. The [Android list contract](https://developer.android.com/reference/android/app/ListActivity) connects the empty view, adapter and `onListItemClick` callback.
- [Adapters](../runtime/src/adapters.blood) bind cells, listen for data changes and obtain guest item IDs. Materialization is bounded at 2,048 cells. The [grid fixture](../examples/grids/) checks a 64-bit ID, rebinding, image counts and collection of old cells.
- [Bitmap handling](../runtime/src/bitmaps.blood) reads dimensions and retains original compressed bytes for platform decoding. [SwpieView](storage.md#selected-pictures) exercises JPEG, PNG and WebP files from an explicit grant.

A [CursorAdapter](../runtime/src/cursor_adapter.blood) maps the SQLite result to views and returns the original 64-bit row ID. A requery uses the saved bindings and notifies the adapter. Single and multiple choice lists expose checked state through the same tree as checkboxes. Form errors appear on the corresponding field in both hosts.

The hosts send a whole field after editing. [Blood](../runtime/src/editable.blood) finds the smallest changed span that retains the common prefix and suffix, passes UTF-16 indices to guest input filters and updates the same Editable before notifying watchers. For repeated characters this can infer a different insertion point than the original keypress. Digit alphabets and signed decimal input are supported. All-caps styling is ASCII only. Password fields and Android software keyboards are unsupported.

Shopping List Calculator uses these callbacks to format a price and recompute totals. Its [JSON objects and arrays](../runtime/src/guest_json.blood) preserve references, insertion order and nested mutations. Input follows strict JSON with at most 32 levels and 65,536 values. The serializer limits output to 1 MiB. The catalog checks the calculated total after a process restart and a Chrome reload with storage enabled.

[AutoCompleteTextView](../runtime/src/autocomplete.blood) filters array entries at word starts with ASCII case folding. Cursor-backed suggestions use guest `runQueryOnBackgroundThread` and `convertToString`. Trolly exercises both and draws checked rows with the guest text strike flag. Up to six suggestions appear in the guest view tree. Selection replaces the text, notifies text watchers and dismisses the list. Back closes an open list first. MoneyBalance reuses a saved expense title through this path. Its date display uses the UTC `yyyy-MM-dd` subset of `SimpleDateFormat`.

Anstop supplies its own [gesture library](https://developer.android.com/reference/android/gesture/GestureLibrary). [Blood](../runtime/src/gesture_library.blood) reads the [version 1 resource](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/java/android/gesture/GestureStore.java), resamples each stroke at 16 points, centers and normalizes it, then ranks labels by inverse distance. The APK chooses what a match means. Only fixed-orientation invisible strokes are supported, with up to 64 samples and 4,096 points per stroke. Scores can differ from Android's angular matcher. The two slide directions trigger the app's animation listener. The test checks the countdown value, returns to the stopwatch and records a lap.

[Scrolling](../runtime/src/scrolling.blood) uses the same offsets for drawing and hit testing. ScrollView and HorizontalScrollView accept one child. Lists and grids use the dimensions of materialized rows. Wheel input is supported on AppKit and Chrome. In Chrome, Page Up and Page Down target the first scrolling container and touch panning works on screens without guest touch handlers. The Charmap test scrolls to the final Greek character, taps that cell and verifies the APK's editor. There is no inertial fling.

[Expandable lists](../runtime/src/expandable.blood) call the APK's group and child view factories. The [group fixture](../examples/grids/Groups.java) checks expansion, selection with a 64-bit child ID and collapse. [GridLayout](../runtime/src/grid_layout.blood) places explicit and automatic children, including bounded row and column spans. Its tests cover a tall key and a wide key in opposite layout directions.

The [decimal bridge](../runtime/src/decimal_math.blood) uses Blood's decimal package with a 96-bit coefficient and scale from 0 to 28. The tested BigDecimal path multiplies, divides with DECIMAL64 rounding and removes trailing zeros. [NumberFormat](../runtime/src/number_format.blood) covers a subset of English decimal and currency formatting up to 18 fractional digits.

[ActionBar list navigation](../runtime/src/windows.blood) uses the guest adapter above the content view. A long press can start [contextual selection](../runtime/src/action_mode.blood) on a list row. Options then shows the contextual menu. Back calls the guest's destruction callback and clears the selection. The list stores selection on the current rows, so selection across a full adapter replacement is unsupported. Inline and dialog date pickers share year, month and day controls. Calendar grid presentation uses the same fields.

## Dialogs

[AlertDialog and its builder](../runtime/src/alerts.blood) support titles, messages, embedded views and up to three action buttons. A press queues the original listener before dismissal. The Activity dialog registry reuses the same instance and prepares it on every presentation. Trolly tests the negative and positive callbacks by cancelling and reopening **Clear List**. List-style alerts are outside this path.

[DatePickerDialog](../runtime/src/date_picker.blood) uses three number pickers for years 1900–2100, months and days. The day range follows the selected month, including leap years. OK delivers the Android zero-based month to the original `onDateSet` listener. Diary updates its Activity title with the selected date, which both hosts display. Its [restart test](storage.md#open-a-dated-entry) exercises the result.

The RPN check chooses **Refuse** in a disposable session. It reaches the missing `ObjectOutputStream` call during `onPause`. A license prompt or its dismissal never counts as a working app.

## Actions and callbacks

[Events](../runtime/src/events.blood) validate targets, call the guest, process due work and activity changes, update layout and collect unreachable objects. Hosts draw the new snapshot. Headless output uses Android visibility codes 0, 4 and 8 for visible, invisible and gone. Inactive or covered controls cannot be addressed as active handles.

| Interaction | Replay | What runs |
|:--|:--|:--|
| Button | `--click Increment` | Click listener on the reachable control |
| Edit | `--input-at 1 Body` | Text change, selection and [watcher callbacks](../runtime/src/editable.blood) |
| Key | `--key 7` | Paired [Android key events](../runtime/src/keys.blood) for the listener |
| Menu | `--menu-item Delete` | [Prepare and select](../runtime/src/menus.blood) an enabled entry |
| Slider, picker, spinner | `--choose-at 0 28` | [Value change](../runtime/src/choices.blood) or [item selection](../runtime/src/spinner.blood) |
| Touch | `--tap 100 200` | Down and up in guest coordinates |
| Scroll | `--scroll 190 420 340` | Move 340 pixels down the innermost scrolling container at (190, 420). Use `--scroll-x` for horizontal movement |
| Drag | `--touch down 300 300 --advance-ms 30 --touch move 50 300 --touch up 50 300` | [Single-pointer dispatch](../runtime/src/touch.blood) and [gesture detection](../runtime/src/gestures.blood) |
| Back | `--back` | Topmost [dialog](../runtime/src/dialogs.blood) or foreground Activity |

Indices start at zero. Use `--trace-framework` to inspect calls and `--trace-bytecode` to prove the app entered its own listener. The hosts connect real controls to this interface. The browser does not implement application arithmetic or note editing rules.

## Packaged effects

[`MediaPlayer.create(context, resourceId)`](../runtime/src/effects.blood) resolves an APK resource. It accepts short untagged MPEG-1 Layer III clips up to three seconds and 128 KiB. Blood checks the frame lengths and sample rate. Only a guest `start()` event exposes that clip to the host. There is no URL or ambient file input.

Hayago's one-minute preset exercises its DEX countdown, turn switch and reset dialog. The Chrome test starts muted playback and checks the three clip hashes against the original APK. AppKit background tests decode with NSSound and suppress output. Headless checks do not play audio. Streaming, seeking, looping and external links are outside this subset.

## State and time

The [worker fixture](../examples/scheduling/Uncaught.java) checks uncaught exceptions using the default Java handler. The callback runs on the dying guest thread. VM errors such as missing opcodes and APIs still stop the session.

[Files and SQLite](storage.md) support persistence in the Notepad scenario. Named database connections share committed package files, including in an ephemeral session. A transaction fails on commit if another connection changed its file. Quiz and training apps can use a [seeded random sequence](../runtime/src/random.blood) checked against [Java Random](https://docs.oracle.com/en/java/javase/17/docs/api/java.base/java/util/Random.html). Unseeded draws use the guest clock. The [civil clock](../runtime/src/calendar.blood) uses UTC and a subset of Gregorian fields. Currency selection currently covers USD and GBP. [Scheduling](threading.md) drives callbacks and animations. Both clipboard managers share a single guest [plain text item](https://developer.android.com/reference/android/content/ClipData). `setPrimaryClip` snapshots its text and label. Legacy `setText` writes the same format. Page invokes Copy and Charmap writes text through the older API. A new VM starts empty. Neither API can read or write the host clipboard. A guest `System.exit` stops that session and carries its status back to the host.

[AlarmManager](../runtime/src/alarms.blood) schedules one-shot wall-clock and elapsed-time alarms in the session. Pending intents are matched by operation, request code, identity flags and intent fields, independently of extras. Delivery copies the extras. [Broadcasts](../runtime/src/broadcasts.blood) reach declared or registered receivers in the same APK. The supported implicit filters match actions without data. The [fixture](../examples/scheduling/AlarmReceiver.java) checks cancellation, updates, main-looper delivery, isolation between receivers and unregistration.

In OpenTimer, the picker images come from bitmap state selectors in the APK. A rectangular shape supplies the timer background, border, padding and corner radius. The host displays the underlying bitmap of a nine-patch resource without nine-patch stretching. Holding a row for 500 ms invokes the guest long-click listener. If it consumes the event, releasing the pointer skips the ordinary click. [Bound services](threading.md) and broadcasts carry timer updates back to the screen.

The **Options** menu lists [guest notifications](../runtime/src/notifications.blood) and dispatches their content intents. Everything stops when the session closes. No OS notifications, host wake locks or vibration are requested. There is no system ringtone provider. A missing ringtone reaches the app as a catchable file error. An inactive browser tab may delay timers until it becomes active again.

A [TabActivity](../runtime/src/tabs.blood) can host explicit activity intents in a [TabHost.TabSpec](https://developer.android.com/reference/android/widget/TabHost.TabSpec). It follows the single-resume behavior of [LocalActivityManager](https://developer.android.com/reference/android/app/LocalActivityManager). Switching tabs pauses the old child and retains its views. Back from a separate activity resumes the selected tab. The [fixture](../examples/results/Tabs.java) checks the order through destruction and the delivery of shared preference changes. Nested tab activities and returning results to embedded children are outside this subset.

The [fixture and public checks](verification.md) are the compatibility contract. See also [collections](collections.md), [reflection](reflection.md) and [current blockers](../compatibility/README.md).
