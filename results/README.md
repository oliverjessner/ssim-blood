# SSIM Blood measurements

The main comparison uses the [public ssim.js 5.0.1 API](https://github.com/obartra/ssim/tree/v5.0.1/src)
and predecoded, byte-identical RGBA8 fixtures. The [npm version list](ssim-versions.json)
ends at 5.0.1 on 2026-12-30. A [replay of the supplied prototype](baseline/README.md)
preceded these measurements. The original [Linux results](../ssim/results/report.md)
are preserved separately.

## Correctness

The [validation run](validation.json) checked 202 pairs on seven paths
(Node and Wasm single, prepared and batch, plus the Rust host). All 1,414
recorded values were bit-identical to ssim.js. The maximum absolute error
was 0 and there were no non-finite results. The Rust host additionally checks
its other two entry points against each recorded batch. The 22-bit formula
and the native conversion each matched all 16,777,216 RGB colors. All
930,969 directly inspected reduced luminances matched, including partial
boundary boxes. The two JS adapters each rejected 122 invalid calls. Five
private Node-API guard cases and two intentionally trapped Wasm instances
were exercised.

For 18 stratified LIVE and IVC pairs, the largest absolute difference from
the [authors' published MATLAB results](https://ece.uwaterloo.ca/~z70wang/research/ssim/)
was 1.377 × 10⁻¹⁴. None of the 18 was bit-identical to MATLAB. The same
delta occurred for the JS oracle. This is a sample, not the complete
databases. See [data provenance and arithmetic](../bench/fixtures/README.md).

## BulkPixel workload on Apple M2 Pro

The [paired results](benchmark.md) cover three fresh processes per host,
five warm-ups and ten measured series per process, four motifs and N of
1, 2, 4, 8 and 16. The timer includes original preparation. All methods
run sequentially with matching candidate orders. A ratio above one favors
the prepared path. These are geometric means of paired ratios with 95%
intervals across process means. The p50 values are milliseconds for the
whole series.

| Host and 16 variants | ssim.js p50 | Recomputed p50 | Prepared p50 | JS / prepared [95% CI] |
|---|---:|---:|---:|---:|
| Node photo | 75.66 | 47.14 | 27.74 | 2.74 [2.36, 3.17] |
| Node Full HD UI | 317.15 | 96.68 | 56.27 | 5.73 [5.49, 5.99] |
| Node 4K rings | 967.21 | 164.86 | 91.48 | 10.85 [9.97, 11.80] |
| Chromium photo | 71.05 | 57.36 | 33.61 | 2.12 [2.10, 2.14] |
| Chromium Full HD UI | 328.38 | 140.06 | 80.77 | 4.06 [4.04, 4.09] |
| Chromium 4K rings | 1004.50 | 266.89 | 148.24 | 6.81 [6.67, 6.95] |

Prepared comparisons were faster than the JS oracle in all 20 cases on each
JS host. The first consistent cache benefit over recomputing the original
was at two candidates for all four motifs on Node, Chromium and Rust. A single
candidate has no reuse opportunity. Comparisons include copying into Wasm.
The harness checks every returned value, including warm-ups. It reports the
different Weber profile separately. Timing results on other CPUs may differ.

Among the original and the 16 tested photo files, **WebP Q50 at 19,290 bytes**
was smallest above 0.98 (SSIM 0.983566537). The original PNG won on the
synthetic dashboard and checkerboard. These examples apply to the exact
[encoder settings and fixtures](../bench/data/manifest.json) used here.
They provide no guarantee about visible artifacts. The synthetic 4K zone
plate is particularly sensitive to downsampling.

## Size and compilation

The [official Node 24.24.0 measurement](sizes-node24.json) reproduces the
reference values with esbuild 0.28.2, complete ES2022 ESM exports, minification,
no source maps and no legal comments. Loader and Wasm are separately compressed.

| Browser | Raw bytes | gzip | Brotli |
|---|---:|---:|---:|
| ssim.js | 9,231 | 4,019 | 3,525 |
| Loader | 2,049 | 1,047 | 953 |
| Wasm | 3,096 | 1,895 | 1,751 |
| Combined | **5,145** | **2,942** | **2,704** |

[Node 26.15.1 with zlib 1.2.12](sizes-node26.json) produced 3,950 gzip bytes
for the same reference bytes and 2,918 for the combined payload. The SHA-256
values are identical across compressors for each uncompressed component.

| [Offline npm installation](packages.json) | Packed | Installed | Runtime files on disk |
|---|---:|---:|---:|
| ssim.js 5.0.1, locally repacked | 77,375 | 321,356 | 20,262 ESM |
| Node with both binaries | 23,927 | 76,764 | 54,401 Mac or 23,425 Linux |
| Wasm package | 4,682 | 9,109 | 7,114 before bundling |

The installed total sums package files, excluding filesystem allocation
overhead. Each Node runtime figure includes the two unbundled JS files and
only its required binary. The complete tarball and installed footprint are
smaller than ssim.js. The required code on disk is **larger** by 34,139
bytes on macOS and 3,163 on Linux. File sets and features differ. This is
separate from the browser ESM budget.

The [Rust package probe](rust-size.json) measured a 7,937-byte crate with
no dependency edges. A stripped host increased from 353,664 to 370,832 bytes
when it actually prepared and compared images, a 17,168-byte delta. There
was no numeric Rust size threshold. The crate compiled and passed release
tests from the unpacked archive. The example Tauri command was excluded
from doctests. No Tauri application was built.

## Profiling and remaining gaps

- [Build matrix](matrix.md) and [disassembly](assembly.json). Removing
  non-API exports and stripping local symbols reduced the Mac addon from
  188,104 bytes in the original replay to 67,696 in the current opt 3
  build. Opt s with ThinLTO brought it to 51,232. Mach-O segments start
  at 16 KiB boundaries. Its text section alone is 10,728 bytes. Further
  shrinking the code does not necessarily remove a page. Linux uses
  section garbage collection, hidden static symbols and a stripped ELF.
- Wasm release builds require LTO. Full LTO and opt z minimized bytes.
  Discarding unused allocator exports and eliminating dead code reduced
  this module from 5,136 to 3,096 bytes. The kernel uses no heap and works
  in host-reserved pages beyond initial linear memory.
- For large factors the scalar RGB conversion was expensive. At F=8 the
  opt 3 probe took 26.58 ms with scalar luminance and 7.77 ms using SIMD
  spans. An 11-row ring tested at 7.99 ms. At F=2 no full four-pixel spans
  fit within a box. The compiler-managed filter was quicker on this host.
  The selected smaller builds beat the JS oracle but cost time compared
  with the prototype on some cases. For example the 16-image Node UI
  median went from 47.14 to 56.27 ms across the two different protocols.
- The [independent Rust baseline](native.md) implements the same profile
  and caches its own reference. Its results are bit-identical. It beat
  the size-optimized Blood crate in all ten tested comparisons. At N=16
  the photo took 11.12 ms versus 27.92 ms with Blood. The UI took 43.83
  versus 57.40 ms. Switching to [opt 3](native-speed.md) brought Blood to
  23.18 and 45.92 ms. The latter comparison was inconclusive. An
  [experimental hybrid](native-hybrid.md) retained SIMD luminance and let
  LLVM vectorize the other passes. At N=16 Blood took 17.21 ms for the
  photo versus Rust's 11.44, and 31.69 ms for the UI versus Rust's 42.57.
  Its UI result at N=2 was inconclusive. The two experiments live in the
  private harness only. A single shared implementation and the smaller
  build meeting the JS target were retained. No general native speed
  advantage is established.

## Memory and test boundaries

The shared workspace for the Full HD UI is 8,294,656 bytes. The browser
also copies 8,294,400 input bytes per image. The 4K case has the same
reduced dimensions and uses 33,177,600 input bytes per image. Batch output
grows from 8 to 128 bytes for N=1 to 16. The [isolated high-water
probe](storage.json) held two buffers fixed. For the 4K pair, peak process
RSS in KiB was 119,696 and 120,224 in native Node, 155,392 and 155,072
with Wasm in Node. These are individual runs, not precise per-allocation
measurements. The [main process peaks](setup.csv) include all decoded
variants. The Chromium renderer was sampled at 250 ms intervals.

| Target and comparison | Correctness | Speed | Size | External dependencies |
|---|---|---|---|---|
| Node ARM64 vs JS | Exact | Faster in 20/20 prepared cases | Smaller npm package, larger required code | 0 |
| Chromium ARM64 vs JS | Exact | Faster in 20/20 prepared cases | Below all three budgets | 0 |
| Rust ARM64 vs pairwise Blood | Exact | Consistent benefit from N=2 | Host delta measured | 0 |
| Rust ARM64 vs in-house Rust | Exact | Slower in 10/10 cases | No equivalent package target | 0 |
| Linux x64 Node, Rust, Wasm in Node | Six exact pairs each | Unmeasured | Node binary measured | 0 |

All timings used an Apple M2 Pro on macOS 27.2.1, Node 26.15.1,
Chromium Headless 161.0.8219.4 and rustc 1.93.0. Builds used Blood 0.0.28,
Apple Clang 21 and LLD 23.1.1 for Wasm. Codec versions are in the manifest.
The [Linux x64 smoke test](linux-extended.json) used Debian under QEMU,
glibc 2.41, Node 24.24.0 and a cross-built Rust executable. Node and Rust
rejected a guest with AVX2 disabled. Native Linux timings, a Linux browser
and a native Linux Cargo build remain unverified. Emulation was excluded
from speed comparisons. [Reproduction steps](../bench/README.md) include
the optional Linux checks. CI is configured and has no hard timing limits.
