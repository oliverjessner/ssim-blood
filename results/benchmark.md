# Bulk comparison timings

Each row covers one original and the indicated number of already decoded variants. Times are median milliseconds for the whole series. The prepared path includes one preparation per series. Hot throughput uses an existing reference. Browser times include copies into Wasm.

See [timings](timings.csv) for p50, empirical p95, median absolute deviation and variants per second, [paired ratios](ratios.csv) for all comparisons, [setup](setup.csv) for storage and first calls, and [scores](scores.csv) for every file.

## node

v26.15.1 · Apple M2 Pro · darwin · arm64 · 27.2.0

Median cold imports across three launches took 1.528 ms for ssim.js and 2.672 ms for Blood.

Peak RSS by process in KiB (Node process.resourceUsage().maxRSS, KiB) 786352 / 793904 / 765376. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | 4.781 | 2.901 | 2.953 | 603.432 | 1.604 [1.559, 1.652] | 0.982 [0.926, 1.041] |
| photo | 2 | 9.438 | 5.860 | 4.581 | 585.923 | 2.056 [1.961, 2.155] | 1.278 [1.269, 1.287] |
| photo | 4 | 18.806 | 11.878 | 7.886 | 609.363 | 2.372 [2.304, 2.442] | 1.444 [1.240, 1.681] |
| photo | 8 | 38.077 | 23.633 | 14.492 | 604.377 | 2.611 [2.505, 2.721] | 1.651 [1.563, 1.744] |
| photo | 16 | 75.655 | 47.141 | 27.736 | 602.109 | 2.735 [2.362, 3.166] | 1.752 [1.424, 2.157] |
| ui | 1 | 19.883 | 6.034 | 6.116 | 296.918 | 3.329 [3.028, 3.661] | 0.987 [0.976, 0.998] |
| ui | 2 | 39.797 | 12.372 | 9.569 | 292.496 | 4.176 [3.878, 4.498] | 1.277 [1.238, 1.317] |
| ui | 4 | 80.112 | 24.644 | 16.313 | 293.261 | 4.862 [4.298, 5.501] | 1.523 [1.329, 1.744] |
| ui | 8 | 163.284 | 48.825 | 29.965 | 292.507 | 5.295 [3.681, 7.617] | 1.568 [1.160, 2.119] |
| ui | 16 | 317.145 | 96.683 | 56.271 | 293.357 | 5.734 [5.487, 5.993] | 1.720 [1.704, 1.735] |
| tiles | 1 | 7.081 | 4.607 | 4.631 | 412.261 | 1.526 [1.425, 1.635] | 1.007 [0.954, 1.061] |
| tiles | 2 | 14.023 | 9.186 | 7.104 | 406.607 | 1.964 [1.824, 2.115] | 1.298 [1.138, 1.480] |
| tiles | 4 | 28.124 | 18.328 | 11.853 | 407.902 | 2.471 [2.100, 2.907] | 1.552 [1.509, 1.597] |
| tiles | 8 | 56.251 | 36.358 | 21.761 | 407.732 | 2.645 [2.344, 2.985] | 1.720 [1.569, 1.885] |
| tiles | 16 | 110.112 | 72.707 | 41.055 | 417.749 | 2.701 [2.464, 2.961] | 1.812 [1.671, 1.965] |
| rings | 1 | 61.187 | 10.450 | 10.398 | 183.598 | 5.916 [5.580, 6.273] | 0.992 [0.926, 1.063] |
| rings | 2 | 122.397 | 20.845 | 16.140 | 181.466 | 7.634 [7.170, 8.127] | 1.331 [1.199, 1.478] |
| rings | 4 | 241.310 | 41.477 | 26.763 | 180.450 | 8.835 [7.715, 10.117] | 1.509 [1.340, 1.700] |
| rings | 8 | 485.822 | 82.458 | 48.274 | 182.568 | 10.182 [9.625, 10.770] | 1.737 [1.609, 1.874] |
| rings | 16 | 967.205 | 164.860 | 91.483 | 182.467 | 10.849 [9.974, 11.802] | 1.817 [1.702, 1.939] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 204/204 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 16740/16740 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## browser

161.0.8219.4 · Apple M2 Pro · darwin · arm64 · 27.2.0

Median cold imports across three launches took 1.090 ms for ssim.js and 0.750 ms for Blood. Fetching the Wasm bytes over loopback took 1.145 ms and initialization took 0.285 ms.

