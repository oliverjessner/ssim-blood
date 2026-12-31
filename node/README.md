# @oliverj/ssim-blood

Synchronous Gaussian SSIM for Node.js 22.14+ on Apple Silicon and Linux
x86-64-v3. Use a tarball containing your platform's native addon. The
measured binaries target macOS 27.2 and glibc 2.33 respectively. Source
builds on Apple Silicon require macOS 15+ and Xcode Command Line Tools.
Installation runs no scripts.

```js
import {ssim, prepare} from '@oliverj/ssim-blood'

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

Every image is `{data, width, height}` with the same integer dimensions
(11–16384 per side). Use exactly four tightly packed RGBA8 bytes per pixel
in a fixed, non-shared Uint8Array, Uint8ClampedArray or Buffer. Subviews
are accepted. Do not write to borrowed bytes during the synchronous call.
The prepared reference retains no input buffer. Invalid inputs and use
after disposal throw. The scalar result matches the default mean Gaussian
profile of ssim.js 5.0.1. Alpha is ignored. Batches return a Float64Array
in input order. A score of 1 indicates identical measured structure, which
does not imply byte equality.

## License

[MIT](LICENSE) © 2026 Oliver Jessner. See [Third-party notices](THIRD-PARTY-NOTICES) for Blood.
