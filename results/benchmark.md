# Bulk comparison timings

Each row covers one original and the indicated number of already decoded variants. Times are median milliseconds for the whole series. The prepared path includes one preparation per series. Hot throughput uses an existing reference. Browser times include copies into Wasm.

See [timings](timings.csv) for p50, empirical p95, median absolute deviation and variants per second, [paired ratios](ratios.csv) for all comparisons, [setup](setup.csv) for storage and first calls, and [scores](scores.csv) for every file.

## node

v26.15.1 · Apple M2 Pro · darwin · arm64 · 27.2.0

Median cold imports across three launches took 1.649 ms for ssim.js and 2.230 ms for Blood.

Peak RSS by process in KiB (Node process.resourceUsage().maxRSS, KiB) 1326416 / 1609696 / 1576928. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | 5.312 | 2.967 | 2.962 | 604.526 | 1.744 [1.430, 2.126] | 1.004 [0.973, 1.035] |
| photo | 2 | 10.602 | 5.965 | 4.705 | 610.349 | 2.303 [1.852, 2.863] | 1.321 [1.245, 1.401] |
| photo | 4 | 21.488 | 12.204 | 8.006 | 599.584 | 2.622 [2.047, 3.359] | 1.500 [1.449, 1.552] |
| photo | 8 | 38.103 | 23.823 | 14.526 | 600.589 | 2.579 [2.463, 2.700] | 1.601 [1.403, 1.826] |
| photo | 16 | 75.813 | 47.661 | 27.988 | 603.346 | 2.720 [2.711, 2.728] | 1.680 [1.549, 1.822] |
| photo | 32 | 154.532 | 100.919 | 55.200 | 604.304 | 2.844 [2.296, 3.523] | 1.811 [1.559, 2.103] |
| ui | 1 | 20.301 | 6.126 | 6.176 | 293.625 | 3.279 [3.132, 3.434] | 0.991 [0.954, 1.029] |
| ui | 2 | 40.318 | 12.226 | 9.491 | 294.331 | 4.352 [3.857, 4.911] | 1.315 [1.218, 1.419] |
| ui | 4 | 80.810 | 24.538 | 16.604 | 283.980 | 4.839 [4.417, 5.301] | 1.430 [1.304, 1.569] |
| ui | 8 | 159.883 | 48.746 | 29.877 | 297.013 | 5.529 [4.898, 6.242] | 1.632 [1.543, 1.726] |
| ui | 16 | 327.249 | 97.996 | 57.538 | 292.806 | 5.651 [4.114, 7.761] | 1.621 [1.273, 2.065] |
| ui | 32 | 715.884 | 225.813 | 127.581 | 286.065 | 5.907 [5.141, 6.787] | 1.776 [1.692, 1.865] |
| tiles | 1 | 7.641 | 4.722 | 4.914 | 397.542 | 1.651 [1.422, 1.916] | 1.013 [0.946, 1.086] |
| tiles | 2 | 14.915 | 9.942 | 7.607 | 393.114 | 2.001 [1.944, 2.060] | 1.336 [1.150, 1.553] |
| tiles | 4 | 32.302 | 21.154 | 13.397 | 345.201 | 2.324 [2.114, 2.555] | 1.562 [1.447, 1.685] |
| tiles | 8 | 67.320 | 41.541 | 24.115 | 372.488 | 2.882 [2.218, 3.746] | 1.822 [1.333, 2.488] |
| tiles | 16 | 118.186 | 74.688 | 42.665 | 402.823 | 2.861 [2.382, 3.437] | 1.755 [1.566, 1.967] |
| tiles | 32 | 241.751 | 162.959 | 84.781 | 405.649 | 2.761 [2.581, 2.953] | 1.869 [1.559, 2.241] |
| rings | 1 | 66.222 | 10.965 | 11.208 | 178.058 | 5.655 [5.509, 5.805] | 0.942 [0.934, 0.949] |
| rings | 2 | 127.989 | 22.233 | 16.499 | 175.494 | 8.066 [6.147, 10.584] | 1.386 [1.177, 1.632] |
| rings | 4 | 263.339 | 44.057 | 28.417 | 174.338 | 8.334 [6.744, 10.297] | 1.491 [1.230, 1.807] |
| rings | 8 | 511.195 | 84.464 | 50.323 | 180.353 | 9.642 [8.915, 10.427] | 1.641 [1.370, 1.967] |
| rings | 16 | 1016.732 | 174.311 | 94.307 | 173.237 | 11.129 [8.391, 14.760] | 1.826 [1.679, 1.985] |
| rings | 32 | 2176.998 | 369.279 | 198.057 | 181.719 | 10.503 [9.111, 12.109] | 1.836 [1.760, 1.915] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 396/396 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 34020/34020 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## browser

