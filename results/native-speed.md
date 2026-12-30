# Supplementary Rust comparison · experimental speed

The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N entries in manifest order (two groups of eight JPEG and eight WebP files) and shuffle their order per round.

Apple M2 Pro · rustc 1.99.1 (58cf8f9c3 2026-10-13) · apple-m1. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native-speed.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.

| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |
|---|---:|---:|---:|---:|---|
| photo | 1 | 1.216 | 2.522 | 0.581 [0.273, 1.235] | inconclusive |
| photo | 2 | 1.929 | 3.934 | 0.504 [0.432, 0.586] | Rust |
| photo | 4 | 3.330 | 6.990 | 0.498 [0.488, 0.509] | Rust |
| photo | 8 | 6.080 | 12.676 | 0.484 [0.477, 0.492] | Rust |
| photo | 16 | 11.838 | 24.444 | 0.495 [0.463, 0.530] | Rust |
| photo | 32 | 22.434 | 46.802 | 0.474 [0.452, 0.497] | Rust |
| ui | 1 | 5.647 | 5.206 | 1.021 [0.856, 1.216] | inconclusive |
| ui | 2 | 8.272 | 7.918 | 1.077 [0.861, 1.346] | inconclusive |
| ui | 4 | 14.014 | 13.599 | 1.042 [0.857, 1.266] | inconclusive |
| ui | 8 | 25.886 | 26.472 | 1.055 [0.884, 1.260] | inconclusive |
| ui | 16 | 46.047 | 47.668 | 0.932 [0.827, 1.050] | inconclusive |
| ui | 32 | 87.936 | 90.578 | 1.037 [0.968, 1.110] | inconclusive |

Rust matched 5670 of 5670 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.

Blood matched 5670 of 5670 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.
