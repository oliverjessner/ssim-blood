#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."
export BLOOD_OFFLINE=1
blood=${BLOOD:-blood}
"$blood" --version | grep -E '^blood 0\.0\.28( |$)'
export NODE_INCLUDE=${NODE_INCLUDE:-"$(node -p "require('node:path').resolve(process.execPath,'../../include/node')")"}
mkdir -p .local/build
out="$PWD/.local/build"
case "$(uname -s)-$(uname -m)" in
  Darwin-arm64) cpu=apple-m1; name=darwin-arm64; lto=thin ;;
  Linux-x86_64) cpu=x86-64-v3; name=linux-x64; lto=off ;;
  *) echo "Unsupported native host" >&2; exit 1 ;;
esac
(
  cd rust
  "$blood" check --all-errors
  "$blood" test
  BLOOD_CPU=$cpu "$blood" build ssimb --offline --release --opt s --lto "$lto" --emit staticlib \
    --emit-header "$out/ssim.h" -o "$out/libssim.a"
  unset BLOOD_CPU
  # Older Apple Clang releases omit the WebAssembly target. Keep the
  # alternate compiler local to this invocation so native builds use Xcode.
  if [ -n "${BLOOD_WASM_CC:-}" ]; then export BLOOD_CC="$BLOOD_WASM_CC"; fi
  "$blood" build ssimb --offline --release --opt s --lto full --target wasm32-unknown-unknown \
    --emit cdylib -o "$out/raw.wasm"
)
bash scripts/link.sh "$out" "node/$name.node" 65536
node bench/optimize.mjs "$out/raw.wasm" wasm/ssim.wasm
cp scripts/api.js node/
cp scripts/api.js wasm/
