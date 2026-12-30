# Where the Blood runtime spent time

These experiments compare three successive **Blood** builds on an Apple M2, macOS 26.6, Blood 0.0.27. The [release comparison](README.md) uses different workloads and includes AppKit.

## What was measured

[The driver](profile-runtime.py) alternates two release CLIs, runs a warm-up pair and then measures 11 pairs. The inputs are identical. Each process starts with ephemeral storage, a 390 × 844 viewport and no tracing. The script checks visible output and rejects different DEX instruction counts. CLI timings come from `--stats`, peak RSS from `/usr/bin/time -l`. Values are medians with inclusive quartiles. Compare within each pair since machine load changed between experiments.

| Change and workload | Metric | Before [Q1–Q3] | After [Q1–Q3] |
|:--|:--|--:|--:|
| View reuse · 1,000 grid refreshes | Allocated view slots | 4,013 [4,013–4,013] | 16 [16–16] |
| | Peak RSS (MiB) | 13.50 [13.48–13.52] | 11.31 [11.28–11.31] |
| | Input (ms) | 88.11 [88.04–88.20] | 91.09 [90.99–91.27] |
| View reuse · Notepad | Input (ms) | 32.41 [32.33–32.47] | 32.41 [32.32–32.46] |
| Class and field resolution · 1,000 grid refreshes | Input (ms) | 91.17 [91.09–91.23] | 56.30 [56.24–56.40] |
| Class and field resolution · Notepad | Parse (ms) | 16.80 [15.77–16.95] | 16.83 [15.42–17.07] |
| | Activity launch (ms) | 27.21 [26.85–27.41] | 18.65 [16.64–18.87] |
| | Input (ms) | 37.43 [37.36–37.64] | 24.61 [24.21–25.48] |
| | Peak RSS (MiB) | 34.48 [34.48–34.61] | 34.41 [34.39–34.48] |

The grid produced the same four refreshed cells after 193,481 instructions. Reclaiming view slots cost about 3 ms across 1,000 refreshes and stopped old view storage from accumulating. Guest handles remain unique. A [regression test](../runtime/src/vm_tests.blood) checks that stale buttons cannot trigger a new listener.

The original allocation profile for launching Notepad, creating a note, entering `Café` and `Body` and pressing Back showed 37,446 vector reservations at type checks and 28,907 at field resolution. Directly declared fields and classes without interfaces can avoid a graph search. Across both changes, the profiler reported 965.3k → 466.7k allocations and 104.2 → 58.1 MiB allocated for the same 153,420 guest instructions. Cumulative allocation is distinct from resident memory.

## Reproduce

From a full checkout, run `sh tools/fetch-notepad.sh` first. The three commits have the same input fixtures and CLI timing boundaries. The script below creates temporary source snapshots and leaves them available for inspection.

```sh
runs=$(mktemp -d)
for rev in 3a192bb b66f697 939e6e3; do
  mkdir "$runs/$rev"
  git archive "$rev" | tar -xf - -C "$runs/$rev"
  (cd "$runs/$rev/runtime" && blood pkg fetch && blood build --frozen --release droidless.main -o "$runs/$rev/cli")
done
python3 benchmarks/profile-runtime.py "$runs/3a192bb/cli" "$runs/b66f697/cli"
python3 benchmarks/profile-runtime.py "$runs/b66f697/cli" "$runs/939e6e3/cli"
apk="$PWD/artifacts/apks/notepad-v1.0.0.apk"
for rev in 3a192bb 939e6e3; do
  (cd "$runs/$rev/runtime" && blood profile droidless.main --alloc --release --limit 12 --runs 3 -- \
    run --headless --ephemeral --size 390x844 "$apk" --click ＋ --input Café --input-at 1 Body --back)
done
```

[Grid and note output before and after slot reuse](view-reuse.txt) · [Resolution comparison](resolution.txt)
