# Supplementary Rust comparison

The comparator is an in-house Rust implementation of the same Wang and Gaussian profile. It is an independent implementation for this test only. The oracle is ssim.js 5.0.1. Both timed paths run inside the same release executable and include preparation and allocation. N=1 uses JPEG Q85. Larger groups take the first N entries in manifest order (two groups of eight JPEG and eight WebP files) and shuffle their order per round.

Apple M2 Pro · rustc 1.99.1 (58cf8f9c3 2026-10-13) · apple-m1. Each image ran in three fresh processes with five warm-ups and ten measured rounds per N in each process. The ratio is Rust time divided by Blood time. The 95% confidence interval uses a t interval across the three process means of paired log ratios. See [raw data](native.json) for all scores, orders, timing samples, p95, MAD, throughput and peak RSS including both methods and inputs.

| Image | N | Rust p50 ms | Blood p50 ms | Rust / Blood [95% CI] | Faster |
|---|---:|---:|---:|---:|---|
| photo | 1 | 1.191 | 3.181 | 0.375 [0.366, 0.383] | Rust |
| photo | 2 | 1.865 | 4.862 | 0.399 [0.340, 0.468] | Rust |
| photo | 4 | 3.300 | 8.376 | 0.402 [0.388, 0.417] | Rust |
| photo | 8 | 5.954 | 15.312 | 0.401 [0.365, 0.441] | Rust |
| photo | 16 | 11.615 | 29.852 | 0.383 [0.345, 0.426] | Rust |
| photo | 32 | 23.106 | 58.455 | 0.423 [0.324, 0.553] | Rust |
| ui | 1 | 5.546 | 7.005 | 0.785 [0.635, 0.970] | Rust |
| ui | 2 | 7.597 | 10.271 | 0.743 [0.717, 0.769] | Rust |
| ui | 4 | 17.121 | 20.305 | 0.759 [0.726, 0.793] | Rust |
| ui | 8 | 28.051 | 34.970 | 0.772 [0.683, 0.873] | Rust |
| ui | 16 | 64.304 | 78.944 | 0.803 [0.518, 1.245] | inconclusive |
| ui | 32 | 109.504 | 149.180 | 0.744 [0.627, 0.883] | Rust |

Rust matched 5670 of 5670 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.

Blood matched 5670 of 5670 scores exactly including warm-ups. Maximum absolute error was 0. No non-finite scores occurred.
