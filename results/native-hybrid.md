# Supplementary Rust comparison · experimental hybrid

The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N JPEG then WebP entries in manifest order and shuffle their order per round.

Apple M2 Pro · rustc 1.93.0 (254b59607 2026-01-19) · apple-m1. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native-hybrid.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.

| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |
|---|---:|---:|---:|---:|---|
| photo | 1 | 1.174 | 1.870 | 0.623 [0.566, 0.686] | Rust |
| photo | 2 | 1.838 | 2.928 | 0.633 [0.601, 0.667] | Rust |
| photo | 4 | 3.174 | 4.984 | 0.650 [0.635, 0.666] | Rust |
| photo | 8 | 5.818 | 8.806 | 0.664 [0.637, 0.692] | Rust |
| photo | 16 | 11.436 | 17.209 | 0.667 [0.623, 0.714] | Rust |
| ui | 1 | 5.094 | 3.511 | 1.414 [1.361, 1.468] | Blood |
| ui | 2 | 7.830 | 5.719 | 1.602 [0.889, 2.884] | inconclusive |
| ui | 4 | 12.400 | 9.134 | 1.373 [1.312, 1.438] | Blood |
| ui | 8 | 22.660 | 16.788 | 1.336 [1.286, 1.388] | Blood |
| ui | 16 | 42.568 | 31.686 | 1.319 [1.191, 1.461] | Blood |

Rust matched 2790 of 2790 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.

Blood matched 2790 of 2790 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.
