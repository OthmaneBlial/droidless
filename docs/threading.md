# Time, messages and guest threads

Android callbacks in Droidless share one [VM](../runtime/src/heap.blood). Guest threads have distinct identities, loopers and saved registers. They run cooperatively. A worker cannot access an attached view directly. Post the update to the main looper.

## Replay time explicitly

```sh
target/blood/droidless run --headless --ephemeral fixtures/generated/scheduling.apk \
  --click 'Start timer' --advance-ms 1500 --advance-ms 1500 --advance-ms 1500
```

The final visible result is **Timer done: 3**. Each advance gives the APK a chance to schedule the next callback. A single jump to 4,500 ms may produce a different result. In an interactive session, [AppKit](../runtime/native/host.m) and [the web player](../web/app.js) arrange wakeups and feed the engine elapsed time.

## Scheduling model

1. [Messages](../runtime/src/messages.blood) and [timers](../runtime/src/timers.blood) submit work with a guest deadline. A message retains a target. Removing callbacks or messages can cancel work.
2. [The scheduler](../runtime/src/scheduler.blood) picks an eligible job with the earliest deadline. Queue order breaks ties. The job runs guest code until completion, suspension or an error.
3. For supported blocking calls, the worker yields its DEX frames. The VM keeps those frames and their objects live. A notification, queue operation, interrupt or deadline can make the job eligible again. The saved PC points to the blocking instruction. Sleep, join and looper wakeups consume a wake flag.
4. [Event processing](../runtime/src/events.blood) settles due work, transitions, layout and notifications. The host can request the interval to the next deadline, including toasts and redraws.

[The thread implementation](../runtime/src/threads.blood) covers a subset of Java workers, thread-local values and interrupt handling. Main-thread blocking, suspension during class initialization and suspension without a guest frame return errors. The model cannot reproduce arbitrary preemptive scheduling, wall-clock accuracy or the Java memory model. Long-running computation is limited by the [instruction budget](dex-vm.md).

The [CountDownTimer implementation](../runtime/src/countdown.blood) schedules its next wake before calling the guest. The [fixture](../examples/scheduling/Countdown.java) cancels from inside `onTick`, checks immediate completion at zero and verifies that the final partial interval ends in one `onFinish`.

## Activity loaders

[Activity loaders](../runtime/src/loaders.blood) start with their host. Blood runs [AsyncTaskLoader](https://developer.android.com/reference/android/content/AsyncTaskLoader) work on a guest worker and sends results to the main looper. The [fixture](../examples/scheduling/LoadContract.java) asks twice for the same ID, suspends the worker, checks the thread of the delivery callback and checks reset on destruction. The scheduler coalesces repeated requests while a worker is busy. Restarting loaders with new parameters and retaining them across configuration changes are unsupported.

Budget uses its own SQLiteLoader. A text watcher updates the row, the app notifies observers of its private URI, and the loader updates the envelope list. Only cursor notifications inside this session are delivered. The [loader callbacks](https://developer.android.com/reference/android/app/LoaderManager.LoaderCallbacks) and database methods are guest DEX.

## Started and bound services

A [service](../runtime/src/started_service.blood) needs an explicit intent for a declared component in the current package. Droidless copies extras before dispatch. Creation, start and destruction run on the guest main thread. An IntentService owns a FIFO worker queue. The [serial service fixture](../examples/scheduling/SerialService.java) sends two intents, mutates the original extras and suspends in each handler. One creation and one destruction enclose the two original payloads in order.

Timesheet starts a service after saving a task. Its DEX reads the shared database, constructs [RemoteViews](../runtime/src/widgets.blood) and submits a widget update. The runtime keeps the latest snapshot per declared receiver in the session. There is no host widget, background daemon or cross-package IPC.

[Local bindings](../runtime/src/bindings.blood) connect clients to the guest binder returned by the service. A started service stays alive after the last client leaves. An auto-create binding can keep a stopped service alive until the last such client disconnects. The [two-client fixture](../examples/scheduling/BoundService.java) verifies binder identity, unbinding, rebinding and destruction. The current implementation accepts a single intent filter per bound service.

A foreground service can publish a session-local [notification](../runtime/src/notifications.blood). After the last Activity finishes, selecting the notification can open an Activity through its pending intent. Scribbler uses this path to enter its drawing view. Pressing Back returns to the guest notification while the service is running.

## Limits and evidence

The VM limits the pending queue to 16,384 jobs, workers to 64 and each scheduler pass to 1,024 iterations. One headless advance is limited to 86,400,000 ms.

The [compiled fixture](../examples/scheduling/) exercises main handlers, timers, waits and workers. [VM tests](../runtime/src/vm_tests.blood) check FIFO dispatch, token cancellation, suspension, monitor release and notification. [AppKit checks](../tools/check-native.py) cover worker delivery and timer cancellation. SwpieView's slideshow reaches an unsupported worker UI update. The tested gallery route uses manual input.
