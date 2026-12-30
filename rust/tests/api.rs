use ssim_blood::{prepare, ssim, Error, Image, Workspace};

const N: usize = 11 * 13 * 4;

fn image(data: &[u8]) -> Image<'_> {
    Image {
        data,
        width: 11,
        height: 13,
    }
}

#[test]
fn caches_original_without_a_borrow() {
    let mut source = [0; N + 1];
    let mut reference = prepare(image(&source[1..])).unwrap();
    source.fill(255);
    let white = image(&source[1..]);
    let black = image(&[0; N]);
    let score = ssim(black, white).unwrap();
    let expected = 0.01_f64.powi(2) / (1.0 + 0.01_f64.powi(2));
    assert!((score - expected).abs() <= 1e-10);
    assert_eq!(reference.compare_many(&[]).unwrap(), []);
    assert_eq!(
        reference.compare_many(&[white, black, white]).unwrap(),
        [score, 1., score]
    );
    assert_eq!(reference.compare(black), Ok(1.));
    let memory = reference.into_workspace();
    assert_eq!(memory.bytes(), (11 * 13 + 4) * 64);
    assert_eq!(memory.prepare(white).unwrap().compare(white), Ok(1.));
}

#[test]
fn rejects_bad_inputs_and_preserves_a_valid_cache() {
    let a = image(&[123; N]);
    for (width, height) in [
        (0, 0),
        (11, 10),
        (10, 11),
        (11, 16385),
        (u32::MAX, u32::MAX),
    ] {
        assert_eq!(
            prepare(Image { width, height, ..a }).err(),
            Some(Error::Dimensions)
        );
        assert_eq!(Workspace::new(width, height).err(), Some(Error::Dimensions));
    }
    let short = image(&[1; N - 1]);
    let long = image(&[1; N + 1]);
    assert_eq!(prepare(short).err(), Some(Error::Length));
    assert_eq!(ssim(a, long), Err(Error::Length));
    let mut reference = prepare(a).unwrap();
    let transposed = Image {
        width: 13,
        height: 11,
        ..a
    };
    assert_eq!(reference.compare(transposed), Err(Error::Mismatch));
    assert_eq!(reference.compare_many(&[a, short]), Err(Error::Length));
    assert_eq!(reference.compare(a), Ok(1.));
}

#[test]
fn alpha_is_ignored_even_across_threads() {
    let mut pixels = [0u8; N];
    for (i, p) in pixels.iter_mut().enumerate() {
        *p = i as u8;
    }
    let mut reference = prepare(image(&pixels)).unwrap();
    for a in pixels[3..].iter_mut().step_by(4) {
        *a ^= 255;
    }
    std::thread::spawn(move || {
        assert_eq!(reference.compare(image(&pixels)), Ok(1.));
    })
    .join()
    .unwrap();
}
