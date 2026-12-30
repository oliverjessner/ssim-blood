#!/usr/bin/env bash
set -eu
cd core
blood check --all-errors
blood test
blood build ssimb --release --opt 3 --emit staticlib --emit-header ../ssim.h -o ../libssim.a
blood build ssimb --release --opt z --target wasm32-unknown-unknown --emit cdylib -o ../ssim.wasm
cd ..
ls -l libssim.a ssim.wasm
: "${NODE_INCLUDE:?Directory with node_api.h}"
clang -O3 -fPIC -shared -fvisibility=hidden -I"$NODE_INCLUDE" -Wl,--exclude-libs,ALL -Wl,--gc-sections -s addon.c libssim.a -pthread -lm -ldl -o ssim.node
rustc rust.rs --edition=2021 -O -L native=. -o check-rust