161.0.8219.4 · Apple M2 Pro · darwin · arm64 · 27.2.0

Median cold imports across three launches took 1.040 ms for ssim.js and 0.935 ms for Blood. Fetching the Wasm bytes over loopback took 1.430 ms and initialization took 0.305 ms.

Peak RSS by process in KiB (Largest Chromium renderer RSS sampled every 250 ms, KiB) 1464000 / 1363488 / 1374304. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | 4.472 | 3.322 | 3.305 | 531.915 | 1.354 [1.316, 1.393] | 1.000 [0.989, 1.012] |
| photo | 2 | 9.073 | 6.675 | 5.197 | 535.117 | 1.766 [1.737, 1.795] | 1.290 [1.260, 1.320] |
| photo | 4 | 18.285 | 13.415 | 8.997 | 537.634 | 2.022 [1.955, 2.091] | 1.497 [1.487, 1.507] |
| photo | 8 | 35.993 | 26.557 | 16.358 | 536.373 | 2.204 [2.155, 2.254] | 1.621 [1.618, 1.624] |
| photo | 16 | 71.965 | 53.190 | 31.415 | 537.996 | 2.289 [2.269, 2.308] | 1.701 [1.678, 1.725] |
| photo | 32 | 144.717 | 106.422 | 61.348 | 537.612 | 2.355 [2.312, 2.399] | 1.735 [1.718, 1.753] |
| ui | 1 | 20.780 | 8.693 | 8.822 | 208.333 | 2.372 [2.336, 2.409] | 1.000 [0.973, 1.027] |
| ui | 2 | 41.432 | 17.448 | 13.455 | 209.205 | 3.078 [3.014, 3.144] | 1.294 [1.282, 1.307] |
| ui | 4 | 83.290 | 34.787 | 22.963 | 209.671 | 3.633 [3.617, 3.649] | 1.516 [1.497, 1.536] |
| ui | 8 | 165.053 | 69.250 | 41.657 | 211.221 | 3.949 [3.920, 3.979] | 1.654 [1.648, 1.661] |
| ui | 16 | 330.668 | 138.583 | 79.852 | 209.781 | 4.140 [4.092, 4.190] | 1.739 [1.706, 1.772] |
| ui | 32 | 664.063 | 279.128 | 155.318 | 210.835 | 4.263 [4.195, 4.332] | 1.790 [1.758, 1.823] |
| tiles | 1 | 7.290 | 4.680 | 4.700 | 396.040 | 1.552 [1.500, 1.605] | 1.004 [0.950, 1.061] |
| tiles | 2 | 14.245 | 9.293 | 7.220 | 393.507 | 1.992 [1.931, 2.054] | 1.289 [1.280, 1.297] |
| tiles | 4 | 28.947 | 18.767 | 12.348 | 396.825 | 2.393 [2.246, 2.550] | 1.543 [1.447, 1.646] |
| tiles | 8 | 57.425 | 37.223 | 22.345 | 393.604 | 2.564 [2.533, 2.596] | 1.658 [1.606, 1.713] |
| tiles | 16 | 114.005 | 74.205 | 42.500 | 394.307 | 2.681 [2.669, 2.692] | 1.744 [1.736, 1.753] |
| tiles | 32 | 228.132 | 148.973 | 83.107 | 398.245 | 2.747 [2.722, 2.772] | 1.797 [1.784, 1.810] |
| rings | 1 | 62.860 | 16.275 | 16.325 | 117.578 | 3.857 [3.809, 3.906] | 0.998 [0.989, 1.007] |
| rings | 2 | 125.243 | 32.308 | 24.613 | 117.526 | 5.087 [4.916, 5.263] | 1.310 [1.282, 1.339] |
| rings | 4 | 250.550 | 65.030 | 41.883 | 116.985 | 5.976 [5.852, 6.103] | 1.551 [1.536, 1.566] |
| rings | 8 | 501.405 | 130.000 | 76.153 | 117.049 | 6.509 [6.170, 6.868] | 1.690 [1.628, 1.755] |
| rings | 16 | 1015.367 | 262.638 | 145.978 | 114.292 | 6.930 [6.767, 7.097] | 1.824 [1.762, 1.887] |
| rings | 32 | 2054.358 | 531.890 | 287.670 | 114.443 | 7.071 [6.855, 7.293] | 1.841 [1.794, 1.889] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 396/396 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 34020/34020 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## rust

