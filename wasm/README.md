# @oliverj/ssim-wasm

Mean Gaussian SSIM for modern ES2022 browsers with WebAssembly SIMD128.
Serve the exported `@oliverj/ssim-wasm/ssim.wasm` asset with your app.
Initialize once with its trusted bytes. There are no implicit downloads.

```js
import {init, ssim, prepare} from '@oliverj/ssim-wasm'

export async function initialize(bytes) {
  await init(bytes)
}

export function compare(original, variant, variants) {
  const score = ssim(original, variant)
  const ref = prepare(original)
  try {
    return {score, single: ref.compare(variant), batch: ref.compareMany(variants)}
  } finally {
    ref.dispose()
  }
}
```

Every image is `{width, height, data}` with the same integer dimensions
(11–16384 per side). Supply a fixed, non-shared Uint8Array or
Uint8ClampedArray of exactly four tightly packed RGBA8 bytes per pixel.
Subviews work. Alpha is ignored. Inputs are copied into private Wasm memory.
Calls after initialization are synchronous. Scores match the default mean
Gaussian profile of ssim.js 5.0.1. Batches return a Float64Array in input
order. Invalid inputs and use after disposal throw. Discard a reference
if a Wasm exception escapes it.

## License

[MIT](LICENSE) © 2026 Oliver Jessner. See [Third-party notices](THIRD-PARTY-NOTICES) for Blood.
