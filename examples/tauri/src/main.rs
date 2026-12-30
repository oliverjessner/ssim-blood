use ssim_blood::{prepare, ssim, Image};

const BYTES: usize = 11 * 11 * 4;
struct Frames {
    black: [u8; BYTES],
    white: [u8; BYTES],
    ramp1: [u8; BYTES],
    ramp2: [u8; BYTES],
}

impl Frames {
    fn decoded() -> Self {
        Self {
            black: [0; BYTES],
            white: [255; BYTES],
            ramp1: std::array::from_fn(|i| (i * 37 + 11) as u8),
            ramp2: std::array::from_fn(|i| (i * 23 + 73) as u8),
        }
    }
}

fn image(data: &[u8]) -> Image<'_> {
    Image {
        data,
        width: 11,
        height: 11,
    }
}

#[tauri::command]
fn compare_batch(frames: tauri::State<'_, Frames>) -> Result<Vec<f64>, String> {
    let black = image(&frames.black);
    let mut reference = prepare(black).map_err(|e| e.to_string())?;
    let mut values = reference
        .compare_many(&[image(&frames.white), black])
        .map_err(|e| e.to_string())?;
    let ramp = image(&frames.ramp2);
    values.push(ssim(image(&frames.ramp1), ramp).map_err(|e| e.to_string())?);
    values.push(reference.compare(ramp).map_err(|e| e.to_string())?);
    Ok(values)
}

fn configure<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    builder
        .manage(Frames::decoded())
        .invoke_handler(tauri::generate_handler![compare_batch])
}

// Registered only for the explicit desktop smoke test. These are the scores
// returned by the webview after its JavaScript promise resolved.
#[cfg(feature = "desktop")]
#[tauri::command]
fn finish_smoke(app: tauri::AppHandle, values: [f64; 4]) {
    use std::io::Write;
    println!("SSIM-DESKTOP={values:?}");
    std::io::stdout().flush().unwrap();
    app.exit(0);
}

#[cfg(feature = "desktop")]
fn main() {
    let mut builder = configure(tauri::Builder::default());
    let mut context = tauri::generate_context!();
    if std::env::var("SSIM_DESKTOP_SMOKE").as_deref() == Ok("1") {
        context.config_mut().app.windows[0].visible = false;
        builder = builder
            .append_invoke_initialization_script(";window.__SSIM_SMOKE__ = true;")
            .invoke_handler(tauri::generate_handler![compare_batch, finish_smoke]);
    }
    builder.run(context).expect("Tauri application failed");
}

#[cfg(not(feature = "desktop"))]
fn main() {
    use tauri::test::{get_ipc_response, mock_builder, mock_context, noop_assets, INVOKE_KEY};
    let app = configure(mock_builder())
        .build(mock_context(noop_assets()))
        .unwrap();
    let window = tauri::WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .unwrap();
    let request = |name: &str| tauri::webview::InvokeRequest {
        cmd: name.into(),
        callback: tauri::ipc::CallbackFn(0),
        error: tauri::ipc::CallbackFn(1),
        url: "tauri://localhost".parse().unwrap(),
        body: Default::default(),
        headers: Default::default(),
        invoke_key: INVOKE_KEY.into(),
    };
    assert!(get_ipc_response(&window, request("missing_command")).is_err());
    let response = get_ipc_response(&window, request("compare_batch")).expect("command rejected");
    let values = response.deserialize::<Vec<f64>>().unwrap();
    assert_eq!(values.len(), 4);
    assert_eq!(values[1], 1.0);
    println!("{values:?}");
}
