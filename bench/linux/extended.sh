#!/usr/bin/env bash
# Additional test only. Use rustc directly with a local target sysroot. Keep the
# native package build, the baseline guest image and the host toolchain intact.
set -euo pipefail
cd "$(dirname "$0")/../.."
work="$PWD/.local/linux"
sys="$work/sysroot"
out="$work/cross"
root="$work/extended-root"
llvm=${LLVM_BIN:-/opt/homebrew/opt/llvm@22/bin}
export BLOOD_LLVM_BIN="$llvm"
lld=${LLD:-"$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/ld.lld"}
export PATH="$(dirname "$lld"):$llvm:$PATH"
blood=${BLOOD:-blood}
target=x86_64-unknown-linux-gnu
archive="rust-std-1.93.0-$target"
rustc --version | grep -E '^rustc 1\.93\.0 '
"$blood" --version | grep -E '^blood 0\.0\.28( |$)'
printf '%s  %s\n' a849a418d0f27e69573e41763c395e924a0b98c16fcdc55599c1c79c27c1c777 \
  "$work/$archive.tar.xz" | shasum -a 256 -c -
mkdir -p "$out/core" "$root/wasm"
bsdtar -xf "$work/$archive.tar.xz" -C "$work" "$archive/rust-std-$target"
cp -R "$work/root/." "$root/"
cp wasm/ssim.wasm wasm/index.js wasm/api.js wasm/package.json "$root/wasm/"
cp bench/linux/{guest,extended}.mjs "$root/bench/"
cp rust/core/{kernel,package}.blood "$out/core/"
(
  cd "$out/core"
  BLOOD_OFFLINE=1 BLOOD_CPU=x86-64-v3 "$blood" build ssimb --offline --release --opt s \
    --lto off --target "$target" --emit staticlib --rt-prefix ssimb -o "$out/libssim_blood.a"
)

# The downloaded Debian sysroot uses merged /usr paths. Supply its linker
# scripts with the corresponding local aliases. The guest uses glibc's ELF CRT.
lib="$sys/usr/lib/x86_64-linux-gnu"
[[ -d "$sys/lib" ]] || ln -s usr/lib "$sys/lib"
[[ -d "$sys/lib64" ]] || ln -s usr/lib64 "$sys/lib64"
[[ -f "$lib/libgcc_s.so" ]] || ln -s libgcc_s.so.1 "$lib/libgcc_s.so"
flags=(--edition 2021 --target "$target" --sysroot "$work/$archive/rust-std-$target" -C opt-level=s)
rustc "${flags[@]}" --crate-name ssim_blood --crate-type rlib rust/src/lib.rs \
  -o "$out/libssim_blood.rlib"
rustc "${flags[@]}" bench/rust/src/main.rs --extern ssim_blood="$out/libssim_blood.rlib" \
  -C linker="$llvm/clang" -C link-arg="--target=$target" -C link-arg="--sysroot=$sys" \
  -C link-arg="--ld-path=$lld" -C link-arg=-nostartfiles -C link-arg="$lib/Scrt1.o" \
  -C link-arg="$lib/crti.o" -C link-arg="$lib/crtn.o" -C strip=symbols \
  -L native="$out" -L native="$lib" -l static=ssim_blood -l m -l pthread -l dl \
  -o "$root/bin/check-rust"
rustc --version > "$out/compiler.txt"
(
  cd "$root"
  export COPYFILE_DISABLE=1
  find . -print | cpio -o -H newc > "$work/extended.cpio"
)
