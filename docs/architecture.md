# How Droidless runs an APK

Droidless implements a small Android environment in one [Blood package](../runtime/package.blood). The [CLI](../runtime/src/cli.blood), AppKit and the WebAssembly worker use the same APK loader, interpreter, Android calls and view layout. There is no Android system image. The [compatibility matrix](../compatibility/README.md) records the exact interactions that work.

![App callbacks and rendering](assets/runtime-path.svg)

## From file to first frame

1. [Read the ZIP](../runtime/src/archive.blood). Read the central directory and validate each member against its local header, declared length and CRC. Keep stored and deflated entries in memory. An APK never supplies an extraction path.
2. [Read the manifest](../runtime/src/manifest.blood). Parse compiled binary XML, expand component names, identify the launcher and resolve resource references through [resources.arsc](../runtime/src/resources.blood). Permissions are metadata. Declaring a permission cannot grant a host capability.
3. [Link DEX modules](../runtime/src/apk.blood). Each DEX keeps its own indices. A shared descriptor table locates class definitions across modules. Duplicate definitions and malformed tables stop loading. See [the DEX interpreter](dex-vm.md).
4. [Launch the guest](../runtime/src/activity.blood). Create the Application and launcher Activity, invoke the actual lifecycle methods and dispatch Android calls. A call to `setContentView` inflates XML or attaches a programmatic tree. Layout, deferred work and pending navigation settle before the first snapshot.
5. [Present the result](../runtime/src/session.blood). The foreground Activity or dialog contributes a tree with guest handles, logical rectangles, text, colors, image references, enabled states and event targets. A headless invocation prints JSON. The native and browser hosts project the same state onto platform controls.

## Follow one click

In the authored [Counter](../examples/counter/MainActivity.java), `onCreate` registers a listener on the Increment button. The listener increments a guest field and sets the label through Android's `TextView` API. Both operations are in the compiled APK.

```sh
sh tools/build.sh
target/blood/droidless run --headless --ephemeral fixtures/generated/counter.apk \
  --click Increment --trace-bytecode > /tmp/droidless-counter.json
```

Look for `onClick(Landroid/view/View;)V` in stderr and the new label in the JSON file. The interactive route sends the control's numeric handle to [event dispatch](../runtime/src/events.blood). The runtime checks that the target belongs to the current screen before calling the guest. The redraw occurs after callbacks, scheduled work, layout and navigation. See [framework behavior](framework.md) for text, gestures, activities and dialogs.

## Platform boundary

| Part | Responsibility |
|:--|:--|
| [Blood VM](../runtime/src/interpreter.blood) | Decode instructions, dispatch guest calls, unwind exceptions and maintain the managed heap |
| [Android layer](../runtime/src/framework.blood) | Implement supported Java and Android descriptors, view state, resources and callbacks |
| [AppKit](../runtime/native/host.m) | Create native controls, deliver keyboard and pointer events, select files, paint images and maintain the event loop |
| [Browser](../web/app.js) | Select local files, render the DOM, handle focus and resize, forward input and report errors |
| [Worker](../web/worker.mjs) | Load the compiled Blood module off the page thread, serialize requests, relay file operations and flush writes |

Each native or WebAssembly session owns its APK, VM and latest serialized reply. Hosts use the same event interface. The WebAssembly host opens the byte buffer first, reads the manifest, initializes optional storage, then sends `start`. The native CLI can inspect metadata or apply scripted events before giving the session to AppKit. Replies and compressed images are copied into caller-owned buffers. Handles are session-local integers. No guest can dereference a host address.

## Lifecycle and isolation

- [Activity transitions](../runtime/src/transitions.blood) handle intents, results and Back. Closing a window or switching files finishes the stack from the top. Browser termination or an abrupt refresh cannot guarantee a final callback. Save through the APK's UI first.
- [Deferred work](threading.md) uses guest threads and a shared heap. Headless checks advance a virtual clock. Interactive hosts schedule wakeups using elapsed time.
- [Private storage](storage.md) is package-scoped. The host supplies a package directory, an opted-in browser store or an ephemeral session. A selected image folder is a separate, read-only grant.
- [Security boundaries](security.md) describe trust assumptions and limits. Use only APKs you trust.

## Local verification

The project uses [local checks](build.md#local-checks). The package manifest and lockfile pin the compiler and dependencies. `tools/ci.sh` exercises authored fixtures and both build targets. Public downloads and real Chrome replays are explicit additional commands. See [the evidence guide](verification.md) and [benchmarks](../benchmarks/README.md).