Peak RSS by process in KiB (Largest Chromium renderer RSS sampled every 250 ms, KiB) 992144 / 844784 / 864896. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | 4.490 | 3.648 | 3.600 | 494.438 | 1.266 [1.165, 1.375] | 1.010 [0.965, 1.056] |
| photo | 2 | 8.957 | 7.255 | 5.615 | 500.939 | 1.591 [1.546, 1.636] | 1.294 [1.266, 1.322] |
| photo | 4 | 17.957 | 14.298 | 9.602 | 499.064 | 1.858 [1.844, 1.872] | 1.487 [1.477, 1.496] |
| photo | 8 | 35.307 | 28.495 | 17.615 | 499.532 | 2.008 [1.962, 2.055] | 1.618 [1.581, 1.655] |
| photo | 16 | 71.053 | 57.358 | 33.608 | 495.088 | 2.118 [2.096, 2.139] | 1.709 [1.703, 1.714] |
| ui | 1 | 20.623 | 8.803 | 8.707 | 207.469 | 2.349 [2.303, 2.397] | 1.003 [0.981, 1.025] |
| ui | 2 | 41.172 | 17.505 | 13.565 | 205.286 | 3.042 [3.007, 3.078] | 1.301 [1.277, 1.324] |
| ui | 4 | 81.912 | 35.127 | 23.230 | 209.068 | 3.538 [3.470, 3.607] | 1.507 [1.474, 1.540] |
| ui | 8 | 163.902 | 69.572 | 42.523 | 210.277 | 3.860 [3.845, 3.876] | 1.639 [1.625, 1.653] |
| ui | 16 | 328.382 | 140.060 | 80.767 | 204.617 | 4.064 [4.042, 4.087] | 1.732 [1.698, 1.767] |
| tiles | 1 | 7.133 | 4.932 | 4.985 | 370.370 | 1.417 [1.390, 1.445] | 0.987 [0.980, 0.993] |
| tiles | 2 | 14.165 | 9.910 | 7.625 | 370.885 | 1.854 [1.799, 1.910] | 1.291 [1.264, 1.318] |
| tiles | 4 | 28.370 | 19.612 | 12.860 | 374.181 | 2.174 [2.108, 2.242] | 1.518 [1.515, 1.522] |
| tiles | 8 | 56.560 | 39.802 | 23.870 | 370.199 | 2.374 [2.359, 2.389] | 1.663 [1.649, 1.677] |
| tiles | 16 | 114.002 | 79.438 | 45.487 | 370.993 | 2.508 [2.476, 2.540] | 1.749 [1.719, 1.781] |
| rings | 1 | 62.650 | 16.755 | 16.658 | 113.154 | 3.760 [3.726, 3.794] | 1.004 [0.995, 1.014] |
| rings | 2 | 124.358 | 33.162 | 25.322 | 114.548 | 4.894 [4.743, 5.050] | 1.299 [1.250, 1.349] |
| rings | 4 | 247.263 | 65.982 | 42.345 | 114.123 | 5.854 [5.754, 5.957] | 1.553 [1.538, 1.568] |
| rings | 8 | 499.017 | 131.770 | 77.167 | 114.408 | 6.420 [6.280, 6.563] | 1.696 [1.666, 1.726] |
| rings | 16 | 1004.495 | 266.890 | 148.240 | 114.699 | 6.807 [6.666, 6.950] | 1.810 [1.780, 1.840] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 204/204 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 16740/16740 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## rust

rustc 1.93.0 (254b59607 2026-01-19) · Apple M2 Pro · darwin · arm64 · 27.2.0

Launching a fresh, empty benchmark process took a median 3.638 ms.

Peak RSS by process in KiB (/usr/bin/time child high-water RSS in KiB including decoded images) 618304 / 658320 / 658880. Values include fixtures and runtime overhead.

