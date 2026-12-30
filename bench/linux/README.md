# Optional Linux x64 smoke test from macOS ARM64

The [recorded run](../../results/linux.json) used QEMU 11.1.0 with TCG, a Debian 13.8 kernel and glibc 2.41, and Node v24.24.0 for x64. With AVX2, six synthetic image pairs covering factors 1–5 matched ssim.js 5.0.1 bit for bit. The guest also checked the public API and five direct adapter rejections. A fresh guest with AVX2 masked rejected the addon at import. This exercise covers the Linux Node addon only. It supplies no native performance, browser or Rust results.

The cross-build used Blood 0.0.28 with `BLOOD_CPU=x86-64-v3`, `--opt s` and `--lto off`. Clang 22 compiled the baseline C adapter with `-Oz`. LLD 21.1.8 linked it with the static Blood archive against Debian glibc. The tested addon imports `fstat@GLIBC_2.33`, so this binary requires glibc 2.33 or later. The source build on another Linux distribution may target a different minimum.

## Reproduce

Run from the repository root with the private benchmark dependencies installed. The commands require Bash, curl, shasum, bsdtar, cpio with newc support, timeout, qemu-system-x86_64, Blood 0.0.28, LLVM 22 and LLD. The script defaults to Homebrew LLVM 22 and the GNU LLD wrapper shipped with the active Rust toolchain. Override `LLVM_BIN` or `LLD` with absolute paths if needed.

```bash
export BLOOD="$(command -v blood)"
bash bench/linux/fetch.sh
bash bench/linux/build.sh
bash bench/linux/boot.sh
node bench/linux/evidence.mjs
```

Only the fixture fetch needs network access. The [pinned checksums](sources.txt) come from the [Debian installer SHA256SUMS](https://deb.debian.org/debian/dists/trixie/main/installer-amd64/20250803+deb13u8/images/SHA256SUMS), the [Debian amd64 package index](https://deb.debian.org/debian/dists/trixie/main/binary-amd64/by-hash/SHA256/be3d7d96a040eda0505c1808cccc67f183bbc05dff0842c50f88e6c396557412) and [Node SHASUMS256](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt). Debian mirrors rotate. Previously downloaded files can be reused offline after checksum verification.

Every guest boots from a local initramfs without a network adapter, persistent disk or mounted host directory. The private fixture files, disassembly, symbol table and serial logs stay under `.local/linux/`. Run separately from all benchmarks. To include the tested binary when measuring the dual-target npm package, copy `.local/linux/opt-s/linux-x64.node` to `node/linux-x64.node` after verification.

## Additional Rust and Wasm checks

In the [extended run](../../results/linux-extended.json), the Node addon, Rust host and Wasm loader each matched all six ssim.js scores bit for bit. The Rust host checked identity and equality between `ssim`, `compare` and `compare_many`. The loader passed the 122 rejection checks. With AVX2 masked, the Rust host returned `UnsupportedCpu` and the Node addon failed at import as expected.

The optional second image uses Rust 1.93.0 and the already built Wasm package. It runs the existing private Rust correctness host with identical synthetic RGBA8 bytes and tests the Wasm ESM loader inside Linux Node. Guest V8 does not establish Linux browser support. Direct cross-compilation tests the crate's Rust source and statically linked Blood ABI. Cargo packaging and the host-only build script need separate tests on native machines.

Run after the commands above. The Rust standard library archive is pinned by the [official Rust 1.93.0 manifest](https://static.rust-lang.org/dist/2026-01-22/channel-rust-1.93.0.toml). The script checks its SHA-256 digest before extraction, passes a private sysroot directly to rustc, and uses Clang and LLD with the Debian sysroot. No rustup installation or Cargo host override is involved.

```bash
archive=rust-std-1.93.0-x86_64-unknown-linux-gnu.tar.xz
curl -fsSL --proto '=https' "https://static.rust-lang.org/dist/2026-01-22/$archive" -o ".local/linux/$archive"
bash bench/linux/extended.sh
bash bench/linux/boot.sh extended
node bench/linux/evidence.mjs extended
cp .local/linux/extended.json results/linux-extended.json
```

The second image, logs and summary use the `extended` prefix under `.local/linux/`. The initial `guest.cpio`, its two serial logs and `results/linux.json` remain available for independent replay.
