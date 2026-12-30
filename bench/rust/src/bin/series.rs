// Private, in-process measurements. The parent supplies a deterministic plan
// and validates every returned score, including warm-ups, against ssim.js.
use ssim_blood::{prepare, ssim, Image, Workspace};
use std::{error::Error, fs, io, time::Instant};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

fn elapsed(start: Instant) -> f64 {
    start.elapsed().as_secs_f64() * 1_000.0
}

fn series(lines: &mut std::str::Lines<'_>, width: u32, height: u32) -> Result<()> {
    let pixels = lines
        .by_ref()
        .take(17)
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
        let (width, height) = header.split_once(' ').ok_or("missing dimensions")?;
        series(&mut lines, width.parse()?, height.parse()?)?;
    }
    Ok(())
}
