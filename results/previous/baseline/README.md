# Prototype replay

The supplied [archive report](../../../ssim/results/report.md) and its Linux x64 raw data
remain unchanged. This directory contains a fresh [replay](../../../bench/baseline.sh)
on a MacBook Pro with Apple M2 Pro, macOS 27.2.1, Node 26.15.1, Chromium Headless
161.0.8219.4, Blood 0.0.28, Apple Clang 21, LLD 23.1.1 and rustc 1.93.0.
The only code adaptation was replacing Linux-specific addon linker flags with
Darwin bundle flags. See [manifest](manifest.json) for the codecs and RGBA hashes.

The old harness uses four warm-ups and 21 measured series in one process per
host. Each library gets a preallocated workspace. These are historical comparison
points. Do not mix them into the new paired analysis.

| 16 variants, median ms | JS | Recompute | Prepared |
|---|---:|---:|---:|
| Node photo | 76.13 | 38.73 | 23.21 |
| Node Full HD UI | 315.00 | 78.23 | 47.14 |
| Chromium photo | 70.10 | 52.70 | 31.20 |
| Chromium Full HD UI | 297.90 | 115.50 | 68.00 |

See [all timings](timings.csv), [scores](scores.csv), [correctness](validation.json),
[payload sizes](sizes.json) and [offline packaging](pack.json). The unmodified
prototype exposes only a benchmark adapter and its tarballs omit declarations
and package documentation. The archived and replayed Wasm binaries use different
linker versions.
