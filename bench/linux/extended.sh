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
mkdir -p "$out" "$root"
bsdtar -xf "$work/$archive.tar.xz" -C "$work" "$archive/rust-std-$target"
cp -R "$work/root/." "$root/"
node bench/linux/pack.mjs wasm
cp bench/linux/{guest,extended}.mjs "$root/bench/"
cp rust/target/package/ssim-blood-0.1.0.crate "$out/ssim-blood.crate"
crate=$(mktemp -d "$out/source.XXXXXX")
bsdtar -xf "$out/ssim-blood.crate" --strip-components 1 -C "$crate"
for path in rust/blood/*.blood rust/ffi/*.blood rust/workspace.blood rust/src/lib.rs; do
  cmp "$path" "$crate/${path#rust/}"
done
(
  cd "$crate"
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
rustc "${flags[@]}" --crate-name ssim_blood --crate-type rlib "$crate/src/lib.rs" \
  -o "$out/libssim_blood.rlib"
build_rust_host() {
  rustc "${flags[@]}" "$1" --extern ssim_blood="$out/libssim_blood.rlib" \
    -C linker="$llvm/clang" -C link-arg="--target=$target" -C link-arg="--sysroot=$sys" \
    -C link-arg="--ld-path=$lld" -C link-arg=-nostartfiles -C link-arg="$lib/Scrt1.o" \
    -C link-arg="$lib/crti.o" -C link-arg="$lib/crtn.o" -C strip=symbols \
    -L native="$out" -L native="$lib" -l static=ssim_blood -l m -l pthread -l dl \
    -o "$root/bin/$2"
}
build_rust_host bench/rust/src/main.rs check-rust
build_rust_host examples/rust/src/main.rs rust-example
rustc --version > "$out/compiler.txt"

# Compile the standalone public Blood consumer, including its main and runtime.
# Use the Debian linker inputs explicitly instead of the host's Darwin CRT.
app=$(mktemp -d "$out/blood.XXXXXX")
ir="$app/ir"
mkdir -p "$app/rust/blood" "$app/examples/blood"
cp .local/packages/ssim-0.1.0.tar.gz "$out/ssim.tar.gz"
bsdtar -xf "$out/ssim.tar.gz" --strip-components 1 -C "$app/rust/blood"
for path in rust/blood/*.blood; do cmp "$crate/${path#rust/}" "$app/$path"; done
cp examples/blood/*.blood "$app/examples/blood/"
printf 'Workspace { members: ["rust/blood", "examples/blood"] }\n' > "$app/workspace.blood"
(
  cd "$app"
  BLOOD_OFFLINE=1 BLOOD_CPU=x86-64-v3 "$blood" build consumer.main --offline \
    --target "$target" --emit ir -o "$ir"
)
grep -q "^target: $target$" "$ir/MANIFEST.txt"
"$llvm/clang" --target="$target" --sysroot="$sys" --ld-path="$lld" -march=x86-64-v3 \
  -O3 -ffp-contract=off -ffunction-sections -fdata-sections -fPIC -pie -nostdlib -Wl,--gc-sections -s \
  "$lib/Scrt1.o" "$lib/crti.o" "$ir"/*.ll -L"$lib" -lm -lc -lgcc_s \
  "$lib/crtn.o" -o "$root/bin/blood-example"
(
  cd "$root"
  export COPYFILE_DISABLE=1
  find . -print | cpio -o -H newc > "$work/extended.cpio"
)
