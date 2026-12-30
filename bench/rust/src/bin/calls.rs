// Private overhead probe. The public timing path never calls this diagnostic.
use ssim_blood::{prepare, Image};
use std::io::{self, Read};
use std::time::Instant;

unsafe extern "C" {
    fn ssim_run(
        rgba: *const u8,
        len: usize,
        work: *mut f64,
        words: usize,
        w: u32,
        h: u32,
        mode: u32,
    ) -> f64;
    fn ssimb_last_trap_code() -> i32;
}

fn raw(data: &[u8; 484], work: &mut [f64; 1000], mode: u32) -> f64 {
    // SAFETY: disjoint arrays are live throughout, 11x11 RGBA8 and eight
    // padded planes. Check the thread-local trap before using the result.
    unsafe {
        let v = ssim_run(
            data.as_ptr(),
            data.len(),
            work.as_mut_ptr(),
            work.len(),
            11,
            11,
            mode,
        );
        assert_eq!(ssimb_last_trap_code(), 0);
        v
    }
}

fn main() {
    let mut inputs = [0; 968];
    io::stdin().read_exact(&mut inputs).unwrap();
    let (a, b) = inputs.split_at(484);
    let src = Image {
        width: 11,
        height: 11,
        data: a,
    };
    let dst = Image { data: b, ..src };
    let mut reference = prepare(src).unwrap();
    let mut work = [0.0; 1000];
    assert_eq!(raw(a.try_into().unwrap(), &mut work, 1), 0.0);
    let mut scores = vec![0.0; 8192];
    let expected = reference.compare(dst).unwrap();
    for method in io::stdin().bytes() {
        let public = method.unwrap() == b'1';
        let start = Instant::now();
        if public {
            for score in &mut scores {
                *score = reference.compare(dst).unwrap();
            }
        } else {
            for score in &mut scores {
                *score = raw(b.try_into().unwrap(), &mut work, 0);
            }
        }
        let ns = start.elapsed().as_nanos();
        assert!(scores.iter().all(|&s| s == expected));
        println!("[{ns},{expected:?}]");
    }
}