| Image | N | ssim.js | Pairwise | Prepared | Hot variants/s | JS / prepared [95% CI] | Pairwise / prepared [95% CI] |
|---|---:|---:|---:|---:|---:|---:|---:|
| photo | 1 | — | 2.994 | 2.979 | 610.881 | — | 1.024 [0.849, 1.235] |
| photo | 2 | — | 6.059 | 4.862 | 583.672 | — | 1.362 [1.025, 1.810] |
| photo | 4 | — | 12.564 | 8.084 | 577.887 | — | 1.481 [1.249, 1.755] |
| photo | 8 | — | 25.942 | 15.405 | 572.672 | — | 1.671 [1.468, 1.903] |
| photo | 16 | — | 49.814 | 29.117 | 602.528 | — | 1.744 [1.529, 1.988] |
| ui | 1 | — | 6.178 | 6.194 | 295.949 | — | 0.991 [0.949, 1.034] |
| ui | 2 | — | 12.438 | 9.631 | 296.433 | — | 1.286 [1.187, 1.393] |
| ui | 4 | — | 24.932 | 16.458 | 291.407 | — | 1.434 [1.167, 1.763] |
| ui | 8 | — | 49.468 | 30.274 | 284.361 | — | 1.669 [1.413, 1.973] |
| ui | 16 | — | 100.028 | 58.081 | 287.766 | — | 1.693 [1.630, 1.757] |
| tiles | 1 | — | 4.484 | 4.470 | 416.190 | — | 1.015 [1.003, 1.027] |
| tiles | 2 | — | 9.067 | 6.943 | 414.880 | — | 1.333 [1.234, 1.440] |
| tiles | 4 | — | 18.412 | 12.037 | 405.384 | — | 1.476 [1.246, 1.748] |
| tiles | 8 | — | 37.841 | 22.485 | 395.679 | — | 1.620 [1.466, 1.791] |
| tiles | 16 | — | 74.649 | 41.736 | 401.377 | — | 1.788 [1.767, 1.809] |
| rings | 1 | — | 11.047 | 10.899 | 164.806 | — | 1.010 [0.861, 1.185] |
| rings | 2 | — | 22.294 | 18.345 | 172.775 | — | 1.324 [1.123, 1.561] |
| rings | 4 | — | 42.581 | 26.974 | 181.441 | — | 1.556 [1.395, 1.735] |
| rings | 8 | — | 84.813 | 49.655 | 172.291 | — | 1.714 [1.683, 1.746] |
| rings | 16 | — | 173.984 | 93.921 | 170.099 | — | 1.808 [1.634, 2.001] |

First tested length with a clear cache benefit at this and every larger tested length (reuse starts at two variants) — photo 2, ui 2, tiles 2, rings 2.

Across the three independent score checks per file, 204/204 were bit-identical to ssim.js. Maximum absolute error was 0 with zero invalid numbers.

In the timed Blood paths, including warm-ups and hot comparisons, 16740/16740 scores were bit-identical. Maximum absolute error was 0 with zero invalid numbers.

## Smallest tested file at SSIM ≥ 0.98

| Image | File | Bytes | Gaussian SSIM |
|---|---|---:|---:|
| photo | webp Q50 | 19290 | 0.983566537 |
| ui | original | 22435 | 1.000000000 |
| tiles | original | 10852 | 1.000000000 |
| rings | jpeg Q15 | 501356 | 0.998910100 |

Selection includes the original and uses the default ssim.js score before rounding. A high score cannot guarantee visually lossless output.

## Separate Weber probe

The legacy Weber profile uses different defaults. These JPEG Q85 results are excluded from Gaussian validation and speed comparisons.

| Host | Image | Weber SSIM | p50 ms | p95 ms |
|---|---|---:|---:|---:|
| node | photo | 0.997430768 | 3.021 | 3.883 |
| node | ui | 0.999277458 | 13.364 | 22.066 |
| node | tiles | 0.993941901 | 4.442 | 5.084 |
| node | rings | 0.999915862 | 40.746 | 48.243 |
| browser | photo | 0.997430768 | 2.443 | 2.550 |
| browser | ui | 0.999277458 | 13.183 | 27.715 |
| browser | tiles | 0.993941901 | 4.197 | 4.500 |
| browser | rings | 0.999915862 | 44.035 | 45.030 |

## Method

Three fresh processes ran sequentially per host, each with five warm-up rounds and ten measured rounds per case. The single candidate is JPEG Q85. Larger groups take the first N manifest variants. Each round randomizes the main methods and uses one shared candidate permutation. Hot throughput is a separate measurement. Every score is checked within 1e-10 of the public default ssim.js 5.0.1 result.

Ratios are geometric means of paired series times. The 95% Student t intervals use the three process means of log ratios as independent observations (two degrees of freedom). An interval touching 1 is inconclusive. These per-comparison intervals assume approximately normal process means. Three processes give limited precision. No intervals compare different hosts.

Cold imports use fresh processes with no attempt to evict the filesystem cache. Browser imports include transfer over loopback. The setup table separates raw storage reservation from first preparation at each size and repeated preparations. The reservation probe uses a new Float64Array, a separate Wasm memory with page growth or the Rust Workspace constructor. Page commitment may be lazy.

Peak RSS covers a whole process across all cases and includes decoded images. Renderer RSS samples can miss short spikes. The main series exclude codec work, file I/O, fixture transfer and process launch.