rustc 1.99.1 (58cf8f9c3 2026-10-13) · Apple M2 Pro · darwin · arm64 · 27.2.0

Launching a fresh, empty benchmark process took a median 3.109 ms.

Peak RSS by process in KiB (/usr/bin/time child high-water RSS in KiB including decoded images) 1398992 / 1358016 / 1388432. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | — | 2.911 | 2.929 | 620.091 | — | 0.993 [0.975, 1.011] |
| photo | 2 | — | 5.915 | 4.578 | 609.153 | — | 1.284 [1.217, 1.354] |
| photo | 4 | — | 11.907 | 7.851 | 602.631 | — | 1.511 [1.492, 1.530] |
| photo | 8 | — | 23.816 | 14.650 | 605.872 | — | 1.563 [1.283, 1.904] |
| photo | 16 | — | 47.642 | 27.844 | 606.751 | — | 1.718 [1.692, 1.744] |
| photo | 32 | — | 98.639 | 56.319 | 588.862 | — | 1.756 [1.703, 1.810] |
| ui | 1 | — | 6.359 | 6.319 | 291.103 | — | 1.047 [0.846, 1.295] |
| ui | 2 | — | 12.802 | 9.777 | 292.866 | — | 1.350 [1.231, 1.480] |
| ui | 4 | — | 25.364 | 16.788 | 290.682 | — | 1.524 [1.477, 1.573] |
| ui | 8 | — | 49.363 | 30.173 | 289.226 | — | 1.642 [1.582, 1.704] |
| ui | 16 | — | 99.360 | 57.822 | 217.087 | — | 1.779 [1.633, 1.939] |
| ui | 32 | — | 214.108 | 118.218 | 290.155 | — | 1.767 [1.667, 1.873] |
| tiles | 1 | — | 4.634 | 4.708 | 388.246 | — | 1.030 [0.873, 1.215] |
| tiles | 2 | — | 10.068 | 7.536 | 367.006 | — | 1.305 [1.188, 1.434] |
| tiles | 4 | — | 19.940 | 12.638 | 300.177 | — | 1.482 [1.248, 1.761] |
| tiles | 8 | — | 38.527 | 23.120 | 397.465 | — | 1.678 [1.624, 1.733] |
| tiles | 16 | — | 90.534 | 50.851 | 344.974 | — | 1.706 [1.410, 2.065] |
| tiles | 32 | — | 146.919 | 81.113 | 408.665 | — | 1.791 [1.683, 1.906] |
| rings | 1 | — | 10.792 | 10.762 | 182.806 | — | 1.048 [0.803, 1.367] |
| rings | 2 | — | 21.817 | 16.773 | 173.493 | — | 1.295 [1.231, 1.363] |
| rings | 4 | — | 42.741 | 27.584 | 176.997 | — | 1.491 [1.255, 1.772] |
| rings | 8 | — | 83.572 | 48.246 | 165.241 | — | 1.647 [1.361, 1.994] |
| rings | 16 | — | 168.805 | 93.409 | 179.068 | — | 1.796 [1.742, 1.851] |
| rings | 32 | — | 341.588 | 181.905 | 181.764 | — | 1.881 [1.746, 2.026] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 396/396 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 34020/34020 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## blood

