# DEX interpreter

The [Blood runtime](../runtime/src/) reads the original APK and interprets 16-bit code units. The Android [DEX format](https://source.android.com/docs/core/runtime/dex-format) and [Dalvik instructions](https://source.android.com/docs/core/runtime/dalvik-bytecode) are the reference for encodings. [The test matrix](../compatibility/README.md) defines the exercised subset.

## Loading

[The DEX reader](../runtime/src/dex.blood) accepts standalone little-endian 035, 037, 038, 039 and 040 headers. It checks declared size, header, SHA-1, Adler-32, section ranges and indices as they are read. It handles modified UTF-8, delta-encoded class members, code items, try ranges, catch handlers, selected annotations and static values. Container 041, quickened code and arbitrary native methods are outside this subset. Parsing a newer header does not enable every instruction in that version.

`classes.dex` and numbered modules have separate string, type, field and method tables. A [class location](../runtime/src/apk.blood) is a pair of module and class indices. Method and field locations use the same convention. Resolution uses full signatures. Duplicate definitions are rejected. [Replay a launcher and its callbacks across three DEX modules](verification.md#follow-calls-across-dex-files).

## Executing a method

- [Frames](../runtime/src/interpreter.blood) hold registers, pending result, caught exception, program counter and monitor state. Incoming parameters occupy the high registers. A call retains the instruction address used for exception lookup separately from the next PC.
- [Values](../runtime/src/numeric.blood) carry a primitive 32-bit word or a guest reference above the 32-bit range. Zero represents null in reference positions. Longs and doubles use two adjacent words in low/high order. Results carry their width until consumed. Register reads, register pairs, ranges and reference use are checked.
- [The decoder](../runtime/src/instructions.blood) handles moves, constants, returns, opcodes for object creation, casts, arrays and fields, branches, switch payloads, monitor operations, conversions and numeric operations. It decodes list and range forms for virtual, super, direct, static and interface calls. The interpreter reports an unsupported opcode at its original PC. Invoke-custom and invoke-polymorphic are outside this profile.
- [Resolution](../runtime/src/types.blood) follows receiver classes for virtual dispatch and searches declared fields, superinterfaces and parents. Class initialization records failure for subsequent uses. [The platform dispatcher](../runtime/src/framework.blood) handles the supported signatures at the framework boundary.
- Guest exceptions can reach matching DEX handlers. Unsupported operations and host faults return diagnostics. The CLI includes the path and up to five DEX frames with class, method, module and PC. Guest process exit unwinds back to the host without terminating a browser or its server.

The interpreter limits execution to 5,000,000 instructions per launch or input budget, 128 guest frames and 48 nested framework callbacks. These limits help contain runaway guest work. The runtime has no full Dalvik verifier or sandbox.

## Heap and collection

Objects, arrays, class objects, interned strings, activities, listeners and platform peers live in the [guest heap](../runtime/src/heap.blood). A handle indexes a slot which identifies a live object or a tombstone. Collection marks roots including suspended frames, scheduled jobs, statics, activities and dialogs. It follows instance fields and element references, then removes dead objects and updates slots for moved objects. Guest handles remain stable and retired handles are never issued to new objects. The hosts copy text and image bytes across the boundary.

## Inspect a real invocation

```sh
bin=target/blood/droidless
apk=fixtures/generated/counter.apk
"$bin" dex "$apk"
"$bin" invoke "$apk" 'Lorg/droidless/counter/MainActivity;->sum(I)I' 5
"$bin" run --headless --ephemeral "$apk" --key 9 --trace-lifecycle --trace-bytecode
```

The static call returns `13`. The last command sends paired key events. The guest listener reads Android keycode 16 and updates its label to `key 16`. Use `--trace-methods` for call names, `--trace-framework` for platform calls and `--stats` for phase timings, instructions, calls and collection counts.

[Instruction tests](../runtime/src/instructions_tests.blood), [format tests](../runtime/src/formats_tests.blood) and [guest contracts](../runtime/src/vm_tests.blood) cover different layers. The [calculator replay](../tools/check-calculator.py) checks every intermediate display and final trace hash across eight scenarios.
