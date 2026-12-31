# SSIM Blood verification

These measurements use an Apple M2 Pro on macOS 27.2.1 with Blood 0.0.28,
Rust 1.99.1, Node 26.15.1 and Chromium Headless 161.0.8219.4. The local
[npm version query](ssim-versions.json) on 2026-12-30 identified 5.0.1 as
the latest stable `ssim.js`, so the pinned and latest baselines coincide.
The [original prototype replay](baseline/README.md) and [previous library
measurements](previous/README.md) have separate protocols.

## Prepared batches

The [complete report](benchmark.md) contains 1, 2, 4, 8, 16 and 32 variants,
including one preparation per batch. These are elapsed milliseconds for
32 decoded JPEG/WebP variants, **median / p95** over 30 measured rounds.
All four callers saved work consistently from the second candidate onward.
The reuse threshold compares each caller with its own pairwise calls.

| Public path | Photo 512² | Full HD UI | Tiles 911 × 641 | Rings 4K |
|---|---:|---:|---:|---:|
| Native Blood | 53.19 / 150.32 | 110.79 / 285.06 | 79.02 / 175.67 | 207.30 / 250.34 |
| Node addon | 55.20 / 84.28 | 127.58 / 377.34 | 84.78 / 128.25 | 198.06 / 295.07 |
| Chromium Wasm | 61.35 / 62.77 | 155.32 / 159.66 | 83.11 / 84.97 | 287.67 / 354.07 |
| Rust crate | 56.32 / 60.36 | 118.22 / 907.74 | 81.11 / 179.90 | 181.91 / 211.91 |

The large upper tails, particularly the Rust dashboard series, are real
observations. All samples were retained. Do not rank hosts from separate
sessions. [Timing data](timings.csv) include p95, median absolute deviation
and throughput. [Paired ratios](ratios.csv) use 95% intervals over three
independent process means, with five warm-ups and ten measured rounds per
case per process. The raw JSON files retain orders, scores and individual
times. Chromium includes copies to linear memory. No codec or disk time is
included.

The prepared path beat the default JS reference in all 24 paired cases
each for Node and Chromium. At 32 variants on the dashboard the geometric
mean ratios were 5.91 [5.14, 6.79] in Node and 4.26 [4.20, 4.33] in
Chromium. Native Blood and Rust use the same validated inputs. Their
comparisons to JS across hosts are descriptive only. For the photo the
smallest tested file at SSIM ≥ 0.98 was WebP Q45, 18,356 bytes at
0.982465440. See the [encoder settings](../bench/data/manifest.json) and
[per-file scores](scores.csv). This threshold is specific to the example.

## Regression checks and optimization

The old and new npm entry points ran on shared inputs in randomized order
for the photo and dashboard. No difference was conclusive in the twelve
Node cases. The optimized Wasm build was faster in ten, with two
inconclusive. The [historical medians](historical.csv) compare the
unchanged first 16 entries across sessions.

The [initial smallest Wasm build](wasm-z/benchmark.md) lost four paired
cases against the earlier package. The [Chromium experiment](wasm-options.md)
checked three full-LTO builds on 32-image batches. Opt 3 was fastest. Opt s
was the smallest build with a clear improvement on both images. It costs
144 additional gzip bytes over z with the local Node 26 compressor.
All 11,520 experimental outputs matched the oracle bit for bit. The
subsequent full Chromium run uses opt s.

The [build matrix](matrix.md) compares compiler settings and scalar,
auto-vectorized, explicit SIMD, hybrid, line-buffer and filter variants.
[Disassembly](assembly.json) counts static SIMD instruction sites. The
smallest Apple Silicon addon uses opt s and ThinLTO. Native timings refer
to the supported host only.

## Memory and overhead

The [setup data](setup.csv) cover first and repeated preparation,
reservation, first comparison and process peaks. A 4K RGBA frame is
33,177,600 bytes. The 33 decoded frames account for more than 1 GiB before
the runtime and workspaces. Peak RSS includes those inputs. Chromium RSS
is the largest sampled renderer at 250 ms intervals. It can miss spikes.
The [storage probe](storage.json) isolates growth with two input buffers
held fixed across all batch lengths.

[Blood counters](blood-allocations.csv) recorded one allocation on
preparation, zero on a hot single comparison and one for the hot result
vector. The dashboard and 4K workspace both use 8,294,656 bytes of planes.
Blood reported 8,294,664 bytes including overhead. A prepared 32-image
series allocated 8,294,928 bytes in two requests, compared with 265,429,512
cumulative bytes in 33 requests for pairwise calls. Cumulative requests and
peak memory measure different things.

The [binding probe](bindings.json) estimates paired differences over blocks
of 8,192 calls on 11 × 11 images. Median differences were +36 ns for the
Node public API over its guarded addon, +75 ns for the Wasm loader over
a raw call with input copy and +21 ns for the copy over resident bytes.
The Wasm probe uses Node. The native Blood API cost +80 ns over its kernel
and has no foreign boundary. Rust's median was −160 ns over the checked
ABI, with a positive p95. This noisy difference cannot isolate a positive
Rust wrapper cost. Both underlying Node and Rust paths still cross their
native boundaries. These differences are not additive.

## Native alternatives

