# Independent Rust consumer

This application depends only on the public `ssim-blood` crate. It exercises pairwise and batch comparison, reuses the prepared original after a validation error, and releases it via Rust's normal drop semantics.

With the local Blood 0.0.28 compiler on PATH, run from the repository root.

```sh
cargo run --manifest-path examples/rust/Cargo.toml --locked --offline
```

For the distribution test, run `node bench/rust-size.mjs` followed by `node tests/rust-consumers.mjs` after installing the [Tauri example dependencies](../tauri/README.md) and private benchmark tools. The test extracts the actual crate and copies both consumer projects to a temporary directory outside the repository. It verifies the Cargo dependency path, checks the Rust-only dependency tree and compares four decoded RGBA8 fixtures with `ssim.js@5.0.1`.
