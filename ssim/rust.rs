// rustc --edition=2021 -O rust.rs -L native=. -o check-rust
// ./check-rust WIDTH HEIGHT ORIGINAL.rgba VARIANT.rgba [VARIANT.rgba ...]
use std::{env, error::Error, fs};

#[link(name = "ssim", kind = "static")]
unsafe extern "C" {
    fn ssim_run(rgba: *const u8, len: usize, work: *mut f64, worklen: usize,
                w: u32, h: u32, prepare: u32) -> f64;
    fn blood_last_trap_code() -> i32;
}

fn main() -> Result<(), Box<dyn Error>> {
    let mut args = env::args().skip(1);
    let w: u32 = args.next().ok_or("missing width")?.parse()?;
    let h: u32 = args.next().ok_or("missing height")?.parse()?;
    if w.min(h) < 11 || args.len() < 2 {
        return Err("expected dimensions >= 11, an original and at least one variant".into());
    }
    let pixels = u64::from(w) * u64::from(h);
    let bytes = usize::try_from(pixels.checked_mul(4).ok_or("image too large")?)?;
    let f = ((u64::from(w.min(h)) + 128) / 256).max(1);
    let n = u64::from(w).div_ceil(f) * u64::from(h).div_ceil(f);
    let len = usize::try_from(n.checked_mul(8).and_then(|v| v.checked_add(32))
        .ok_or("workspace too large")?)?;
    let mut work = Vec::<f64>::new();
    let mut scores = Vec::new();
    for (i, path) in args.enumerate() {
        let rgba = fs::read(&path)?;
        if rgba.len() != bytes {
            return Err(format!("{path}: expected {bytes} RGBA bytes").into());
        }
        if i == 0 {
            work.try_reserve_exact(len)?;
            work.resize(len, 0.0);
        }
        // SAFETY: disjoint, initialized slices stay alive across this synchronous
        // call. The same exclusively owned scratch buffer holds the reference.
        let (score, trap) = unsafe {
            let v = ssim_run(rgba.as_ptr(), rgba.len(), work.as_mut_ptr(), work.len(),
                             w, h, u32::from(i == 0));
            (v, blood_last_trap_code())
        };
        if trap != 0 || !score.is_finite() || score == -10.0 || (i == 0 && score != 0.0) {
            return Err(format!("{path}: Blood trap={trap}, result={score}").into());
        }
        if i != 0 {
            scores.push(score);
        }
    }
    println!("{scores:?}");
    Ok(())
}
