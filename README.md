# SSIM Blood

Compare a decoded RGBA8 original with one or many compressed variants. The
three packages use [one Blood kernel](rust/core/kernel.blood) and return the
mean Gaussian SSIM of the default `ssim(a, b).mssim` profile in
[ssim.js 5.0.1](https://github.com/obartra/ssim/tree/v5.0.1).
The score is unitless. Identical pixels score 1. Negative scores are possible.
A value such as 0.98 cannot guarantee visually lossless compression.

| Integration | Local package | Runtime |
|---|---|---|
| Node.js | [@oliverj/ssim-blood](node/) | ESM and a prebuilt C Node-API addon |
| Tauri backend | [ssim-blood](rust/) | Rust slices and a static Blood library |
| Browser | [@oliverj/ssim-wasm](wasm/) | ESM and a separate SIMD128 Wasm asset |

These are local builds. None of the three packages installs dependencies,
runs npm lifecycle scripts or fetches binaries. The Rust build needs an
already installed local Blood compiler. Test tools are isolated in [bench](bench/).

## JavaScript

```js
import {ssim, prepare} from '@oliverj/ssim-blood'

export function scoreImages(original, variant, variants) {
  const score = ssim(original, variant)
  const reference = prepare(original)
  try {
    const values = reference.compareMany(variants)
    const single = reference.compare(variant)
    return {score, values, single}
  } finally {
    reference.dispose()
  }
}
```

In the browser, replace the import with the following and initialize the
module before calling the same synchronous functions. Provide the trusted
bytes of the exported `@oliverj/ssim-wasm/ssim.wasm` asset through your app's
asset pipeline. No URL or network access is assumed.

```js
import {init, ssim, prepare} from '@oliverj/ssim-wasm'
await init(wasmBytes)
```

An image is `{width, height, data}`. Each dimension is an integer from 11 to
16,384 inclusive. Dimensions must match. A tightly packed RGBA8 view contains
exactly `4 * width * height` bytes in row-major order. Use a fixed
`Uint8Array`, `Uint8ClampedArray` or Node Buffer. Subviews may have a nonzero
byte offset. Shared, resizable and detached backing stores are rejected.
Alpha is ignored. Decoding, orientation and color management belong to the
caller. Keep borrowed inputs unchanged until the synchronous call returns.

`compareMany` takes an array and returns a Float64Array in the same order.
The original can itself be a candidate. After preparation the caller can
modify or release the original bytes. Invalid input throws without returning
a partial result. Disposal is idempotent. Calls on disposed references throw.
After a kernel exception discard the reference.

## Rust and Tauri

```rust
use ssim_blood::{prepare, ssim, Error, Image};

fn compare(original: Image<'_>, variant: Image<'_>, variants: &[Image<'_>])
    -> Result<Vec<f64>, Error>
{
    let score = ssim(original, variant)?;
    let mut reference = prepare(original)?;
    assert_eq!(reference.compare(variant)?, score);
    reference.compare_many(variants)
}
```

The [backend example](rust/README.md#tauri-backend) uses decoded images from
Tauri state. Rust checks shapes and lengths, returns `Result` and frees the
cache on drop. A reusable `Workspace` can be reserved separately.

## Storage and arithmetic

The kernel rounds MATLAB luminance per pixel before reflected box averaging.
For `F = max(1, round(min(width, height) / 256))`, the reduced pixel count
is `N = ceil(width / F) * ceil(height / F)`. Two valid 11-tap Gaussian passes
use σ = 1.5, Float64 population moments, K1 = 0.01, K2 = 0.03 and L = 255.
See the [source-level comparison and fixture instructions](bench/fixtures/README.md).

Each active reference owns `64 * (N + 4)` bytes of workspace. The first
three planes hold reduced original luminance, its local means and second
moments. The other five hold scratch data including the cross moment.
Preparing once avoids all original-side work on each subsequent comparison.
There is no local score map. Only the result vector grows with batch length.
Native input bytes are borrowed. Wasm also needs one input image, page
rounding and its runtime. It copies each input into linear memory, recreates
views after growth and discards a trapped instance. To bound idle storage,
each JS module may pool one released workspace up to 16 MiB in Node or
one instance up to 64 MiB in Wasm. Multiple live references are independent.

## Build and verification

Use the [reproduction guide](bench/README.md) for tool versions, local
builds, installation, validation and the serial benchmark. Read the
[results and limitations](results/README.md) and [paired timings](results/benchmark.md)
before interpreting performance or size. No release license is specified here.

## Supplied materials

[Codex-Auftrag](SSIM-Blood-Codex-Prompt.md) · [Benchmark](ssim/results/report.md) · [Anleitung und Messverfahren](ssim/README.md)
