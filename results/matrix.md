# Build experiments

blood 0.0.28 (#43475fb3, store vintage #b6a0044a) · darwin arm64 · Node v26.15.1.

The table shows median milliseconds for one preparation and one comparison. Each cell has five warm-ups followed by ten measured trials, shuffled between builds. These short probes guide build selection. Use the [multi-process results](benchmark.md) for speed claims. Native trials call the adapter with preallocated storage. Wasm trials use the loader in Node, including copies. Bytes count the addon or optimized Wasm module only. See [raw trials](matrix.json).

| Target | Kernel | Opt | LTO | Bytes | F=1 | F=2 | F=3 | F=4 | F=8 | Exact / 75 | Max error |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| native | simd | 3 | off | 67696 | 1.580 | 2.370 | 3.519 | 4.382 | 7.767 | 75 | 0.00e+0 |
| native | simd | 3 | thin | 67648 | 1.589 | 2.374 | 3.418 | 4.338 | 7.744 | 75 | 0.00e+0 |
| native | simd | 3 | full | 67648 | 1.584 | 2.408 | 3.466 | 4.535 | 7.816 | 75 | 0.00e+0 |
| native | simd | s | off | 51280 | 2.013 | 2.938 | 4.477 | 5.962 | 10.154 | 75 | 0.00e+0 |
| native | simd | s | thin | 51232 | 1.962 | 2.915 | 4.527 | 5.931 | 10.082 | 75 | 0.00e+0 |
| native | simd | s | full | 51232 | 1.979 | 2.912 | 4.517 | 5.953 | 10.390 | 75 | 0.00e+0 |
| native | simd | z | off | 51280 | 2.086 | 3.255 | 4.934 | 6.658 | 12.701 | 75 | 0.00e+0 |
| native | simd | z | thin | 51280 | 2.104 | 3.264 | 4.958 | 6.673 | 12.921 | 75 | 0.00e+0 |
| native | simd | z | full | 51280 | 2.223 | 3.706 | 5.903 | 7.164 | 14.036 | 75 | 0.00e+0 |
| wasm | simd | 3 | thin | 4260 | 2.483 | 3.371 | 4.541 | 7.483 | 14.617 | 75 | 0.00e+0 |
| wasm | simd | 3 | full | 4213 | 2.499 | 3.332 | 4.572 | 7.507 | 14.632 | 75 | 0.00e+0 |
| wasm | simd | s | thin | 3433 | 2.430 | 3.791 | 6.265 | 7.107 | 14.776 | 75 | 0.00e+0 |
| wasm | simd | s | full | 3370 | 2.563 | 3.832 | 6.230 | 7.138 | 14.628 | 75 | 0.00e+0 |
| wasm | simd | z | thin | 3124 | 2.682 | 4.076 | 6.406 | 7.603 | 15.758 | 75 | 0.00e+0 |
| wasm | simd | z | full | 3096 | 2.656 | 4.051 | 6.473 | 7.646 | 15.656 | 75 | 0.00e+0 |
| native | scalar | 3 | off | 67680 | 3.097 | 3.922 | 5.045 | 13.326 | 37.072 | 75 | 0.00e+0 |
| native | fenced | 3 | off | 67680 | 3.026 | 3.737 | 5.009 | 13.250 | 37.204 | 75 | 0.00e+0 |
| native | auto | 3 | off | 67680 | 0.921 | 1.599 | 2.593 | 7.720 | 25.395 | 75 | 0.00e+0 |
| native | scalarY | 3 | off | 67696 | 1.496 | 2.073 | 3.133 | 8.624 | 26.575 | 75 | 0.00e+0 |
| native | hybrid | 3 | off | 67680 | 1.026 | 1.835 | 2.939 | 3.362 | 6.827 | 75 | 0.00e+0 |
| native | rows | 3 | off | 67712 | 1.640 | 2.393 | 3.490 | 4.529 | 7.994 | 75 | 0.00e+0 |
| native | allTaps | 3 | off | 67696 | 1.692 | 2.441 | 3.508 | 4.540 | 7.889 | 0 | 1.11e-14 |

## Interpretation

- F=1 uses a 291 × 233 inverted synthetic pair. F=2, 3, 4 and 8 use the photo, tiles, UI and rings at JPEG Q85.
- The shipped simd kernel uses eight separate padded Float64 planes. It processes complete four-pixel spans with integer SIMD and falls back at reflected edges and tails. Gaussian passes exploit symmetry and retain center-first addition order.
- scalar uses non-inlined helper calls to inhibit vectorization. Their call overhead is included. fenced leaves the final reduction open to LLVM. auto removes all explicit SIMD and allows the compiler to vectorize. scalarY keeps the explicit Gaussian lanes but removes SIMD luminance. hybrid combines SIMD luminance and compiler-managed filtering.
- rows substitutes two mirrored copies of an 11-line ring for the full horizontal temporary, keeping the same allocation to isolate access costs. allTaps multiplies each tap individually, changing rounding. These variants are generated only by the private harness.
- Blood rejects LTO off for Wasm release builds. The smallest Wasm choice is z with full LTO. Native macOS uses s with ThinLTO. Linux and the Rust static archive use s without linker LTO. See [instructions and binary sections](assembly.json).

## Static SIMD instruction sites

| File or experiment | Instructions and counts |
|---|---|
| darwin-arm64.node | mul.4s × 1, mla.4s × 2, fmul.2d × 6, fadd.2d × 4 |
| linux-x64.node | vpmulld × 3, vmulpd × 3, vaddpd × 2 |
| ssim.wasm | i32x4.mul × 3, f64x2.mul × 6, f64x2.add × 4 |
| scalar | mul.4s × 0, mla.4s × 0, fmul.2d × 0, fadd.2d × 0 |
| auto | mul.4s × 0, mla.4s × 0, fmul.2d × 31, fadd.2d × 42 |
| simd | mul.4s × 1, mla.4s × 2, fmul.2d × 36, fadd.2d × 52 |

These are selected static sites from llvm-objdump, not runtime counters. Only the shipped Wasm module and the two native addons enter the package checks.
