# ssim-blood

Compute the mean Gaussian structural similarity of two decoded, tightly packed RGBA8 images. The default profile matches `ssim.js@5.0.1` with Wang downsampling and an 11 × 11 Gaussian window. Alpha is ignored. Both sides must be in 11..=16384. The score is a number. An identical image scores 1.

Build on the target host with Rust 1.85+, Cargo and the **local** Blood 0.0.28 release, including its adjacent `std-store`. Put `blood` on PATH or set `BLOOD` to an absolute path. Supported builds are Apple Silicon (macOS 15+ with Xcode Command Line Tools) and Linux x86-64-v3 (glibc 2.27+, Clang 16+). The build script invokes Blood offline, builds beneath Cargo's `OUT_DIR` and statically links the kernel. No dependency crates or runtime downloads are required.

```rust
use ssim_blood::{ssim, prepare, Image};

let pixels = vec![128; 32 * 24 * 4];
let original = Image { width: 32, height: 24, data: &pixels };
let darker = Image { data: &[64; 32 * 24 * 4], ..original };
let score = ssim(original, darker)?;
let mut reference = prepare(original)?;
assert_eq!(reference.compare(darker)?, score);
assert_eq!(reference.compare_many(&[original, darker])?, [1.0, score]);
# Ok::<(), ssim_blood::Error>(())
```

Preparation retains no input slices. The workspace holds the downsampled reference and its first two local moments, plus scratch planes reused across comparisons. Only the result vector scales with the batch size. Drop the reference to free this memory. Use `Workspace::new` and `Workspace::prepare` to reserve it ahead of time. To reuse its allocation for another original, consume the reference with `into_workspace`.

## Tauri backend

In your app, use decoded images already managed by the Rust backend. Return only the scores over IPC. The app supplies Tauri and registers the command with its existing handler. This crate has no Tauri dependency.

```ignore
use ssim_blood::{Image, prepare};

struct Batch {
    width: u32,
    height: u32,
    original: Vec<u8>,
    variants: Vec<Vec<u8>>,
}

#[tauri::command]
fn compare_batch(batch: tauri::State<'_, Batch>) -> Result<Vec<f64>, String> {
    let source = Image {
        data: &batch.original, width: batch.width, height: batch.height,
    };
    let mut reference = prepare(source).map_err(|error| error.to_string())?;
    batch.variants.iter()
        .map(|data| reference.compare(Image { data, ..source }))
        .collect::<Result<Vec<_>, _>>()
        .map_err(|error| error.to_string())
}
```
