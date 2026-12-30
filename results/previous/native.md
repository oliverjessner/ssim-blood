# Supplementary Rust comparison

The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N JPEG then WebP entries in manifest order and shuffle their order per round.

Apple M2 Pro · rustc 1.93.0 (254b59607 2026-01-19) · apple-m1. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.

| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |
|---|---:|---:|---:|---:|---|
| photo | 1 | 1.197 | 3.049 | 0.397 [0.358, 0.440] | Rust |
| photo | 2 | 1.818 | 4.658 | 0.396 [0.378, 0.414] | Rust |
| photo | 4 | 3.102 | 7.967 | 0.388 [0.379, 0.397] | Rust |
| photo | 8 | 5.792 | 14.808 | 0.398 [0.371, 0.428] | Rust |
| photo | 16 | 11.122 | 27.922 | 0.392 [0.370, 0.415] | Rust |
| ui | 1 | 4.820 | 6.031 | 0.809 [0.762, 0.860] | Rust |
| ui | 2 | 7.361 | 9.408 | 0.771 [0.721, 0.824] | Rust |
| ui | 4 | 12.398 | 16.279 | 0.784 [0.710, 0.865] | Rust |
| ui | 8 | 23.019 | 30.300 | 0.763 [0.749, 0.777] | Rust |
| ui | 16 | 43.830 | 57.395 | 0.770 [0.746, 0.793] | Rust |

Rust matched 2790 of 2790 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.

Blood matched 2790 of 2790 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.
