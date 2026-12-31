# SSIM Blood

Choose the smallest acceptable JPEG or WebP from a set of encodes. Decode
your images once and reuse the original's statistics for every comparison.
All four integrations compute mean Gaussian SSIM with the defaults of
[`ssim.js@5.0.1`](https://github.com/obartra/ssim/tree/v5.0.1/src).
Each library has **zero external package dependencies**.

SSIM Blood is available under the [MIT License](LICENSE).
The [build guide](bench/README.md) explains how to produce local distributions.

On an Apple M2 Pro, scoring **32 Full HD variants** took a median
**128 ms in Node** and **155 ms in Chromium** including reference
preparation. The default JS implementation took 716 and 664 ms respectively.
For this workload, caching paid off from the second comparison.

## Run from the repository root

Use the `ssim-blood` checkout with Node.js 22.14+, npm, Blood 0.0.28,
Rust, Cargo and Clang. Check the [native and Wasm prerequisites](bench/README.md#prerequisites)
before the first build.

```sh
npm install
npm run build
npm start
```

The private root package installs the locked tools in `bench/` and links
each example to its local library. Rebuild after changing the kernel.
The [Node](node/) and [Wasm](wasm/) packages remain independent.

| Command | What it does |
|---|---|
| `npm start` | Print four SSIM scores in Node.js. |
| `npm run browser` | Serve the Wasm example on the printed loopback URL. Stop with Ctrl+C. |
| `npm run build` | Build the host addon, Wasm module and Rust library. |
| `npm test` | Rebuild, run Blood and Rust tests and compare all four integrations against ssim.js on synthetic inputs. |
| `npm run benchmark` | Measure Node.js, Chromium, Rust and Blood in sequence. Write the report to `.local/results/benchmark.md`. |

For a single host use `npm run benchmark -- node`. See the
[benchmark setup](bench/README.md#npm-commands) for browser and image requirements.

## Publishing to npm

Keep the root package private. A bare `npm publish` targets the development
project. Run `npm run publish:check` from the root to preview both public
packages without uploading them. The check inspects the npm file lists,
verifies the MIT license and Blood notices, and compares each generated
`api.js` with the shared source.

The Node package needs both `node/darwin-arm64.node` and `node/linux-x64.node`
from matching builds of the same revision. A single host build produces only
its own addon. The browser package needs `wasm/ssim.wasm`.

After confirming the platform targets and npm scope permissions,
run the command for each package you want to publish. These commands upload
the current contents of the corresponding package directory with public access.

| Command | Package |
|---|---|
| `npm run publish:node` | `@oliverj/ssim-blood` |
| `npm run publish:wasm` | `@oliverj/ssim-wasm` |

## Quick starts

### Native Blood

Use Blood 0.0.28. In this checkout run `blood run consumer.main` for the
[standalone example](examples/blood/). In another project, unpack
`.local/packages/ssim-0.1.0.tar.gz` alongside your app and declare both
folders in `workspace.blood`.

```blood
Workspace { members: ["app", "ssim-0.1.0"] }
```

Add the local dependency to the app's `package.blood`.

```blood
deps: [Dep { name: "ssim", source: .Path { path: "../ssim-0.1.0" }, caps: [] }]
```

For Git consumption, replace the path source with the following expression.
Use a repository and full commit ID containing this package. The example
uses placeholders because this work has not been published.

```blood
.Git { url: "<repository-url>", rev: "<full-commit-id>", path: "rust/blood" }
```

Run `blood pkg lock` and retain the generated lockfile. Neither the library
nor its callers need FFI or host capabilities to compute scores.

```blood
pub fn scores(a: ssim.Image, b: ssim.Image, variants: [ssim.Image])
    -> Vec<f64> fails { ssim.Error } {
    let pair = ssim.ssim(a, b)?
    let reference = ssim.prepare(a)?
    assert reference.compare(b)? == pair
    reference.compare_many(variants)?
}
```

### Node.js

Install the native package from a tarball containing the prebuild for your
platform. Node ≥22.14 loads the C Node-API addon directly. No compiler,
postinstall script or binary download is needed.

```sh
npm install --offline --ignore-scripts ./.local/packages/oliverj-ssim-blood-0.1.0.tgz
```

```js
import {ssim, prepare} from '@oliverj/ssim-blood'

const pair = ssim(original, variant)
const reference = prepare(original)
try {
  const values = reference.compareMany(variants)
  console.log(pair, reference.compare(variant), values)
} finally {
  reference.dispose()
}
```

### Browser WebAssembly

```sh
npm install --offline --ignore-scripts ./.local/packages/oliverj-ssim-wasm-0.1.0.tgz
```

Supply the bytes of the installed `@oliverj/ssim-wasm/ssim.wasm` export from
your local assets. The loader performs no network requests. After the
one-time initialization the API is synchronous.

```js
import {init, prepare, ssim} from '@oliverj/ssim-wasm'

await init(wasmBytes)
const reference = prepare(original)
try {
  console.log(ssim(original, variant), reference.compareMany(variants))
} finally {
  reference.dispose()
}
```

The [Node](examples/node/) and [browser](examples/browser/) applications
include complete fixtures. Both packages ship ESM and TypeScript declarations.

### Rust and Tauri 2

Use `ssim-blood = { path = "/path/to/ssim-blood/rust" }` in `[dependencies]`,
or point it at the unpacked `.crate`. Build on the target host with Rust
1.85+ and Blood 0.0.28 on PATH. The build script statically links Blood
offline. It has no Cargo dependencies.

```rust
use ssim_blood::{prepare, ssim, Error, Image};

fn scores(a: Image<'_>, b: Image<'_>, variants: &[Image<'_>]) -> Result<Vec<f64>, Error> {
    let pair = ssim(a, b)?;
    let mut reference = prepare(a)?;
    assert_eq!(reference.compare(b)?, pair);
    reference.compare_many(variants)
}
```

The [plain Rust consumer](examples/rust/) needs only the library. The
[Tauri example](examples/tauri/) owns the framework dependencies, holds the
pixels in backend state and sends scores back to the webview through
`await window.__TAURI__.core.invoke('compare_batch')`.

## API and memory

| Operation | Blood | Node and Wasm | Rust |
|---|---|---|---|
| One pair | `ssim.ssim(a, b)` | `ssim(a, b)` | `ssim(a, b)` |
| Cache the original | `ssim.prepare(a)` | `prepare(a)` | `prepare(a)` |
| Reuse scratch space | `ref.compare(b)` | `ref.compare(b)` | `reference.compare(b)` |
| Scores in input order | `ref.compare_many(images)` | `ref.compareMany(images)` | `reference.compare_many(images)` |
| Failure | `fails { ssim.Error }` | exception | `Result<T, Error>` |
| Cleanup | scope exit | idempotent `dispose()` | drop or `into_workspace()` |

An image has `width`, `height` and `data`. Both dimensions must be equal
across the batch and each in 11…16,384. Supply exactly `4 × width × height`
bytes of contiguous row-major RGBA8. Decoding, orientation and color
management belong to the caller. Alpha is ignored. JavaScript accepts fixed
`Uint8Array`, `Uint8ClampedArray` and Buffer views with offsets. Shared,
detached and resizable backing stores are rejected.

Native calls borrow pixels synchronously. Keep them unchanged until return.
Preparation retains only statistics. Invalid inputs return no partial results.
An empty batch yields an empty vector or Float64Array. A disposed JS
reference rejects further calls. Discard a trapped reference.

## Architecture and accuracy

The [Blood package](rust/blood/) owns all production mathematics. A
[separate adapter](rust/ffi/) exposes a single C ABI to Node, Wasm and Rust.
Keeping both under `rust/` lets Cargo ship the same source files. The
independent Rust comparator lives only in the benchmark harness.

The [kernel](rust/blood/kernel.blood) rounds MATLAB luminance before
symmetric box averaging at `F = max(1, round(min(width, height) / 256))`.
It computes valid 11 × 11 Gaussian windows with σ = 1.5, Float64 population
moments, K1 = 0.01, K2 = 0.03 and L = 255. The acceptance limit is absolute
error ≤ 1e-10 against the default JS mean. See the [validation scope](bench/fixtures/README.md).
Identical images score 1. Negative scores are possible. A high score cannot
guarantee invisible artifacts. There is no local score map or Weber option.

Each reference owns eight padded planes totaling
`64 × (ceil(width/F) × ceil(height/F) + 4)` bytes plus runtime overhead.
Only the result grows with batch length. Wasm also copies each image into
one reusable input region. JS may retain one released workspace up to
16 MiB in Node or one instance up to 64 MiB in Wasm.

## Platforms

| Target | Verified here | Constraints |
|---|---|---|
| Blood | macOS ARM64, emulated Linux x64 | Blood 0.0.28 with its matching standard library |
| Node | macOS ARM64 and emulated Linux x64 | Local binaries target macOS 27.2 or Linux glibc ≥2.33 with x86-64-v3 |
| Wasm | Chromium 151 and 161, Firefox 159, WebKit 26.5 on macOS | ES modules, SIMD128 and supplied local Wasm bytes |
| Rust / Tauri | Apple Silicon including live Tauri 2 IPC, Rust under Linux x64 emulation | Host builds on Apple Silicon or Linux x86-64-v3, Tauri tooling only for the example |

The [Linux runs](bench/linux/README.md) use QEMU. Native Linux performance,
Linux browsers and Linux Tauri remain unverified. Windows, Intel macOS,
Linux ARM64 and musl have no supported native distribution. Other browsers
and operating systems were not tested.

## Measurements and verification

The [full benchmark](results/benchmark.md) covers four motifs up to 4K,
six batch lengths and three fresh processes per host. The following
medians include one preparation and 32 variants. Cross-host comparisons
are descriptive. The [independent Rust implementation](results/native.md)
was faster than the shipped crate in 11 of 12 paired cases.
The recorded archive sizes predate the addition of the license files.

| Integration | Photo ms | Full HD ms | 4K ms | Distribution | Packed bytes |
|---|---:|---:|---:|---|---:|
| Blood | 53.19 | 110.79 | 207.30 | Source tar.gz | 3,395 |
| Node | 55.20 | 127.58 | 198.06 | Dual-platform npm | 24,107 |
| Wasm | 61.35 | 155.32 | 287.67 | npm | 4,832 |
| Rust | 56.32 | 118.22 | 181.91 | Cargo crate | 9,167 |

The locally repacked `ssim.js` npm archive measured 77,375 bytes. Node's
per-platform code is larger than its ESM entry. The [complete browser
payload](results/sizes-node24.json) including the loader measured
5,411 bytes raw, 3,093 gzip and 2,826 Brotli against 9,231, 4,019 and
3,525 bytes respectively. Linking the crate increased a stripped Rust
host by 17,200 bytes.

All [2,660 recorded scores](results/validation.json) across 266 image
pairs matched the JS oracle bit for bit. The reported accuracy applies to
these inputs. The [consumer checks](results/parity.json)
verify actual package hashes and compare four deterministic scores.
The Blood library grants no capabilities, npm installs contain only the
requested package and Cargo's dependency tree contains only the crate.
Test tools and the Tauri app have separate dependencies.

Follow the [reproduction guide](bench/README.md) for builds, offline
installs and serial benchmarks. The [results](results/README.md) include
p95, memory and allocation measurements, failed speed targets and
optimization experiments.

## License

Copyright (c) 2026 Oliver Jessner. The [MIT License](LICENSE) covers the
original SSIM Blood code. The Node and Wasm distributions also include the
[Blood 0.0.28 copyright and license](node/THIRD-PARTY-NOTICES).
Third-party code and benchmark datasets retain their respective licenses.

## Guidance for coding agents

Keep arithmetic in `rust/blood`. Use the public package interfaces from
examples and consumer tests. Treat `ssim/`, `ssim-data/` and
`results/previous/` as historical inputs. Use the pinned oracle, validate
every score, and include preparation and Wasm copies in end-to-end timings.
Run benchmarks serially outside CI. Before changing a size or speed claim,
check the packed distributions, platform and raw measurements.

[Original brief](SSIM-Blood-Codex-Prompt.md) · [Prototype results](ssim/results/report.md) · [Prototype procedure](ssim/README.md)
