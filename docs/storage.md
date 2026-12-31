# Guest storage

[Blood](../runtime/src/storage.blood) controls the guest file model, preferences, database and Android APIs. The hosts implement a small file interface for byte reads, writes, directories and selected documents.

## Save a note and reopen it

Run from the checkout after [building the CLI](build.md).

```sh
sh tools/fetch-notepad.sh
data=$(mktemp -d)
apk=artifacts/apks/notepad-v1.0.0.apk
target/blood/droidless run --headless --size 390x844 --data-dir "$data" "$apk" \
  --click ＋ --input Café --input-at 1 Body --back
target/blood/droidless run --headless --size 390x844 --data-dir "$data" "$apk"
```

Both outputs must contain `Café` and `Body`. The app's Back handler saves the note. The second launch is a new process. [The full replay](../tools/compatibility.py) also checks the actual database rows, folder operations, byte-for-byte backups and restore on a disposable copy.

In [Chrome](https://othmaneblial.github.io/droidless/play/), check **Keep app data on this device** before opening the same APK. Save with Back. Reload, enable storage again and reopen the same APK. The browser does not automatically reopen files or grants.

## Open a dated entry

```sh
python3 tools/catalog.py Diary
python3 tools/check-contract.py --corpus Diary
```

Diary writes the old entry when the date changes. Type **Café**, open **Go to date...**, choose February 29, 2024, press **OK** and type **Leap day**. Choose **Today** before closing or reloading. On a new launch **Previous** should open the leap day entry. The catalog's `reopen` actions run in a new process or after a page reload with local storage enabled. Reloading a tab cannot guarantee a final Android `onPause`, so use the APK's save action first.

`FileReader` and `FileWriter` use UTF-8 with UTF-16 character buffers. Reads through FileReader are limited to 1 MiB. Diary's external directory maps to `external/` inside its own package. Clearing an entry and changing dates removes that entry. File deletion accepts individual private files and empty subdirectories. It never follows a link or removes a directory tree.

## In-package providers

[ContentProvider](../runtime/src/providers.blood) instances come from the APK manifest and start before `Application.onCreate`. The resolver sends CRUD and MIME queries to guest DEX methods using that package's authority table. A URI matcher supports literal segments, numeric `#` and single-segment `*`. The query builder applies the projection map and combines the provider's restriction with the caller's selection. Updates can requery matching adapter cursors.

Bander Notepad and Trolly are separate examples. The replay verifies entry into their own provider and activity callbacks.

```sh
python3 tools/check-contract.py --corpus Note Trolly
```

Droidless does not import the Mac's providers or issue system-wide notifications. The internal `droidless.documents` authority is reserved for explicit read-only grants. The cursor path supports a loader's ForceLoadContentObserver, including application-defined URI schemes. General content observers and cross-package queries are unsupported.

## Where the data lives

| Host | Storage behavior |
|:--|:--|
| Native default | `~/Library/Application Support/DROIDLESS/apps/<package>` |
| Native `--data-dir DIR` | `DIR/<package>` under the selected root |
| Native `--ephemeral` or browser default | In-memory session only |
| Browser with storage enabled | [IndexedDB](../web/storage.mjs), keyed by package and relative path on this origin |

The native file bridge opens relative paths from a package directory descriptor and rejects unsafe components, links and non-regular file targets. It checks package identity on disk. A matching package name can still refer to a different publisher. The browser loads up to 64 MiB of package data and flushes changed records before acknowledging an event. Browser quota and clearing site data can affect persistence. Concurrent edits from multiple instances are outside the tested workflow.

[SharedPreferences](../runtime/src/preferences.blood) and [private guest files](../runtime/src/files.blood) have separate handlers. [SQLite support](../runtime/src/database.blood) uses the pinned Blood bsqlite package. It works on in-memory images of guest databases. Android helper, statement and cursor behavior covers a limited set of calls, including the ones used by Notepad. External storage exposed to an app is virtual package storage.

## Selected pictures

[Document selection](../runtime/src/documents.blood) is a separate read-only grant. AppKit can prompt for a folder. The CLI accepts `--documents DIR` and `--cancel-documents`. Chrome uses its local directory picker. The runtime takes a snapshot of regular files from the chosen level and skips hidden entries and subdirectories. Limits are 256 files, 16 MiB per file and 64 MiB total. The guest can read the selected bytes. Use a dedicated test folder.

```sh
sh tools/fetch-swpieview.sh
target/blood/droidless run --headless --ephemeral artifacts/apks/swpieview-1.3.2.apk \
  --documents examples/images/assets --click-first-image --back
```

[Storage checks](../tools/check-storage.py) cover persistence, corrupted data, isolation, explicit grants, cancellation and unsafe directory entries. The browser and AppKit tests exercise separate host paths.
