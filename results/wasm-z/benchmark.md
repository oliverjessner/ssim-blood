# Bulk comparison timings

Each row covers one original and the indicated number of already decoded variants. Times are median milliseconds for the whole series. The prepared path includes one preparation per series. Hot throughput uses an existing reference. Browser times include copies into Wasm.

See [timings](timings.csv) for p50, empirical p95, median absolute deviation and variants per second, [paired ratios](ratios.csv) for all comparisons, [setup](setup.csv) for storage and first calls, and [scores](scores.csv) for every file.

## browser

161.0.8219.4 · Apple M2 Pro · darwin · arm64 · 27.2.0

Median cold imports across three launches took 1.095 ms for ssim.js and 0.785 ms for Blood. Fetching the Wasm bytes over loopback took 1.160 ms and initialization took 0.300 ms.

Peak RSS by process in KiB (Largest Chromium renderer RSS sampled every 250 ms, KiB) 1385888 / 1425280 / 1635888. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | 4.443 | 3.640 | 3.563 | 495.049 | 1.253 [1.203, 1.304] | 1.014 [0.996, 1.032] |
| photo | 2 | 8.947 | 7.185 | 5.615 | 497.512 | 1.596 [1.570, 1.624] | 1.280 [1.228, 1.334] |
| photo | 4 | 17.650 | 14.342 | 9.515 | 502.197 | 1.845 [1.823, 1.867] | 1.501 [1.493, 1.510] |
| photo | 8 | 35.503 | 28.817 | 17.665 | 506.730 | 2.021 [1.993, 2.048] | 1.631 [1.624, 1.638] |
| photo | 16 | 70.578 | 57.568 | 33.563 | 491.438 | 2.121 [2.084, 2.158] | 1.717 [1.684, 1.750] |
| photo | 32 | 142.680 | 115.700 | 66.737 | 494.018 | 2.142 [2.125, 2.158] | 1.733 [1.722, 1.743] |
| ui | 1 | 20.460 | 8.788 | 8.845 | 205.656 | 2.300 [2.216, 2.388] | 0.990 [0.967, 1.014] |
| ui | 2 | 40.850 | 17.743 | 13.737 | 201.157 | 2.981 [2.921, 3.042] | 1.285 [1.281, 1.289] |
| ui | 4 | 83.070 | 36.060 | 23.870 | 201.435 | 3.491 [3.438, 3.544] | 1.512 [1.495, 1.530] |
| ui | 8 | 165.250 | 71.372 | 43.253 | 205.748 | 3.831 [3.810, 3.851] | 1.656 [1.649, 1.663] |
| ui | 16 | 331.143 | 143.377 | 82.770 | 201.829 | 3.997 [3.957, 4.038] | 1.738 [1.706, 1.771] |
| ui | 32 | 666.398 | 288.942 | 162.665 | 203.575 | 4.110 [4.009, 4.214] | 1.777 [1.762, 1.793] |
| tiles | 1 | 7.125 | 4.997 | 4.963 | 367.647 | 1.443 [1.424, 1.462] | 1.005 [0.991, 1.019] |
| tiles | 2 | 14.255 | 9.950 | 7.672 | 366.804 | 1.847 [1.824, 1.871] | 1.292 [1.275, 1.310] |
| tiles | 4 | 28.885 | 20.172 | 13.247 | 366.049 | 2.175 [2.171, 2.179] | 1.515 [1.492, 1.538] |
| tiles | 8 | 57.638 | 40.095 | 24.090 | 368.621 | 2.383 [2.376, 2.389] | 1.661 [1.636, 1.687] |
| tiles | 16 | 113.997 | 79.970 | 45.625 | 366.972 | 2.500 [2.468, 2.532] | 1.751 [1.741, 1.760] |
| tiles | 32 | 229.358 | 160.300 | 89.328 | 367.816 | 2.577 [2.563, 2.591] | 1.797 [1.785, 1.810] |
| rings | 1 | 62.860 | 16.928 | 17.070 | 111.328 | 3.704 [3.577, 3.834] | 0.997 [0.992, 1.001] |
| rings | 2 | 125.665 | 34.070 | 26.092 | 111.826 | 4.812 [4.736, 4.889] | 1.312 [1.266, 1.359] |
| rings | 4 | 252.885 | 68.035 | 43.803 | 110.819 | 5.788 [5.708, 5.870] | 1.557 [1.521, 1.594] |
| rings | 8 | 499.970 | 134.427 | 79.015 | 113.810 | 6.353 [6.281, 6.427] | 1.705 [1.690, 1.721] |
| rings | 16 | 1001.252 | 270.037 | 149.030 | 112.686 | 6.720 [6.630, 6.812] | 1.806 [1.800, 1.813] |
| rings | 32 | 1993.200 | 538.953 | 289.947 | 112.644 | 6.892 [6.782, 7.005] | 1.859 [1.850, 1.869] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 396/396 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 34020/34020 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## Previous and current packages

