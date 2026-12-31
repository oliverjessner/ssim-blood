# Build, test and measure

Run from the repository root unless a command explicitly changes directory.
The supplied `ssim/` and `ssim-data/` trees are historical inputs.

## npm commands

Run `npm install` and `npm run build` in the repository root. Installation
uses the private lockfile in `bench/` and links the examples to the local
Node and Wasm packages. Allow the root postinstall script for this step.
Use `npm start` for Node or `npm run browser` for the local browser example.
The build uses `.local/tools/blood` when available and respects `BLOOD`,
`BLOOD_WASM_CC` and `BLOOD_WASM_LD`.

- `npm test` builds the current code, runs the Blood and Rust tests and
  saves the cross-language checks in `.local/results/validation-synthetic.json`.
  This needs no browser or image codecs. The independent package, Tauri and
  browser tests are covered in [Checks and package consumers](#checks-and-package-consumers).
- `npm run benchmark` runs the four hosts serially. Limit a run with
  `npm run benchmark -- node browser` or `npm run benchmark -- rust blood`.
  Missing decoded images are generated with ImageMagick 7 and curl.
  Supply `CHROME_PATH` or install Chromium with
  `./bench/node_modules/.bin/playwright install --only-shell chromium`.
  The local browser cache at `.local/consumer-browsers/` is also supported.
- npm runs replace the corresponding local outputs in `.local/results/`.
  Open `.local/results/benchmark.md` for the latest selected hosts.
  The manual reproduction commands below write to the tracked `results/`
  directory and can replace the recorded evidence.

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
  macOS CI uses Xcode 26.3. If the signed addon exceeds 64 KiB, the
  linker script retries with a size-optimized C wrapper, chained fixups
  and ad hoc signing directly in the linker. Both signatures are verified
  with `codesign` when selected.
  The same integrity, numerical and size checks apply to that binary.
- Use Node.js ≥22.14 with matching C headers, npm, Rust ≥1.85 and Cargo.
  The private harness uses Bash, Clang, tar and a system `/usr/bin/time`
  (GNU time on Linux). Use a recent linker for ThinLTO on Apple Silicon.
  Blood 0.0.28 produces LLVM 22 bitcode. LLD 21 failed to read a Wasm
  attribute on the tested host. If `clang --print-targets` omits wasm32,
  install Homebrew LLVM 22 and set `BLOOD_WASM_CC="$(brew --prefix llvm@22)/bin/clang"`
  in the environment for `scripts/build.sh`. This leaves native compiler
  selection unchanged. Use `wasm-ld` 22+ on PATH or set
  `BLOOD_WASM_LD` to an absolute path. CI uses the LLD 23 wrapper from
  Rust 1.99.1. LLVM's `llvm-objdump` is used only for the assembly report.
- Browser builds target `wasm32-unknown-unknown`. Use a modern browser with
  ES2022 modules and non-relaxed WebAssembly SIMD128. Browser consumer tests
  use Chromium, Firefox and WebKit. Only Chromium is timed. The private development tools include Binaryen 125.0.0
  for dead-code elimination, esbuild 0.28.2 for measurement and bundling,
  Playwright 1.62.1 and TypeScript 6.0.3. None ship in a library.
- Full fixture generation needs curl and ImageMagick 7 with JPEG and WebP.
  See [the manifest](data/manifest.json) for the actual versions, encoder
  flags, dimensions, hashes and bytes. Different encoders may produce
  different files. The first run downloads the pinned NASA photo unless
  `bench/data/astronaut.png` is present. Synthetic images are rasterized
  locally. The authors' fixtures are a separate optional download.
- Python 3's standard library and Git are used by the Blood source archive
  test. The [Tauri example](../examples/tauri/) has its own lockfile and
  platform prerequisites. Use Rust 1.99.1 to build this example.

## Local build

```bash
# This checkout has a verified local compiler. Elsewhere install it on PATH.
if [ -x .local/tools/blood ]; then export PATH="$PWD/.local/tools:$PATH"; fi
export RUSTUP_TOOLCHAIN=1.99.1
export NODE_INCLUDE="$(node -p "require('node:path').resolve(process.execPath,'../../include/node')")"
# If wasm-ld is missing, use a matching installed Rust toolchain.
host=$(rustc +1.99.1 -vV | sed -n 's/^host: //p')
export BLOOD_WASM_LD="$(rustc +1.99.1 --print sysroot)/lib/rustlib/$host/bin/gcc-ld/wasm-ld"
npm ci --prefix bench --ignore-scripts --no-audit --no-fund
bash scripts/build.sh
blood test --engine native
blood run consumer.main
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
node tests/blood-consumers.mjs
node bench/rust-size.mjs
(
  cd bench
  node validate.mjs
  node sizes.mjs
  node pack.mjs
  # With both native files present use node pack.mjs --both
  ./node_modules/.bin/playwright install --only-shell chromium firefox webkit
)
node tests/js-consumers.mjs
cargo fetch --locked --manifest-path examples/tauri/Cargo.toml --target "$(rustc -vV | sed -n 's/^host: //p')"
node tests/rust-consumers.mjs
node tests/parity.mjs
```

The Blood test creates a deterministic source archive, unpacks it, and
builds the example twice. One build uses a sibling workspace dependency.
The other pins an isolated local Git snapshot by full revision, takes the
remote offline and builds from the frozen lock. No public remote is needed.
The package has no FFI or host capabilities. The archive test checks these
manifest properties and the content of each file, including the MIT license.
Use `node tests/blood-consumers.mjs --pack-only` to create and inspect the
source archive without compiling the consumers.

On Linux use Playwright's `--with-deps` flag if OS libraries are missing.
The harness honors `CHROMIUM_PATH`, `FIREFOX_PATH` and `WEBKIT_PATH` for
custom Playwright browser executables. The separate timing tool uses
`CHROME_PATH`. Rust consumers use the unpacked crate, compile WRY and
invoke the registered command via Tauri's test runtime. For a live desktop
round trip use `SSIM_DESKTOP_SMOKE=1 node tests/rust-consumers.mjs` with
a graphical session before the parity step.

The [parity check](../tests/parity.mjs) verifies hashes, the four scores
from each installed client, offline loading and dependency counts. It
limits the Blood, Rust, Node and Wasm archives to 6, 12, 48 and 8 KiB
respectively, individual Mac and Linux addons to 64 and 40 KiB, the Wasm
module to 4 KiB and the stripped Rust host increase to 64 KiB. These
regression ceilings supplement the relative npm and browser budgets.
The raw, gzip and Brotli archive comparison uses the uncompressed tar
stream. Original archive sizes are reported separately.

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
  node wasm-options.mjs
  node assembly.mjs
  node matrix-report.mjs
  node run.mjs node browser rust blood
  node report.mjs
  node storage.mjs
  node bindings.mjs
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

The [Chromium comparison](../results/wasm-options.md) loads the three
full-LTO builds from the matrix with the same ESM loader. To include the
original binary, also set `BENCH_PREVIOUS=../.local/previous` for that command.
The [initial z run](../results/wasm-z/benchmark.md) preserves the complete
smaller build's browser measurements. Rebuild that report with
`node report.mjs --wasm-z`. The current build uses s. Its browser runs
include all six batch lengths and all four motifs.

The separate storage probe compares all six batch lengths in fresh
Node processes with the same two image buffers. This isolates growth from
the number of distinct decoded fixtures. Its Wasm measurements use Node.
The [raw memory samples](../results/storage.json) are process high-water
marks and can vary with page commitment and the runtime. It counts explicit JS
result and workspace allocations, Wasm instances and growth, and Rust allocator
requests. The Blood host records per-thread allocation and byte counters.
The [binding probe](bindings.mjs) times blocks of 8,192 hot comparisons on
11 × 11 images in randomized order. It estimates incremental wrapper costs by
subtracting matched raw calls. Node's direct call includes Node-API, the
Rust baseline includes the ABI and trap check, and native Blood has no FFI.
Wasm copy and resident-buffer probes run in Node. Small signed differences
include timing noise. These private diagnostics never replace consumer tests.

The public benchmark retains each method and candidate order, warm-up, raw
time and score in `results/{node,browser,rust,blood}-{1,2,3}.json`. Inputs are
decoded in advance. No complete transcoding time is claimed. Use
`(cd bench && node report.mjs)` to validate and rebuild the tables from the
recorded files without generating any images. Run a single named host
with `node run.mjs node`, `node run.mjs browser`, `node run.mjs rust` or `node run.mjs blood`
inside this folder, then pass the same names to `report.mjs`. The
additional Rust comparison has its own output files. The default compares
the packaged configuration to an in-house Rust reference. The `speed`
experiment switches Blood to opt 3. The `hybrid` experiment additionally
lets LLVM vectorize the filter and product loops. Both run on isolated
source copies and retain explicit SIMD luminance. The workflow in
[CI](../.github/workflows/ci.yml) checks behavior, package contents and
sizes independently of the manual timings.

### Previous implementation

The [archived measurements](../results/previous/) and original 16-variant
manifest are from `d7a2a549f98e74f5a93553804ad50bb3cc285761`. The expanded
manifest keeps those entries first and adds JPEG and WebP at Q98, 90, 80,
70, 60, 45, 30 and 20. The benchmark checks the decoded SHA-256 digests.
For N=1 it selects JPEG Q85. For N>1 it shuffles the first N entries.

To pair original builds on the same host, preserve the earlier built
`node/` and `wasm/` folders under `.local/previous/`. Use
`BENCH_PREVIOUS=../.local/previous node run.mjs node browser rust blood`
from this directory. The old JS packages participate in each randomized
photo and dashboard round. The earlier Rust library is extracted from that
commit via `git archive` and built with the same variable-length timing host
and compiler. Its original driver accepted only 16 variants. Run
`node rust.mjs --previous-only` for this separate four-motif comparison.
The harness verifies previous JS build hashes against the archive.
Compilers, signing and linkers can affect these digests. Without
the previous binaries, omit the variable and use the archived results for
historical context. No earlier standalone Blood package existed.
