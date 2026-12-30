#!/usr/bin/env bash
# Assemble a disposable x86-64 guest and the exact Node package sources. No
# network, virtual disk, system installation or change to the host package.
set -euo pipefail
cd "$(dirname "$0")/../.."
work="$PWD/.local/linux"
sys="$work/sysroot"
root="$work/root"
node=node-v24.24.0-linux-x64
llvm=${LLVM_BIN:-/opt/homebrew/opt/llvm@22/bin}
export BLOOD_LLVM_BIN="$llvm"
lld=${LLD:-"$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/ld.lld"}
blood=${BLOOD:-blood}
"$blood" --version | grep -E '^blood 0\.0\.28( |$)'
mkdir -p "$sys" "$root"/{dev,proc,sys,tmp,lib64,lib,node,bin,bench/fixtures,bench/node_modules}
while read -r sha url; do
  file="$work/${url##*/}"
  printf '%s  %s\n' "$sha" "$file" | shasum -a 256 -c -
  case "$file" in
    *.deb) bsdtar -xOf "$file" data.tar.xz | bsdtar -xf - -C "$sys" ;;
    *.tar.xz) bsdtar -xf "$file" -C "$work" "$node/bin/node" "$node/include/node" ;;
  esac
done < bench/linux/sources.txt

lib="$sys/usr/lib/x86_64-linux-gnu"
cp -L "$lib/ld-linux-x86-64.so.2" "$root/lib64/"
for name in libc.so.6 libm.so.6 libpthread.so.0 libdl.so.2 libstdc++.so.6 libgcc_s.so.1; do
  cp -L "$lib/$name" "$root/lib/"
done
cp "$sys/usr/bin/busybox" "$work/$node/bin/node" "$root/bin/"
cp bench/linux/init "$root/init"
chmod +x "$root/init"
cp bench/linux/guest.mjs "$root/bench/"
cp bench/fixtures/safety.mjs "$root/bench/fixtures/"
cp -R bench/node_modules/ssim.js "$root/bench/node_modules/"

for opt in s; do
  dir="$work/opt-$opt"
  mkdir -p "$dir" "$root/opt-$opt"
  (
    cd rust/core
    BLOOD_OFFLINE=1 BLOOD_CPU=x86-64-v3 "$blood" build ssimb --offline --release --opt "$opt" \
      --lto off --target x86_64-unknown-linux-gnu --emit staticlib \
      --emit-header "$dir/ssim.h" -o "$dir/libssim.a"
  )
  "$llvm/clang" --target=x86_64-unknown-linux-gnu --sysroot="$sys" -std=c11 -Oz \
    -Wall -Wextra -Werror -fPIC -fvisibility=hidden -I"$work/$node/include/node" \
    -isystem "$sys/usr/include/x86_64-linux-gnu" -I"$dir" -c node/addon.c -o "$dir/addon.o"
  "$lld" -shared --exclude-libs=ALL --gc-sections -s -z relro -z now \
    "$dir/addon.o" "$dir/libssim.a" "$lib/libc.so.6" -o "$dir/linux-x64.node"
  cp "$dir/linux-x64.node" node/index.js scripts/api.js node/package.json "$root/opt-$opt/"
  "$llvm/llvm-readelf" --dyn-syms "$dir/linux-x64.node" > "$dir/dynamic.txt"
  "$llvm/llvm-objdump" -d "$dir/linux-x64.node" > "$dir/assembly.txt"
  wc -c "$dir/linux-x64.node"
done
cp "$work/opt-s/linux-x64.node" "$root/node/"
(
  cd "$root"
  export COPYFILE_DISABLE=1
  find . -print | cpio -o -H newc > "$work/guest.cpio"
)
