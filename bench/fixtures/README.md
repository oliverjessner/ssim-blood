# Correctness checks

Run these commands from `bench/` after installing the private tools, building
both JavaScript packages and generating the codec inputs.

```sh
cargo build --manifest-path rust/Cargo.toml --release --offline
node validate.mjs
```

`--synthetic` skips the codec inputs. `--js-only` skips the Rust and native Blood executables.
These options write suffixed JSON files so quick checks preserve the full run.
The default writes `../results/validation.json`. Counts are per API path.
The Rust host also checks each single and pairwise score against its batch.
The Blood host builds from the standalone package without the adapter and
checks the three public entry points separately.
The WebAssembly path here runs in Node. Browser timings use actual Chromium.

## What the oracle computes

The [pinned source](https://github.com/obartra/ssim/tree/v5.0.1/src) defines the
default `ssim(a, b).mssim` used for every comparison. The validator checks the
defaults and compares the integer conversion against `preparePixels` in 256
slabs of 256² colors, one slab per red value.

- `defaults.ts` and `pixels.ts` select MATLAB luminance with rounding on each
  RGB triple, ignoring alpha. Factors below two bypass the box filter. For
  larger factors the origin of each F × F block is shifted by
  `-floor((F-1)/2)` on both axes. Out-of-bounds indices reflect around the
  outer pixel edges, so index −1 maps to 0 and index N maps to N−1. The
  dimensions round up. Integer row sums and the full box sum are exact at
  the supported sizes. The last operation is multiplication by a precomputed
  `1/(F*F)`, preserving fractions.
- `gaussian.ts` computes eleven one-dimensional weights at σ = 1.5,
  accumulating their sum from left to right and normalizing once.
  `gaussianSymmetric.ts` first weights the center and then adds pairs from
  the outside in, horizontally then vertically. Products precede filtering.
  The valid rectangle loses ten pixels on each axis. Population variances
  and covariance come from the five filtered moments. The stabilizers are
  `(0.01 * 255) ** 2` and `(0.03 * 255) ** 2`. Local scores accumulate in
  row-major order, with one final division by the valid area.

## Optional independent published scores

```sh
node fixtures/authors.mjs
node validate.mjs --authors
```

The first command downloads only test data into `../.local/authors/`. The
default selection takes the first, middle and last **distorted** pair of
each LIVE distortion class and of IVC, 18 pairs total. For all 1,167 pairs
including undistorted controls, add `--full` to the download command
(over 1 GB). The second command reads the cache offline. ImageMagick 7
decodes the pinned BMP inputs. Source, file and decoded SHA-256 values,
one-based matrix positions and individual scores are in the JSON report.
The `vsAuthors` section computes separate errors against the published
values. Tiny floating-point differences from the MATLAB implementation
can occur even with identical scores across the three integrations.

The [Waterloo authors](https://ece.uwaterloo.ca/~z70wang/research/ssim/)
provide [LIVE](https://ece.uwaterloo.ca/~z70wang/research/ssim/LIVE_SSIM_results.mat)
and [IVC](https://ece.uwaterloo.ca/~z70wang/research/ssim/IVC_SSIM_results.mat)
vectors. The downloader reads their doubles directly and checks every
entry against the [pinned image-to-row mapping](https://github.com/obartra/ssim/blob/v5.0.1/spec/samples/reference/author-scores.json).
Images come from the same commit, with database notices in the cache.
The fixtures are excluded from all library packages.

Credits and references

- Laboratory for Image and Video Engineering and Center for Perceptual
  Systems, University of Texas at Austin. H. R. Sheikh, Z. Wang,
  L. Cormack and A. C. Bovik, [LIVE Image Quality Assessment Database
  Release 2](https://live.ece.utexas.edu/research/quality/).
- H. R. Sheikh, M. F. Sabir and A. C. Bovik, *A Statistical Evaluation of
  Recent Full Reference Image Quality Assessment Algorithms*, IEEE TIP,
  15(11), 3440–3451, 2006.
- Z. Wang, A. C. Bovik, H. R. Sheikh and E. P. Simoncelli, *Image Quality
  Assessment: From Error Visibility to Structural Similarity*, IEEE TIP,
  13(4), 600–612, 2004.
- A. Ninassi, P. Le Callet and F. Autrusseau, *Pseudo No Reference Image
  Quality Metric Using Perceptual Data Hiding*, SPIE HVEI, 6057-08, 2006.
