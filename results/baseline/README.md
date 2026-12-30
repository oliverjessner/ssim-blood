# Prototype replay

The supplied [archive report](../../ssim/results/report.md) and its Linux x64 raw data
remain unchanged. This directory contains a fresh [replay](../../bench/baseline.sh)
on a MacBook Pro with Apple M2 Pro, macOS 27.2.1, Node 26.15.1, Chromium Headless
161.0.8219.4, Blood 0.0.28, Apple Clang 21, LLD 23.1.1 and rustc 1.93.0.
The only code adaptation was replacing Linux-specific addon linker flags with
Darwin bundle flags. See [manifest](manifest.json) for the codecs and RGBA hashes.

The old harness uses four warm-ups and 21 measured series in one process per
host. Each library gets a preallocated workspace. These are historical comparison
points. Do not mix them into the new paired analysis.

| 16 variants, median ms | JS | Recompute | Prepared |
|---|---:|---:|---:|
| Node photo | 85.67 | 45.31 | 26.45 |
| Node Full HD UI | 1054.20 | 247.20 | 141.05 |
| Chromium photo | 71.10 | 53.20 | 31.40 |
| Chromium Full HD UI | 299.60 | 114.80 | 68.10 |

The Node dashboard measurement showed substantial variation. The median for
16 images was over six times the median for eight in this replay. Retain the
raw series for comparison with the [earlier replay](../previous/baseline/README.md).

See [all timings](timings.csv), [scores](scores.csv), [correctness](validation.json),
[payload sizes](sizes.json) and [offline packaging](pack.json). The unmodified
prototype exposes only a benchmark adapter and its tarballs omit declarations
and package documentation. The archived and replayed Wasm binaries use different
linker versions.
