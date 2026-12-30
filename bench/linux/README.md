# Linux x64 smoke checks from macOS ARM64

These tests boot a diskless Debian x86-64 kernel under QEMU TCG, first with
x86-64-v3 features and again with AVX2 masked. The guest has no network
adapter, mounted host directories or persistent disk. Its fixtures, binaries,
disassembly and serial logs stay under `.local/linux/`. Run separately from
performance measurements. Emulation supplies functional evidence only.

## Recorded results

QEMU 11.1.0 booted Linux 6.12.117+deb13-amd64 with glibc 2.41 and Node
v24.24.0. All 16 consumer scores across the four packages were bit-identical
to ssim.js 5.0.1. All 18 additional scores on the six larger and boundary
fixtures matched exactly across Node, Rust and Wasm. There were no
non-finite scores. Node and Wasm each rejected 122 invalid public calls.
The native adapter rejected five more invalid calls. Without AVX2, the
addon refused to load and the Rust consumer returned `UnsupportedCpu`.

The four package SHA-256 values recorded in the [extended results](../../results/linux-extended.json)
match the tested macOS distributions. The Linux addon is 20,640 bytes and
imports `fstat@GLIBC_2.33`, so this binary requires glibc 2.33 or later.

## Coverage

- [Node checks](../../results/linux.json) use a staged npm tarball including
  the cross-built addon. The host installs it offline with scripts disabled
  and includes the installed files in the guest. The guest imports the public
  package by name, runs the standalone Node consumer and checks synthetic
  pairs spanning Wang factors 1–5, invalid inputs and the private adapter.
  Import must fail in the second VM with AVX2 unavailable.
- [Extended checks](../../results/linux-extended.json) include the Wasm npm
  installation in Linux Node, the unpacked Rust crate, the standalone Rust
  example and the native Blood example. The guest compares the same four
  deterministic scores across all integrations with `ssim.js@5.0.1` at
  absolute tolerance 1e-10. The Rust host also checks the six synthetic
  pairs, identity and agreement across the three scoring methods. It must
  return `UnsupportedCpu` without AVX2. The native Blood example targets
  x86-64-v3 directly and runs only in the positive guest.

The host cross-builds Rust using the crate's Rust source and packaged
Blood workspace. The standalone Blood example uses the public source archive
in a fresh workspace. Blood 0.0.28 emits the complete `consumer.main` LLVM IR
for Linux. Clang compiles those shards at `-O3 -march=x86-64-v3 -ffp-contract=off`
and links them against the Debian sysroot. There is no FFI shim on that path.
These checks do not run Cargo, Tauri or an
actual browser inside Linux. Native Linux speed and packaging require
separate testing on a suitable host.

## Reproduce

Begin with built macOS and Wasm packages, a fresh Rust archive from
`node bench/rust-size.mjs`, the Blood source archive from
`node tests/blood-consumers.mjs` and the private benchmark dependencies. Run from
the repository root. Required tools include Bash, Node, npm, curl, shasum,
bsdtar, cpio with newc support, timeout, qemu-system-x86_64, Blood 0.0.28,
LLVM 22, Rust 1.93.0 and LLD. Scripts default to Homebrew LLVM 22 and
Rust's GNU LLD wrapper. Set `LLVM_BIN` or `LLD` to override those paths.

```bash
export BLOOD="$(command -v blood)"
export RUSTUP_TOOLCHAIN=1.93.0
bash bench/linux/fetch.sh
bash bench/linux/build.sh
bash bench/linux/boot.sh
node bench/linux/evidence.mjs
bash bench/linux/extended.sh
bash bench/linux/boot.sh extended
node bench/linux/evidence.mjs extended
cp .local/linux/opt-s/linux-x64.node node/linux-x64.node
```

Only fixture fetching needs network access. The [pinned checksums](sources.txt)
come from the [Debian installer SHA256SUMS](https://deb.debian.org/debian/dists/trixie/main/installer-amd64/20250803+deb13u8/images/SHA256SUMS),
[Debian amd64 package index](https://deb.debian.org/debian/dists/trixie/main/binary-amd64/by-hash/SHA256/be3d7d96a040eda0505c1808cccc67f183bbc05dff0842c50f88e6c396557412),
[Node SHASUMS256](https://nodejs.org/dist/v24.24.0/SHASUMS256.txt)
and [Rust 1.93.0 manifest](https://static.rust-lang.org/dist/2026-01-22/channel-rust-1.93.0.toml).
Debian mirrors rotate. Previously downloaded files are verified again
before reuse. The private Rust sysroot is passed directly to rustc.

The addon uses Blood `--opt s --lto off` with `BLOOD_CPU=x86-64-v3`, a
baseline x64 C adapter built with Clang `-Oz`, and LLD against Debian glibc.
Inspect the recorded `glibcImports` before distributing a binary. A build on
another Linux system can require a different minimum glibc version.
