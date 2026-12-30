# Build experiments

blood 0.0.28 (#43475fb3, store vintage #b6a0044a) · darwin arm64 · Node v26.15.1.

The table shows median milliseconds for one preparation and one comparison. Each cell has five warm-ups followed by ten measured trials, shuffled between builds. These short probes guide build selection. Use the [multi-process results](benchmark.md) for speed claims. Native trials call the adapter with preallocated storage. Wasm trials use the loader in Node, including copies. Bytes count the addon or optimized Wasm module only. See [raw trials](matrix.json).

| Target | Kernel | Opt | LTO | Bytes | F=1 | F=2 | F=3 | F=4 | F=8 | Exact / 75 | Max error |
|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| native | simd | 3 | off | 67696 | 1.766 | 2.359 | 3.468 | 4.586 | 7.801 | 75 | 0.00e+0 |
| native | simd | 3 | thin | 67648 | 1.672 | 2.403 | 3.380 | 4.639 | 7.869 | 75 | 0.00e+0 |
| native | simd | 3 | full | 67648 | 1.619 | 2.398 | 3.356 | 4.532 | 7.947 | 75 | 0.00e+0 |
| native | simd | s | off | 51280 | 2.135 | 3.025 | 4.382 | 5.966 | 10.220 | 75 | 0.00e+0 |
| native | simd | s | thin | 51232 | 2.066 | 2.938 | 4.461 | 6.075 | 10.416 | 75 | 0.00e+0 |
| native | simd | s | full | 51232 | 2.028 | 2.951 | 4.476 | 6.050 | 10.160 | 75 | 0.00e+0 |
| native | simd | z | off | 51280 | 2.256 | 3.251 | 5.028 | 6.694 | 12.842 | 75 | 0.00e+0 |
| native | simd | z | thin | 51280 | 2.105 | 3.327 | 4.774 | 6.865 | 12.872 | 75 | 0.00e+0 |
| native | simd | z | full | 51280 | 2.296 | 3.706 | 6.004 | 7.350 | 14.041 | 75 | 0.00e+0 |
| wasm | simd | 3 | thin | 4216 | 2.767 | 3.287 | 4.535 | 7.492 | 14.728 | 75 | 0.00e+0 |
| wasm | simd | 3 | full | 4170 | 2.702 | 3.330 | 4.402 | 7.484 | 14.682 | 75 | 0.00e+0 |
| wasm | simd | s | thin | 3434 | 2.535 | 3.774 | 6.209 | 7.049 | 14.704 | 75 | 0.00e+0 |
| wasm | simd | s | full | 3362 | 2.631 | 3.863 | 6.060 | 7.239 | 14.847 | 75 | 0.00e+0 |
| wasm | simd | z | thin | 3120 | 2.944 | 4.050 | 6.459 | 7.785 | 16.140 | 75 | 0.00e+0 |
| wasm | simd | z | full | 3092 | 2.940 | 4.066 | 6.446 | 7.818 | 16.074 | 75 | 0.00e+0 |
| native | scalar | 3 | off | 67696 | 3.123 | 3.838 | 4.967 | 13.350 | 36.909 | 75 | 0.00e+0 |
| native | fenced | 3 | off | 67680 | 3.552 | 3.803 | 4.948 | 13.839 | 36.932 | 75 | 0.00e+0 |
| native | auto | 3 | off | 67680 | 0.976 | 1.547 | 2.635 | 7.749 | 25.883 | 75 | 0.00e+0 |
| native | scalarY | 3 | off | 67696 | 1.614 | 2.103 | 3.171 | 8.784 | 26.226 | 75 | 0.00e+0 |
| native | hybrid | 3 | off | 67680 | 1.085 | 1.825 | 2.859 | 3.609 | 6.802 | 75 | 0.00e+0 |
| native | rows | 3 | off | 67712 | 1.734 | 2.370 | 3.412 | 4.860 | 7.874 | 75 | 0.00e+0 |
| native | allTaps | 3 | off | 67696 | 1.756 | 2.481 | 3.417 | 4.705 | 8.008 | 0 | 1.11e-14 |

## Interpretation

- F=1 uses a 291 × 233 inverted synthetic pair. F=2, 3, 4 and 8 use the photo, tiles, UI and rings at JPEG Q85.
- The shipped simd kernel uses eight separate padded Float64 planes. It processes complete four-pixel spans with integer SIMD and falls back at reflected edges and tails. Gaussian passes exploit symmetry and retain center-first addition order.
- scalar uses non-inlined helper calls to inhibit vectorization. Their call overhead is included. fenced leaves the final reduction open to LLVM. auto removes all explicit SIMD and allows the compiler to vectorize. scalarY keeps the explicit Gaussian lanes but removes SIMD luminance. hybrid combines SIMD luminance and compiler-managed filtering.
- rows substitutes two mirrored copies of an 11-line ring for the full horizontal temporary, keeping the same allocation to isolate access costs. allTaps multiplies each tap individually, changing rounding. These variants are generated only by the private harness.
- Blood rejects LTO off for Wasm release builds. The smallest Wasm choice is z with full LTO. We ship s with full LTO after the [Chromium comparison](wasm-options.md). Native macOS uses s with ThinLTO. Linux and the Rust static archive use s without linker LTO. See [instructions and binary sections](assembly.json).

## Static SIMD instruction sites

| File or experiment | Instructions and counts |
|---|---|
| darwin-arm64.node | mul.4s × 1, mla.4s × 2, fmul.2d × 6, fadd.2d × 4 |
| linux-x64.node | vpmulld × 3, vmulpd × 3, vaddpd × 2 |
| ssim.wasm | i32x4.mul × 3, f64x2.mul × 6, f64x2.add × 4 |
| scalar | mul.4s × 0, mla.4s × 0, fmul.2d × 0, fadd.2d × 0 |
| auto | mul.4s × 0, mla.4s × 0, fmul.2d × 34, fadd.2d × 42 |
| simd | mul.4s × 1, mla.4s × 2, fmul.2d × 36, fadd.2d × 52 |

These are selected static sites from llvm-objdump, not runtime counters. Only the shipped Wasm module and the two native addons enter the package checks.
