# Running APKs safely

**Use trusted test APKs and isolated data.** Droidless executes code supplied by an APK. It implements a compatibility layer with checks and limits. It does not provide Android's process, permissions or app-signing security model. A parser error, a runtime bug or resource exhaustion can still terminate a session.

## What the boundary checks

- [ZIP loading](../runtime/src/archive.blood) keeps files in memory, rejects unsafe names, symlinks, duplicate files, encrypted entries and unsupported compression, and checks lengths and CRC. Limits are 256 MiB for the APK, 256 MiB of expanded file data, 64 MiB per member and 50,000 directory entries. ZIP64 and split archives are unsupported.
- [DEX parsing](../runtime/src/dex.blood) checks file layout and internal integrity. [The interpreter](dex-vm.md) limits instructions and nesting, checks registers and guest handles, and returns diagnostics for unsupported instructions or APIs. These checks do not authenticate the publisher. There is no complete bytecode verifier.
- [The catalog](../compatibility/catalog.json) pins test inputs by SHA-256. The runtime accepts files outside the catalog. A known digest identifies the tested bytes. Review the upstream source and trust decision separately.
- [Storage](storage.md) is scoped by declared package name. Two APKs declaring the same package name can read each other's saved data. Use `--ephemeral` or separate `--data-dir` roots for testing different publishers. Avoid storing secrets. Do not select private folders in a gallery test.
- The [browser player](../web/) reads files locally. The public page requests its own static assets, WebAssembly module and optional Counter fixture. A worker runs the guest outside the page's rendering thread. The UI can stop the worker after a timeout. Code on the same origin can access its IndexedDB storage under the browser's normal origin rules.
- Native CLI diagnostics and optional traces can contain file names, guest-provided data and text entered during a replay. Check logs before sharing them.

## Report a problem

For an unsupported API or reproducible rendering issue, use [the compatibility template](https://github.com/OthmaneBlial/droidless/issues/new?template=incompatible-apk.md). Include a public upstream link and a short reproduction with disposable data. Keep proprietary APKs, user content and credentials private.