blood 0.0.28 (#43475fb3, store vintage #b6a0044a) · Apple M2 Pro · darwin · arm64 · 27.2.0

Launching a fresh, empty benchmark process took a median 3.325 ms.

Peak RSS by process in KiB (/usr/bin/time child high-water RSS in KiB including decoded images) 1156640 / 1191520 / 1434848. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | — | 2.983 | 3.014 | 601.594 | — | 0.971 [0.790, 1.192] |
| photo | 2 | — | 5.975 | 4.742 | 610.773 | — | 1.257 [1.190, 1.327] |
| photo | 4 | — | 11.880 | 7.878 | 362.167 | — | 1.477 [1.343, 1.624] |
| photo | 8 | — | 24.015 | 14.667 | 604.583 | — | 1.654 [1.613, 1.697] |
| photo | 16 | — | 49.660 | 30.258 | 606.338 | — | 1.734 [1.595, 1.884] |
| photo | 32 | — | 94.163 | 53.191 | 619.163 | — | 1.750 [1.665, 1.840] |
| ui | 1 | — | 6.012 | 5.991 | 306.631 | — | 1.008 [0.979, 1.038] |
| ui | 2 | — | 12.178 | 9.175 | 302.590 | — | 1.303 [1.180, 1.439] |
| ui | 4 | — | 24.099 | 16.046 | 302.295 | — | 1.489 [1.436, 1.545] |
| ui | 8 | — | 49.076 | 30.141 | 304.423 | — | 1.636 [1.569, 1.707] |
| ui | 16 | — | 103.051 | 56.635 | 301.575 | — | 1.748 [1.483, 2.060] |
| ui | 32 | — | 191.204 | 110.790 | 300.030 | — | 1.712 [1.591, 1.841] |
| tiles | 1 | — | 4.459 | 4.404 | 427.312 | — | 1.014 [0.970, 1.061] |
| tiles | 2 | — | 9.056 | 6.891 | 421.504 | — | 1.336 [1.200, 1.487] |
| tiles | 4 | — | 17.433 | 11.570 | 440.292 | — | 1.610 [1.418, 1.828] |
| tiles | 8 | — | 35.898 | 21.210 | 412.924 | — | 1.731 [1.614, 1.856] |
| tiles | 16 | — | 71.959 | 40.910 | 416.803 | — | 1.713 [1.553, 1.889] |
| tiles | 32 | — | 143.449 | 79.022 | 422.515 | — | 1.830 [1.649, 2.030] |
| rings | 1 | — | 12.044 | 12.499 | 155.479 | — | 0.991 [0.975, 1.007] |
| rings | 2 | — | 28.555 | 22.186 | 140.241 | — | 1.225 [1.014, 1.480] |
| rings | 4 | — | 60.841 | 39.930 | 139.487 | — | 1.469 [1.284, 1.682] |
| rings | 8 | — | 115.568 | 65.972 | 137.506 | — | 1.742 [1.650, 1.838] |
| rings | 16 | — | 192.552 | 108.206 | 157.854 | — | 1.798 [1.666, 1.941] |
| rings | 32 | — | 385.438 | 207.303 | 154.332 | — | 1.821 [1.728, 1.919] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 396/396 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 34020/34020 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

The [standalone Blood heap counters](blood-allocations.csv) report allocation requests and cumulative bytes per operation on the calling thread. They include the result vector. The Blood workspace column uses the first preparation’s observed allocation bytes, including runtime overhead. The independent reservation probe creates a zero-filled Float64 vector of that size.

## Previous and current packages

Both prepared paths ran on the same buffers in each randomized round. Each includes preparation, comparison and disposal. The previous loader and binary hashes are recorded in the raw results.

| Host | Image | N | Previous ms | Current ms | Previous / current [95% CI] | Faster |
|---|---|---:|---:|---:|---:|---|
| node | photo | 1 | 2.975 | 2.962 | 1.015 [0.932, 1.105] | inconclusive |
| node | photo | 2 | 4.749 | 4.705 | 1.045 [0.939, 1.163] | inconclusive |
| node | photo | 4 | 8.116 | 8.006 | 1.007 [0.907, 1.117] | inconclusive |
| node | photo | 8 | 14.432 | 14.526 | 0.997 [0.879, 1.131] | inconclusive |
| node | photo | 16 | 28.047 | 27.988 | 1.012 [0.975, 1.050] | inconclusive |
| node | photo | 32 | 55.613 | 55.200 | 1.023 [0.796, 1.314] | inconclusive |
| node | ui | 1 | 6.171 | 6.176 | 0.998 [0.957, 1.040] | inconclusive |
| node | ui | 2 | 9.500 | 9.491 | 1.012 [0.960, 1.068] | inconclusive |
| node | ui | 4 | 16.408 | 16.604 | 0.981 [0.904, 1.064] | inconclusive |
| node | ui | 8 | 29.826 | 29.877 | 0.998 [0.959, 1.039] | inconclusive |
| node | ui | 16 | 58.632 | 57.538 | 0.981 [0.856, 1.124] | inconclusive |
| node | ui | 32 | 121.335 | 127.581 | 0.978 [0.799, 1.197] | inconclusive |
| browser | photo | 1 | 3.705 | 3.305 | 1.114 [1.106, 1.122] | current |
| browser | photo | 2 | 5.755 | 5.197 | 1.117 [1.095, 1.140] | current |
| browser | photo | 4 | 9.815 | 8.997 | 1.092 [1.071, 1.113] | current |
| browser | photo | 8 | 18.033 | 16.358 | 1.101 [1.086, 1.117] | current |
| browser | photo | 16 | 34.388 | 31.415 | 1.090 [1.063, 1.117] | current |
| browser | photo | 32 | 67.180 | 61.348 | 1.096 [1.085, 1.107] | current |
| browser | ui | 1 | 8.920 | 8.822 | 1.020 [0.990, 1.051] | inconclusive |
| browser | ui | 2 | 13.725 | 13.455 | 1.022 [1.002, 1.042] | current |
| browser | ui | 4 | 23.348 | 22.963 | 1.019 [1.011, 1.027] | current |
| browser | ui | 8 | 42.650 | 41.657 | 1.018 [0.998, 1.039] | inconclusive |
| browser | ui | 16 | 81.158 | 79.852 | 1.015 [1.002, 1.028] | current |
| browser | ui | 32 | 159.527 | 155.318 | 1.023 [1.009, 1.037] | current |

The [historical comparison](historical.csv) covers earlier three-process medians for identical decoded inputs, host CPU and runtime version through 16 variants. Separate sessions are descriptive only. The earlier implementation had no standalone Blood integration.

The [previous Rust library](rust-before.csv) from d7a2a549f98e74f5a93553804ad50bb3cc285761 was rebuilt for 32 candidates with the same driver and rustc 1.99.1 (58cf8f9c3 2026-10-13). These are separate runs. Peak RSS for the earlier implementation was 1113648 / 1155232 / 1164832 KiB. Maximum absolute error was 0.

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
| node | photo | 0.997430768 | 2.957 | 3.959 |
| node | ui | 0.999277458 | 14.525 | 25.928 |
| node | tiles | 0.993941901 | 4.779 | 5.787 |
| node | rings | 0.999915862 | 41.264 | 46.368 |
| browser | photo | 0.997430768 | 2.482 | 2.670 |
| browser | ui | 0.999277458 | 13.173 | 27.625 |
| browser | tiles | 0.993941901 | 4.310 | 4.690 |
| browser | rings | 0.999915862 | 44.683 | 46.220 |

## Method

Three fresh processes ran sequentially per host, each with five warm-up rounds and ten measured rounds per case. The single candidate is JPEG Q85. Larger groups take the first N manifest variants. Each round randomizes the main methods and uses one shared candidate permutation. Hot throughput is a separate measurement. Every score is checked within 1e-10 of the public default ssim.js 5.0.1 result.

Ratios are geometric means of paired series times. The 95% Student t intervals use the three process means of log ratios as independent observations (two degrees of freedom). An interval touching 1 is inconclusive. These per-comparison intervals assume approximately normal process means. Three processes give limited precision. No intervals compare different hosts.

Cold imports use fresh processes with no attempt to evict the filesystem cache. Browser imports include transfer over loopback. The setup table separates raw storage reservation from first preparation at each size and repeated preparations. The reservation probe uses a new Float64Array, a separate Wasm memory with page growth or the Rust Workspace constructor. Page commitment may be lazy.

Peak RSS covers a whole process across all cases and includes decoded images. Renderer RSS samples can miss short spikes. The main series exclude codec work, file I/O, fixture transfer and process launch.
