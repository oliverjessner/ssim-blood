// Private validation host. Never packaged with the Rust library.
use ssim_blood::{prepare, ssim, Image};
use std::{env, error::Error, fs};

fn main() -> Result<(), Box<dyn Error>> {
    let mut args = env::args().skip(1);
    let width: u32 = args.next().ok_or("missing width")?.parse()?;
    let height: u32 = args.next().ok_or("missing height")?.parse()?;
    let pixels = args.map(fs::read).collect::<Result<Vec<_>, _>>()?;
    let images: Vec<_> = pixels
        .iter()
        .map(|data| Image {
            width,
            height,
            data,
        })
        .collect();
    let (&original, variants) = images.split_first().ok_or("missing original")?;
    let mut reference = prepare(original)?;
    let scores = reference.compare_many(variants)?;
    for (&variant, &score) in variants.iter().zip(&scores) {
        assert_eq!(ssim(original, variant)?, score);
        assert_eq!(reference.compare(variant)?, score);
    }
    println!("{scores:?}");
    Ok(())
}
