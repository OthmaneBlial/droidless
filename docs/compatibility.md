# Android compatibility

Start with the [interactive APK catalog](https://othmaneblial.github.io/droidless/apps.html) or the [test matrix](../compatibility/README.md). Each row describes one original release and a specific path. A first screen alone does not count as an interactive pass. Search for a package name to see its tested version, digest and reproduction.

## Try another APK

```sh
sh tools/build.sh
apk=fixtures/generated/counter.apk
target/blood/droidless inspect "$apk"
target/blood/droidless dex "$apk"
target/blood/droidless run --headless --ephemeral "$apk" --trace-lifecycle
```

Replace the path with a trusted file. The loader reads that file's own manifest, resource IDs, classes and code. Neither the VM nor the browser consults the compatibility catalog to decide whether to launch. The catalog belongs to the tests.

| First symptom | Where to investigate |
|:--|:--|
| `format:` | ZIP, binary XML, resource or DEX integrity and bounds in [the loader](architecture.md) |
| No enabled launcher | [Manifest components and intent filters](../runtime/src/manifest.blood) |
| `unsupported DEX opcode` | [Instruction decoding](dex-vm.md), method and code-unit PC |
| `unsupported API` | Missing Java or Android [method descriptor](framework.md) |
| `unsupported widget` or `unsupported Activity` | Unimplemented base class, inflation or lifecycle |
| A later click fails | Add just that event to a successful replay. Include the first DEX frame and expected state in the report |

A guest exception may be caught inside the APK. Record the first visible divergence, including any error the app displays. For sensitive data, reproduce with a new note or a folder of sample pictures.

## Scope

Droidless implements selected Android and Java contracts. It does not boot a system image. Expect gaps in theme fidelity, text measurement, custom drawing, scrolling, services and device APIs. APK splits, ARM native code, Google Play Services and a complete Compose stack are outside this profile. Use [isolated data](security.md).

[How to add evidence](verification.md) · [Request an APK test](https://github.com/OthmaneBlial/droidless/issues/new?template=incompatible-apk.md)