The [earlier Rust library](rust-before.csv) was rebuilt from the baseline
commit using today's compiler and driver because the old driver read
exactly 17 files. At N=32 earlier and current medians were 56.51 and
56.32 ms for the photo and 119.74 and 118.22 ms for the dashboard.
These separate measurements cannot establish a speedup.

The independent [Rust comparison](native.md) includes preparation and
allocation for both methods. Pure Rust beat the crate in 11 of 12 cases.
The remaining case, dashboard N=16, was inconclusive. The following
paired experiments use the same SSIM definition and new processes for
each configuration. Values are median milliseconds for 32 variants.

| Configuration | Photo Rust | Photo Blood | UI Rust | UI Blood |
|---|---:|---:|---:|---:|
| [Shipped size build](native.md) | 23.11 | 58.46 | 109.50 | 149.18 |
| [Speed optimization](native-speed.md) | 22.43 | 46.80 | 87.94 | 90.58 |
| [SIMD luminance with compiler-vectorized filtering](native-hybrid.md) | 23.05 | 35.41 | 86.39 | 67.88 |

Opt 3 narrowed the gap. The hybrid improved all six UI cases over Rust
but still lost all six photo cases. Neither experiment replaces the shared
production kernel. No universal speed advantage over native Rust has been
demonstrated.

## Accuracy and distribution integrity

The [validator](validation.json) checked 116 synthetic pairs, 132
compression and identity pairs and 18 LIVE/IVC pairs. All 2,660 recorded
values matched `ssim.js` exactly. The Rust host checks its single and
pairwise calls against its batch internally. Native Blood, Node and Wasm
each report all three scoring methods separately. Every one of the
136,080 results from the four timed implementations, including warm-ups
and hot calls, was bit-identical. The largest error against the 18
[authors' MATLAB values](../bench/fixtures/README.md) was 1.377 × 10⁻¹⁴.
The JS oracle had the same error. These are sampled database pairs.

All 16,777,216 RGB colors and 930,969 inspected downsampled pixels matched.
Each JS integration rejected 122 invalid calls. The private checks cover
five native guard failures and two discarded trapped Wasm instances.

[Consumer parity](parity.json) covers four deterministic scores on nine paths.
The [Blood archive](blood-consumers.json) was imported locally and from a
temporary Git repository with a pinned revision. The [npm consumers](js-consumers.json)
ran offline after loading local assets in Node 26.15.1, Chromium 151.0.7922.34,
Firefox 159 and WebKit 26.5. Firefox 153 stalled during launch on this Mac.
The test used an installed Playwright Firefox 159 through `FIREFOX_PATH`.
The [Rust and Tauri clients](rust-consumers.json) used the unpacked crate.
Both the test runtime and a hidden WRY webview invoked the command. Enabling
serde_json's float_roundtrip feature inside the example removed a one-ULP
difference in IPC decoding. The library has no serde or Tauri dependency.

| Distribution | Actual archive bytes | Tar bytes | Tar gzip | Tar Brotli |
|---|---:|---:|---:|---:|
| Blood source | 3,395 | 20,480 | 3,395 | 2,958 |
| Node, two binaries | 24,107 | 83,456 | 24,178 | 20,694 |
| Wasm | 4,832 | 14,848 | 4,853 | 4,161 |
| Cargo | 9,167 | 38,400 | 9,192 | 8,071 |

Tar columns include headers and padding. Recompression uses Node 26
defaults and can differ from npm or Cargo's original compressor.
The [npm installation](packages.json) required 77,148 bytes for Node
and 9,375 bytes for Wasm. The repacked JS reference required 77,375
bytes packed and 321,356 installed. Runtime code alone is larger in Node
at 54,401 bytes on macOS and 23,809 on Linux compared with 20,262 for
the reference ESM. The [Rust host](rust-size.json) grew from 359,744 to
376,944 stripped bytes. The new crate includes both Blood packages and
tests, increasing the archive by 1,230 bytes over the earlier build.

| Browser payload | Raw bytes | gzip | Brotli |
|---|---:|---:|---:|
| ssim.js | 9,231 | 4,019 | 3,525 |
| ESM loader | 2,049 | 1,047 | 953 |
| Wasm SIMD128 | 3,362 | 2,046 | 1,873 |
| Combined | 5,411 | 3,093 | 2,826 |

The [official Node 24.24.0 build](sizes-node24.json) reproduces the
reference sizes with esbuild 0.28.2, complete minified ES2022 exports and
separate compression per asset. [Node 26 with local zlib](sizes-node26.json)
measured 3,060 gzip bytes against 3,950. Raw bytes and Brotli agree.

## Platform limits

The [Linux x64 smoke test](linux.json) and [extended verification](linux-extended.json)
used Debian under QEMU 11.1.0, Node 24.24.0 and glibc 2.41. All four
package hashes match the Mac consumer tests. All 16 shared fixture scores
and 18 additional synthetic scores were exact. The Node addon and Rust
wrapper rejected a guest without AVX2. The native Blood example targets
x86-64-v3 directly. Wasm ran in Linux Node. Guest Cargo, Linux Tauri,
Linux browsers and native Linux performance remain unverified.

The [workflow](../.github/workflows/ci.yml) runs correctness, browser,
package, byte-budget and integration checks separately from the manual
timings. Its hosted runners were not exercised in this local verification.
These measurements predate the [MIT license](../LICENSE). The archive
sizes and hashes describe the files tested at that time. The new packages
include license files and have different hashes.
