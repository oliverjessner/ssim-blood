# Supplementary Rust comparison · experimental speed

The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N JPEG then WebP entries in manifest order and shuffle their order per round.

Apple M2 Pro · rustc 1.93.0 (254b59607 2026-01-19) · apple-m1. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native-speed.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.

| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |
|---|---:|---:|---:|---:|---|
| photo | 1 | 1.190 | 2.433 | 0.501 [0.450, 0.559] | Rust |
| photo | 2 | 1.859 | 3.760 | 0.492 [0.467, 0.519] | Rust |
| photo | 4 | 3.165 | 6.511 | 0.491 [0.476, 0.507] | Rust |
| photo | 8 | 5.808 | 11.803 | 0.491 [0.488, 0.494] | Rust |
| photo | 16 | 11.619 | 23.176 | 0.511 [0.442, 0.590] | Rust |
| ui | 1 | 5.501 | 5.262 | 1.085 [0.955, 1.234] | inconclusive |
| ui | 2 | 8.608 | 8.269 | 1.031 [0.985, 1.079] | inconclusive |
| ui | 4 | 12.832 | 12.458 | 1.015 [0.974, 1.058] | inconclusive |
| ui | 8 | 23.432 | 23.196 | 1.015 [0.988, 1.043] | inconclusive |
| ui | 16 | 47.278 | 45.920 | 1.038 [0.945, 1.141] | inconclusive |

Rust matched 2790 of 2790 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.

Blood matched 2790 of 2790 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.
