# Chromium Wasm release comparison

Apple M2 Pro · Chromium 161.0.8219.4 · v26.15.1 · zlib 1.2.12

Each row measures 32 real JPEG and WebP variants, including preparation, input copies and disposal. All options use one byte-identical public ESM loader with independent module state. Three fresh Chromium processes each ran five warm-ups and ten measured rounds in randomized order on shared candidate permutations.

The size triples give raw, gzip and Brotli bytes. Totals add separately compressed loader and Wasm bytes. Current builds use SIMD and full LTO. The previous binary, when present, runs with the same current loader.

| Build | Wasm bytes | Total bytes | Below ssim.js on all three |
|---|---:|---:|---|
| 3 | 4170 / 2318 / 2085 | 6219 / 3362 / 3038 | yes |
| s | 3362 / 2016 / 1873 | 5411 / 3060 / 2826 | yes |
| z | 3092 / 1872 / 1759 | 5141 / 2916 / 2712 | yes |
| previous | 3096 / 1874 / 1751 | 5145 / 2918 / 2704 | yes |

The complete ssim.js reference measures 9231 / 3950 / 3525 bytes. The common loader measures 2049 / 1044 / 953 bytes.

| Image | Build | p50 ms | p95 ms | MAD ms | Variants/s | z / build [95% CI] | Previous / build [95% CI] | Bit-exact scores | Max error |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| photo | 3 | 58.250 | 69.935 | 0.615 | 549.356 | 1.162 [1.142, 1.183] | 1.147 [1.113, 1.184] | 1440/1440 | 0 |
| photo | s | 61.475 | 68.950 | 0.670 | 520.537 | 1.113 [1.044, 1.187] | 1.099 [1.080, 1.118] | 1440/1440 | 0 |
| photo | z | 67.555 | 71.390 | 0.635 | 473.688 | — | 0.987 [0.941, 1.036] | 1440/1440 | 0 |
| photo | previous | 67.260 | 82.740 | 0.637 | 475.766 | 1.013 [0.965, 1.063] | — | 1440/1440 | 0 |
| ui | 3 | 128.315 | 145.280 | 2.215 | 249.386 | 1.267 [1.254, 1.280] | 1.240 [1.225, 1.256] | 1440/1440 | 0 |
| ui | s | 157.797 | 181.840 | 3.822 | 202.792 | 1.039 [1.010, 1.069] | 1.017 [1.002, 1.032] | 1440/1440 | 0 |
| ui | z | 163.178 | 193.015 | 4.458 | 196.105 | — | 0.979 [0.966, 0.992] | 1440/1440 | 0 |
| ui | previous | 159.650 | 182.550 | 3.520 | 200.438 | 1.022 [1.008, 1.036] | — | 1440/1440 | 0 |

Ratios are geometric means of paired series times. Each 95% interval uses Student’s t with two degrees of freedom over three process means of log ratios. An interval spanning 1 is inconclusive. The comparison is exploratory, without multiplicity adjustment. Every output, including warm-ups, was checked against Node ssim.js 5.0.1 within 1e-10. No invalid scores occurred. See the [raw records](wasm-options.json).
