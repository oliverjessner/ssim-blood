use ssim_blood::{prepare, ssim, Error, Image};

const N: usize = 11 * 11 * 4;

fn image(data: &[u8]) -> Image<'_> {
    Image {
        data,
        width: 11,
        height: 11,
    }
}

fn main() -> Result<(), Error> {
    let black = image(&[0; N]);
    let white = image(&[255; N]);
    let ramp1: [u8; N] = std::array::from_fn(|i| (i * 37 + 11) as u8);
    let ramp2: [u8; N] = std::array::from_fn(|i| (i * 23 + 73) as u8);
    let mut reference = prepare(black)?;
    let mut scores = reference.compare_many(&[white, black])?;
    assert_eq!(scores[0], ssim(black, white)?);
    assert_eq!(scores[1], 1.0);

    // Invalid input leaves the prepared original usable.
    assert_eq!(reference.compare(image(&[])), Err(Error::Length));
    scores.push(ssim(image(&ramp1), image(&ramp2))?);
    scores.push(reference.compare(image(&ramp2))?);
    drop(reference);
    println!("{scores:?}");
    Ok(())
}
