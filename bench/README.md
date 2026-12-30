# Build, test and measure

Run from the repository root unless a command explicitly changes directory.
The supplied `ssim/` and `ssim-data/` trees are historical inputs. The new
harness writes its own fixtures under `bench/data/` and evidence under
`results/`. A repeat run replaces the corresponding new evidence. Save a
copy first to retain your earlier results.

## Prerequisites

- Use [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28)
  with its matching adjacent `std-store`. Keep the toolchain outside the
  packages. Put `blood` on PATH. The build scripts also accept an absolute
  `BLOOD` executable path. The compiler runs offline.
- Native builds use the [Blood targets](https://github.com/anomalyco/blood/blob/v0.0.28/docs/targets.md)
  `aarch64-apple-darwin` (Apple Silicon, macOS 15+ with Xcode Command Line
  Tools) or `x86_64-unknown-linux-gnu` (glibc 2.27+ for the compiler,
  Clang 16+, x86-64-v3 including AVX2 and OS support for YMM state).
  Build on the target host. The baseline C loader checks the x64 features
  before entering Blood. Rust checks before allocating a workspace. The
  minimum OS for a particular binary also depends on the SDK and linker.
  The measured Mac addon targets macOS 27.2, as reported by `otool -l`.
  To target an earlier Mac SDK deployment level, set
  `MACOSX_DEPLOYMENT_TARGET` before building and test on that release.
  The [tested cross-built Linux addon](linux/README.md) imports glibc 2.33.
- Use Node.js ≥22.14 with matching C headers, npm, Rust ≥1.85 and Cargo.
  The private harness uses Bash, Clang, tar and a system `/usr/bin/time`
  (GNU time on Linux). Use a recent linker for ThinLTO on Apple Silicon.
  Blood 0.0.28 produces LLVM 22 bitcode. LLD 21 failed to read a Wasm
  attribute on the tested host. Use `wasm-ld` 22+ on PATH or set
  `BLOOD_WASM_LD` to an absolute path. CI uses the LLD 23 wrapper from
  Rust 1.99.1. LLVM's `llvm-objdump` is used only for the assembly report.
- Browser builds target `wasm32-unknown-unknown`. Use a modern browser with
  ES2022 modules and non-relaxed WebAssembly SIMD128. Only Chromium Headless
  was exercised. The private development tools include Binaryen 125.0.0
  for dead-code elimination, esbuild 0.28.2 for measurement and bundling,
  Playwright 1.62.1 and TypeScript 6.0.3. None ship in a library.
- Full fixture generation needs curl and ImageMagick 7 with JPEG and WebP.
  See [the manifest](data/manifest.json) for the actual versions, encoder
  flags, dimensions, hashes and bytes. Different encoders may produce
  different files. The first run downloads the pinned NASA photo unless
  `bench/data/astronaut.png` is present. Synthetic images are rasterized
  locally. The authors' fixtures are a separate optional download.

## Local build

```bash
# This checkout has a verified local compiler. Elsewhere install it on PATH.
if [ -x .local/tools/blood ]; then export PATH="$PWD/.local/tools:$PATH"; fi
export NODE_INCLUDE="$(node -p "require('node:path').resolve(process.execPath,'../../include/node')")"
# If wasm-ld is missing, use a matching installed Rust toolchain.
host=$(rustc +1.99.1 -vV | sed -n 's/^host: //p')
export BLOOD_WASM_LD="$(rustc +1.99.1 --print sysroot)/lib/rustlib/$host/bin/gcc-ld/wasm-ld"
npm ci --prefix bench --ignore-scripts --no-audit --no-fund
bash scripts/build.sh
cargo build --manifest-path bench/rust/Cargo.toml --release --offline --locked
cargo test --manifest-path rust/Cargo.toml --offline --locked
```

The build copies the shared JS validation layer from `scripts/api.js` into
both package directories. The Node package includes the newly built host
addon and any existing supported addon from the other host. For a combined
tarball copy both tested `darwin-arm64.node` and `linux-x64.node` into
`node/` before packing. In a clean checkout only the current host will be
present. Rust builds from the packaged Blood sources in Cargo's OUT_DIR.

## Checks and package consumers

```bash
node bench/data/generate.cjs
node bench/rust-size.mjs
(
  cd bench
  node validate.mjs
  node sizes.mjs
  node pack.mjs
  # With both native files present use node pack.mjs --both
)
```

For validation without codecs, run `(cd bench && node validate.mjs --synthetic)`.
For published MATLAB data see [the LIVE and IVC checks](fixtures/README.md).
The recorded run used `node fixtures/authors.mjs` followed by
`node validate.mjs --authors` from this folder. To reproduce the two
compression measurements, invoke `sizes.mjs` from this folder under both
the official Node 24.24.0 build and Node 26.15.1 linked against zlib 1.2.12.
The payload check compares complete minified ES2022 exports with the entire
default reference ESM entry, gzip and Brotli at their Node defaults. It
adds loader and Wasm sizes after compressing each independently.

`pack.mjs` checks the allowlist, hashes, dependency tree and type declarations,
installs each tarball with `--offline --ignore-scripts` in a fresh directory
and calls the installed APIs. It also repacks the local ssim.js distribution.
The two library tarballs remain under `.local/packages/`. For a separate
consumer project the commands are, with the paths adjusted to your checkout,

```bash
npm install --offline --ignore-scripts /path/to/oliverj-ssim-blood-0.1.0.tgz
npm install --offline --ignore-scripts /path/to/oliverj-ssim-wasm-0.1.0.tgz
```

For Rust, use `ssim-blood = { path = "/path/to/ssim-blood/rust" }` in
your project's dependencies. The archive is in `rust/target/package/`.
The size probe runs `cargo package --offline --allow-dirty`, unpacks into
a temporary directory and runs `cargo tree --edges all --target all`,
release tests and both stripped executables against that copy.

## Serial timing runs

Set `CHROME_PATH` to a local Chromium executable or install the pinned
Playwright browser with `(cd bench && ./node_modules/.bin/playwright install chromium --only-shell)`.
Keep the machine idle. Never run two timing harnesses at the same time.
Chromium loads only a loopback test page. The old harness uses its own
intercepted test origin. Each command below waits for its predecessor.

```bash
# Optional archive replay in a new directory, before the product measurements.
bash bench/baseline.sh
(
  cd bench
  node smoke-browser.mjs
  node matrix.mjs
  node assembly.mjs
  node matrix-report.mjs
  node run.mjs node browser rust
  node report.mjs
  node storage.mjs
)
node bench/native.mjs
node bench/native.mjs speed
node bench/native.mjs hybrid
```

The [matrix](../results/matrix.json) is a short exploratory build screen.
It uses one JPEG Q85 pair per motif plus a synthetic F=1 case. Each trial
checks the score and records preparation time, comparison time and returned
score in that order. Native calls use preallocated buffers and the private
Node-API adapter. Wasm uses the full JS loader in Node. Compare flags
within a target only. The [assembly probe](../results/assembly.json)
reports static instruction counts and a sample disassembly line per opcode.
It reads whichever platform binaries are present. `LLVM_OBJDUMP` overrides
the tool. The [Linux smoke test](linux/README.md) can supply an x64 build
from a Mac without relying on virtualized timing.

The separate storage probe compares batches of one and sixteen in fresh
Node processes with the same two image buffers. This isolates growth from
the number of distinct decoded fixtures. Its Wasm measurements use Node.
The [raw memory samples](../results/storage.json) are process high-water
marks and can vary with page commitment and the runtime.

The public benchmark retains each method and candidate order, warm-up, raw
time and score in `results/{node,browser,rust}-{1,2,3}.json`. Inputs are
decoded in advance. No complete transcoding time is claimed. Use
`(cd bench && node report.mjs)` to validate and rebuild the tables from the
recorded files without generating any images. Run a single named host
with `node run.mjs node` or `node run.mjs browser` or `node run.mjs rust`
inside this folder, then pass the same names to `report.mjs`. The
additional Rust comparison has its own output files. The default compares
the packaged configuration to an in-house Rust reference. The `speed`
experiment switches Blood to opt 3. The `hybrid` experiment additionally
lets LLVM vectorize the filter and product loops. Both run on isolated
source copies and retain explicit SIMD luminance. The workflow in
[CI](../.github/workflows/ci.yml) checks behavior, package contents and
sizes independently of the manual timings.
