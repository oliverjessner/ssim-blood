// Private, in-process measurements. The parent supplies a deterministic plan
// and validates every returned score, including warm-ups, against ssim.js.
use ssim_blood::{prepare, ssim, Image, Workspace};
use std::{error::Error, fs, io, time::Instant};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn elapsed(start: Instant) -> f64 {
    start.elapsed().as_secs_f64() * 1_000.0
}

fn series(lines: &mut std::str::Lines<'_>, width: u32, height: u32, count: usize) -> Result<()> {
    let pixels = lines
        .by_ref()
        .take(count)
        .map(fs::read)
        .collect::<io::Result<Vec<_>>>()?;
    let images: Vec<_> = pixels
        .iter()
        .map(|data| Image {
            width,
            height,
            data,
        })
        .collect();
    let (&original, variants) = images.split_first().ok_or("missing original")?;
    let start = Instant::now();
    let workspace = Workspace::new(width, height)?;
    let reserve_ms = elapsed(start);
    let bytes = workspace.bytes();
    drop(workspace);

    let start = Instant::now();
    let mut reference = prepare(original)?;
    let prepare_ms = elapsed(start);
    let start = Instant::now();
    let first = reference.compare(variants[1])?;
    let compare_ms = elapsed(start);
    let mut scores = reference.compare_many(variants)?;
    scores.push(reference.compare(original)?);
    drop(reference);
    println!("[{bytes},{reserve_ms},{prepare_ms},{compare_ms},{first:?},{scores:?}]");

    let mut hot = None;
    for line in lines {
        let mut fields = line.split_whitespace();
        let method = fields.next().ok_or("missing measurement method")?;
        let selected = fields
            .map(|i| variants[i.parse::<usize>().unwrap()])
            .collect::<Vec<_>>();
        let start = Instant::now();
        let scores = match method {
            "prepared" => prepare(original)?.compare_many(&selected)?,
            "pairwise" => {
                let mut out = Vec::with_capacity(selected.len());
                for variant in selected {
                    out.push(ssim(original, variant)?);
                }
                out
            }
            "begin-hot" => {
                hot = Some(prepare(original)?);
                continue;
            }
            "hot" => hot
                .as_mut()
                .ok_or("missing prepared reference")?
                .compare_many(&selected)?,
            "end-hot" => {
                hot = None;
                continue;
            }
            "prepare" => {
                let mut reference = prepare(original)?;
                let ms = elapsed(start);
                let score = reference.compare(variants[1])?;
                println!("[{ms},{score:?}]");
                continue;
            }
            "end" => return Ok(()),
            _ => return Err("invalid measurement method".into()),
        };
        let ms = elapsed(start);
        println!("[{ms},{scores:?}]");
    }
    Err("incomplete plan".into())
}

fn main() -> Result<()> {
    let plan = io::read_to_string(io::stdin())?;
    let mut lines = plan.lines();
    while let Some(header) = lines.next() {
        let mut fields = header.split_whitespace();
        let width = fields.next().ok_or("missing width")?.parse()?;
        let height = fields.next().ok_or("missing height")?.parse()?;
        let count = fields.next().ok_or("missing input count")?.parse()?;
        series(&mut lines, width, height, count)?;
    }
    Ok(())
}

// Only the separate storage probe builds this module. The timing executable
// keeps its regular allocator. Count Rust allocation requests on this thread,
// including zeroed allocations and reallocations, excluding foreign runtimes.
#[cfg(test)]
mod storage {
    use super::*;
    use std::alloc::{GlobalAlloc, Layout, System};
    use std::cell::Cell;

    struct Probe;
    #[global_allocator]
    static ALLOCATOR: Probe = Probe;
    thread_local! {
        static COUNTS: Cell<Option<(usize, usize)>> = const { Cell::new(None) };
    }

    fn record(size: usize) {
        let _ = COUNTS.try_with(|cell| {
            if let Some((count, bytes)) = cell.get() {
                cell.set(Some((count + 1, bytes + size)));
            }
        });
    }

    // SAFETY: all requests are forwarded to System with the original layout
    // and pointer. The counters use constant-initialized, non-allocating TLS.
    unsafe impl GlobalAlloc for Probe {
        unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
            record(layout.size());
            unsafe { System.alloc(layout) }
        }
        unsafe fn alloc_zeroed(&self, layout: Layout) -> *mut u8 {
            record(layout.size());
            unsafe { System.alloc_zeroed(layout) }
        }
        unsafe fn realloc(&self, ptr: *mut u8, layout: Layout, size: usize) -> *mut u8 {
            record(size);
            unsafe { System.realloc(ptr, layout, size) }
        }
        unsafe fn dealloc(&self, ptr: *mut u8, layout: Layout) {
            unsafe { System.dealloc(ptr, layout) }
        }
    }

    fn measure<T>(operation: impl FnOnce() -> T) -> (T, [usize; 2]) {
        COUNTS.set(Some((0, 0)));
        let value = operation();
        let (calls, bytes) = COUNTS.take().unwrap();
        (value, [calls, bytes])
    }

    #[test]
    fn storage() -> Result<()> {
        let Ok(plan) = std::env::var("SSIM_STORAGE_CASES") else {
            return Ok(());
        };
        for line in plan.lines() {
            let fields: Vec<_> = line.split('\t').collect();
            let width = fields[0].parse()?;
            let height = fields[1].parse()?;
            let expected: f64 = fields[2].parse()?;
            let a = fs::read(fields[3])?;
            let b = fs::read(fields[4])?;
            let original = Image {
                width,
                height,
                data: &a,
            };
            let candidate = Image {
                width,
                height,
                data: &b,
            };
            for count in [1, 2, 4, 8, 16, 32] {
                let inputs = vec![candidate; count];
                let (reference, prep) = measure(|| prepare(original));
                let mut reference = reference?;
                let (value, single) = measure(|| reference.compare(candidate));
                assert!((value? - expected).abs() <= 1e-10);
                let (values, many) = measure(|| reference.compare_many(&inputs));
                let scores = values?;
                assert_eq!(scores.len(), count);
                assert!(scores.iter().all(|n| (n - expected).abs() <= 1e-10));
                println!("SSIM_ALLOC=[{count},{prep:?},{single:?},{many:?}]");
            }
        }
        Ok(())
    }
}
