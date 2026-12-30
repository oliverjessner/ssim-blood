# Supplementary Rust comparison · experimental hybrid

The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N entries in manifest order (two groups of eight JPEG and eight WebP files) and shuffle their order per round.

Apple M2 Pro · rustc 1.99.1 (58cf8f9c3 2026-10-13) · apple-m1. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native-hybrid.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.

| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |
|---|---:|---:|---:|---:|---|
| photo | 1 | 1.216 | 2.007 | 0.632 [0.551, 0.724] | Rust |
| photo | 2 | 1.914 | 3.146 | 0.611 [0.501, 0.746] | Rust |
| photo | 4 | 3.307 | 5.395 | 0.624 [0.574, 0.678] | Rust |
| photo | 8 | 6.048 | 9.500 | 0.635 [0.602, 0.670] | Rust |
| photo | 16 | 12.702 | 20.422 | 0.636 [0.511, 0.791] | Rust |
| photo | 32 | 23.046 | 35.411 | 0.628 [0.595, 0.663] | Rust |
| ui | 1 | 5.223 | 3.818 | 1.330 [1.240, 1.426] | Blood |
| ui | 2 | 7.740 | 6.286 | 1.301 [1.103, 1.534] | Blood |
| ui | 4 | 13.268 | 10.358 | 1.246 [1.211, 1.281] | Blood |
| ui | 8 | 25.816 | 18.588 | 1.364 [1.285, 1.448] | Blood |
| ui | 16 | 44.618 | 34.708 | 1.271 [1.105, 1.462] | Blood |
| ui | 32 | 86.394 | 67.883 | 1.263 [1.183, 1.349] | Blood |

Rust matched 5670 of 5670 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.

Blood matched 5670 of 5670 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.
