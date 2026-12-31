#!/usr/bin/env bash
# Private repository tasks. Neither library runs installation scripts.
set -eu
cd "$(dirname "$0")/.."
task=$1
shift

if [ "$task" = install ]; then
  # Keep the existing lockfile and the tools under bench/node_modules.
  npm ci --prefix bench --include=dev --ignore-scripts --no-audit --no-fund
  # Link the checkout so rebuilding updates both examples without repacking.
  flags=(--offline --no-save --package-lock=false --install-links=false --ignore-scripts --no-audit --no-fund)
  npm install --prefix examples/node "${flags[@]}" "$PWD/node"
  npm install --prefix examples/browser "${flags[@]}" "$PWD/wasm"
  exit 0
fi

if [ -z "${BLOOD:-}" ] && [ -x .local/tools/blood ]; then
  export BLOOD="$PWD/.local/tools/blood"
fi
if [ ! -d bench/node_modules/binaryen ]; then
  echo 'Run npm install in the repository root first.' >&2
  exit 1
fi

build_ssim_bindings() {
  local compiler host linker llvm
  if ! command -v "${BLOOD:-blood}" >/dev/null; then
    echo 'Install Blood 0.0.28 on PATH or set BLOOD to its executable. See bench/README.md.' >&2
    exit 1
  fi
  # Prefer explicit overrides. Rust 1.99.1 includes a compatible Wasm linker.
  if [ -z "${BLOOD_WASM_LD:-}" ] && ! command -v wasm-ld >/dev/null; then
    compiler=$(rustup which --toolchain 1.99.1 rustc 2>/dev/null || command -v rustc)
    host=$("$compiler" -vV | sed -n 's/^host: //p')
    linker=$("$compiler" --print sysroot)/lib/rustlib/$host/bin/gcc-ld/wasm-ld
    if [ -x "$linker" ]; then export BLOOD_WASM_LD="$linker"; fi
  fi
  if [ "$(uname -s)" = Darwin ] && [ -z "${BLOOD_WASM_CC:-}" ] &&
     ! clang --print-targets | grep -qw wasm32 && command -v brew >/dev/null; then
    llvm=$(brew --prefix llvm@22)
    if [ -x "$llvm/bin/clang" ]; then export BLOOD_WASM_CC="$llvm/bin/clang"; fi
  fi
  bash scripts/build.sh
}

case "$task" in
  build)
    build_ssim_bindings
    cargo build --manifest-path rust/Cargo.toml --release --offline --locked
    ;;
  test)
    build_ssim_bindings
    "${BLOOD:-blood}" test --engine native
    cargo test --manifest-path rust/Cargo.toml --offline --locked
    cargo build --manifest-path bench/rust/Cargo.toml \
      --target-dir bench/rust/target --release --offline --locked
    cd bench
    SSIM_LOCAL_RESULTS="${SSIM_LOCAL_RESULTS:-1}" node validate.mjs --synthetic
    ;;
  benchmark)
    if [ "$#" -eq 0 ]; then set -- node browser rust blood; fi
    for host in "$@"; do
      case "$host" in
        node|browser|rust|blood) ;;
        *) echo "Unknown benchmark host: $host" >&2; exit 1 ;;
      esac
    done
    build_ssim_bindings
    export SSIM_LOCAL_RESULTS=1
    if [ -d .local/consumer-browsers ]; then
      export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-$PWD/.local/consumer-browsers}"
    fi
    cd bench
    if [[ " $* " == *" browser "* ]]; then node smoke-browser.mjs; fi
    node data/generate.cjs --if-missing
    node run.mjs "$@"
    node report.mjs "$@"
    echo 'Report: .local/results/benchmark.md'
    ;;
  *) echo "Unknown task: $task" >&2; exit 1 ;;
esac
