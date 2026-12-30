# Tauri 2 command example

The example keeps decoded RGBA8 buffers in Rust state. Its webview calls
`window.__TAURI__.core.invoke('compare_batch')` and receives four Gaussian SSIM
scores. No pixels cross the IPC boundary. The standalone app owns all Tauri
dependencies. Neither the Rust library nor the plain Rust consumer depends on Tauri.
The example enables `float_roundtrip` in Tauri's JSON decoder to preserve
the last bit when an IPC response is deserialized back into Rust.

Use Blood 0.0.28 on PATH, Rust 1.99.1 and the native Tauri development tools.
On macOS this includes Xcode Command Line Tools. On Ubuntu 24.04 install
`libwebkit2gtk-4.1-dev` and `libgtk-3-dev` alongside the compiler toolchain.
Run the following commands from the repository root. The first command only
fetches the example dependencies.

```sh
cargo fetch --manifest-path examples/tauri/Cargo.toml --locked --target "$(rustc -vV | sed -n 's/^host: //p')"
cargo run --manifest-path examples/tauri/Cargo.toml --locked --offline
cargo run --manifest-path examples/tauri/Cargo.toml --locked --offline --features desktop
```

The default run is headless. It sends a request through Tauri's test runtime,
checks that an unknown command fails and deserializes the registered command's
response. The desktop feature opens a WRY webview using the same Rust handler
and local HTML and JavaScript. The [distribution test](../rust/README.md)
builds the desktop feature and runs the headless IPC test against the unpacked
crate. By default it does not open a graphical window.

On macOS, with a graphical session, opt in to a real WRY round trip against
the packaged library. This launches the desktop executable with its window
hidden. The webview sends the four scores back to a test-only command after
the JavaScript promise resolves. The application exits automatically and
the runner checks the returned scores within a 30-second timeout.

```sh
SSIM_DESKTOP_SMOKE=1 node tests/rust-consumers.mjs
```
