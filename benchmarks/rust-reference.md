# Historical Rust reference

Reference [cf809ff87f694e3a598e749faff1e103109adf25](https://github.com/OthmaneBlial/droidless/tree/cf809ff87f694e3a598e749faff1e103109adf25)
is the last pre-migration checkout. The default engine in that checkout is
Rust. Its experimental Blood mode shares the Rust loaders, Android runtime
and heap. The earlier calculator comparison in [macos-arm64-blood.json](macos-arm64-blood.json)
measured that combination. Its 206 ms AppKit time includes the window.

On 30 December 2026 the reference Mac was an Apple M2, 16 GiB, arm64,
macOS 26.6 (25G72), Apple Clang 21.0.0, Rust and Cargo 1.95.0.
The new toolchain uses Blood 0.0.27 (fcb6d629). Browser checks use installed
Google Chrome 159.0.8154.113 and Playwright Core 1.66.1, Node 26.15.1.
Python 3.15.3 runs the local replay scripts.

## Reproduce the historical build

Only the historical build needs Cargo. Start in a full Git checkout with the
four [catalogued](../compatibility/catalog.json) public APKs under
`artifacts/apks/` and the [Blood CLI](../docs/build.md) built.

Keep the 25 original checks and their 12 fixture APKs together. The
[baseline driver](https://github.com/OthmaneBlial/droidless/blob/9e45e65490782b8fb804016bbbd35a3e93af4e37/tools/check-contract.py)
was added in the commit immediately after the reference build. Seven fixtures
have since changed. For example, today's reflection fixture calls
`Object.clone()`, which the historical engine cannot run. The final two
commands separately exercise the newer keyboard and multi-DEX cases.

```sh
root=$PWD
old=$(mktemp -d)
git archive cf809ff87f694e3a598e749faff1e103109adf25 | tar -xf - -C "$old"
(
  cd "$old"
  mkdir -p artifacts
  ln -s "$root/artifacts/apks" artifacts/apks
  CARGO_TARGET_DIR="$PWD/target/local-ci" sh tools/ci.sh
  bin="$PWD/target/local-ci/release/droidless"
  python3 tools/check-calculator.py --binary "$bin"
  python3 -u tools/compatibility.py --binary "$bin"
)
git show 9e45e65490782b8fb804016bbbd35a3e93af4e37:tools/check-contract.py > "$old/tools/check-contract.py"
bin="$old/target/local-ci/release/droidless"
python3 "$old/tools/check-contract.py" --reference --binary "$bin" > "$old/reference.txt"
python3 "$old/tools/check-contract.py" --binary "$root/target/blood/droidless" > "$old/blood.txt"
diff -u "$old/reference.txt" "$old/blood.txt"
python3 tools/check-contract.py --reference --binary "$bin" KasCalc counter-multidex
python3 tools/check-contract.py KasCalc counter-multidex
```

The measured local release CLI had SHA-256
`2e5e62c7eade8b59cd55c9e878f304e63ee7116c68035283eec2bc318b6403d6`.
The accompanying `release/examples/document-replay` had SHA-256
`14ba04978e67dc4b1d411926fc75f08df376b51fb1674d18d7ab4b1e5d8ac662`.
Build paths can affect binary hashes. The reference checks were run before
replacing any runtime code, with these two binaries copied together under
`artifacts/reference`. The catalog pins the inputs.

## Prepare the historical executable for paired AppKit runs

The original window activates the user's desktop. To measure it without stealing focus, apply only the [background window change](https://github.com/OthmaneBlial/droidless/commit/48582f50c236ef6b85563d2b8bb45585179b6778) to the original AppKit bridge in a separate archive. Its Rust sources, DEX interpreter, APK reader and release flags stay at the reference revision. The benchmark driver checks for background mode before launching either binary.

From the project root on a Mac with the historical toolchain installed, run

```sh
base=cf809ff87f694e3a598e749faff1e103109adf25
bg=48582f50c236ef6b85563d2b8bb45585179b6778
mkdir -p artifacts
old=$(mktemp -d "$PWD/artifacts/historical.XXXXXX")
git archive "$base" | tar -xf - -C "$old"
git diff "$bg^" "$bg" -- runtime/native/macos.m |
  sed 's@runtime/native/macos.m@crates/droidless-cli/src/macos.m@g' |
  patch -d "$old" -p1
(cd "$old" && cargo build --locked --release -p droidless)
python3 tools/check-calculator.py --binary "$old/target/release/droidless"
python3 tools/bench-calculator.py --reference "$old/target/release/droidless"
```

The measured background executable had SHA-256 `821de118ba122fabd1686934a62f73226a0f14bbde483952a053dfbddfd27345`. All build products remain local.

## Observable checkpoints

The reference passed 150 tests, 4,096 deterministic mutations and five native
control checks. [check-contract.py](../tools/check-contract.py) originally verified 25
short checkpoints on four unmodified public apps and twelve compiled fixtures.
Each failure names the first divergent step. Every fresh process gets the same
case's private directory, with no cross-case reuse. Pass case names at the end
of the command to isolate one flow.

- Simple Calculator and KasCalc exercised division and square root. The
  [calculator record](../compatibility/simple-calculator.json) preserves all
  37 intermediate displays and eight DEX trace digests. The additional 26th checkpoint sends the four hardware keys `7-5=` to KasCalc. It returns `2.0` with the same DEX trace digest on the reference and the Blood CLI.
- Notepad opened an empty list, created a note with title `Café` and body
  `Body`, saved through Back and restored both values in a new process.
- SwpieView received a selected folder containing three authored images,
  opened the first thumbnail and returned through Back. The reference's
  document harness explicitly supplies that folder. The normal headless CLI
  reports a pending native picker.
- Fixtures separately exercise listeners, navigation, activity results,
  preferences, delayed messages, parcel transfer, image grids, XML, reflection
  and collections. A launch assertion is only a launch assertion.

The [historical API inventory](https://github.com/OthmaneBlial/droidless/blob/cf809ff87f694e3a598e749faff1e103109adf25/docs/compatibility.md)
includes many fixture-only contracts. Even that version lacks a complete
verifier, general AndroidX/Compose, JNI, networking and OS sandboxing.
Its support for a feature does not imply support in the new engine.