Both prepared paths ran on the same buffers in each randomized round. Each includes preparation, comparison and disposal. The previous loader and binary hashes are recorded in the raw results.

| Host | Image | N | Previous ms | Current ms | Previous / current [95% CI] | Faster |
|---|---|---:|---:|---:|---:|---|
| browser | photo | 1 | 3.572 | 3.563 | 1.007 [0.994, 1.021] | inconclusive |
| browser | photo | 2 | 5.612 | 5.615 | 0.993 [0.978, 1.008] | inconclusive |
| browser | photo | 4 | 9.540 | 9.515 | 1.002 [0.986, 1.017] | inconclusive |
| browser | photo | 8 | 17.625 | 17.665 | 1.000 [0.989, 1.011] | inconclusive |
| browser | photo | 16 | 33.663 | 33.563 | 1.001 [0.984, 1.019] | inconclusive |
| browser | photo | 32 | 66.460 | 66.737 | 0.996 [0.995, 0.998] | previous |
| browser | ui | 1 | 8.725 | 8.845 | 0.980 [0.946, 1.015] | inconclusive |
| browser | ui | 2 | 13.503 | 13.737 | 0.983 [0.975, 0.991] | previous |
| browser | ui | 4 | 23.635 | 23.870 | 0.989 [0.979, 0.999] | previous |
| browser | ui | 8 | 42.765 | 43.253 | 0.993 [0.985, 1.000] | inconclusive |
| browser | ui | 16 | 81.527 | 82.770 | 1.000 [0.924, 1.083] | inconclusive |
| browser | ui | 32 | 160.925 | 162.665 | 0.986 [0.981, 0.992] | previous |

The [historical comparison](historical.csv) covers earlier three-process medians for identical decoded inputs, host CPU and runtime version through 16 variants. Separate sessions are descriptive only. The earlier implementation had no standalone Blood integration.

## Smallest tested file at SSIM ≥ 0.98

| Image | File | Bytes | Gaussian SSIM |
|---|---|---:|---:|
| photo | webp Q45 | 18356 | 0.982465440 |
| ui | original | 22435 | 1.000000000 |
| tiles | original | 10852 | 1.000000000 |
| rings | jpeg Q15 | 501356 | 0.998910100 |

Selection includes the original and uses the default ssim.js score before rounding. A high score cannot guarantee visually lossless output.

## Separate Weber probe

The legacy Weber profile uses different defaults. These JPEG Q85 results are excluded from Gaussian validation and speed comparisons.

| Host | Image | Weber SSIM | p50 ms | p95 ms |
|---|---|---:|---:|---:|
| browser | photo | 0.997430768 | 2.510 | 2.690 |
| browser | ui | 0.999277458 | 13.278 | 27.275 |
| browser | tiles | 0.993941901 | 4.285 | 4.660 |
| browser | rings | 0.999915862 | 43.513 | 45.435 |

## Method

Three fresh processes ran sequentially per host, each with five warm-up rounds and ten measured rounds per case. The single candidate is JPEG Q85. Larger groups take the first N manifest variants. Each round randomizes the main methods and uses one shared candidate permutation. Hot throughput is a separate measurement. Every score is checked within 1e-10 of the public default ssim.js 5.0.1 result.

Ratios are geometric means of paired series times. The 95% Student t intervals use the three process means of log ratios as independent observations (two degrees of freedom). An interval touching 1 is inconclusive. These per-comparison intervals assume approximately normal process means. Three processes give limited precision. No intervals compare different hosts.

Cold imports use fresh processes with no attempt to evict the filesystem cache. Browser imports include transfer over loopback. The setup table separates raw storage reservation from first preparation at each size and repeated preparations. The reservation probe uses a new Float64Array, a separate Wasm memory with page growth or the Rust Workspace constructor. Page commitment may be lazy.

Peak RSS covers a whole process across all cases and includes decoded images. Renderer RSS samples can miss short spikes. The main series exclude codec work, file I/O, fixture transfer and process launch.
