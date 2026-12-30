# Where to contribute

The [APK matrix](../compatibility/README.md) lists the earliest observed failure for each blocked path. The exact descriptors and source releases live in [the catalog](../compatibility/catalog.json). The [guide to compatibility](compatibility.md) explains how to locate the first failing call.

## A useful first change

1. Pick a failure shared by several apps. Download a pinned file using the command in the [catalog](https://othmaneblial.github.io/droidless/apps.html).
2. Keep the smallest failing DEX method and PC. Check the call's Android contract, including what happens on null input, a missing resource or an exception.
3. Add a focused Blood test or an authored Android fixture. Implement the shared type, API or instruction in [the runtime](../runtime/src/). Keep platform bindings limited to host operations.
4. Replay the original APK on both targets. A newly reachable screen needs a second action and an observable result. If it reaches another blocker, update the reproduction and leave it listed as blocked.
5. Run [local checks and host replays](build.md#local-checks). Include the verified input and resulting guest callback in the change.

## Open areas

- Expand layouts, platform widgets, resource variants, text measurement and accessibility through shared view state.
- Extend storage, background work and Android services with explicit limits and platform grants.
- Compare gesture behavior, lifecycle order and scheduling against the same APK running on Android.
- Measure load time, allocation pressure and event latency against [reproducible workloads](../benchmarks/README.md).

These are areas for development. The [verification guide](verification.md) describes the evidence for the current branch.
