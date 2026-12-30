//! Private, in-house Rust comparator. No Blood calls inside the Rust baseline.
//! Inputs have already been decoded and verified by bench/native.mjs.
use ssim_blood::Image;
use std::{env, error::Error, fs, io, time::Instant};

fn reflect(position: isize, length: usize) -> usize {
    let p = position.rem_euclid(2 * length as isize) as usize;
    p.min(2 * length - 1 - p)
}

fn luma(pixel: &[u8]) -> u32 {
    (1_253_829 * u32::from(pixel[0])
        + 2_462_237 * u32::from(pixel[1])
        + 478_238 * u32::from(pixel[2])
        + (1 << 21))
        >> 22
}

// Sum complete horizontal groups directly from packed input. Only the two
// edge groups can require per-pixel reflection. The row accumulator is reused.
#[inline]
fn downsample(img: Image<'_>, f: usize, sums: &mut [u32], output: &mut [f64]) {
    let (w, h) = (img.width as usize, img.height as usize);
    let pad = (f - 1) / 2;
    let first = usize::from(pad != 0);
    let end = (w + pad) / f;
    let scale = 1.0 / (f * f) as f64;
    for (y, dst) in output.chunks_exact_mut(sums.len()).enumerate() {
        sums.fill(0);
        for dy in 0..f {
            let top = reflect((y * f + dy) as isize - pad as isize, h) * 4 * w;
            let row = &img.data[top..top + 4 * w];
            let interior = &row[4 * (first * f - pad)..4 * (end * f - pad)];
            for (s, pixels) in sums[first..end]
                .iter_mut()
                .zip(interior.chunks_exact(4 * f))
            {
                *s += pixels.chunks_exact(4).map(luma).sum::<u32>();
            }
            for x in (0..first).chain(end..sums.len()) {
                for dx in 0..f {
                    let col = reflect((x * f + dx) as isize - pad as isize, w);
                    sums[x] += luma(&row[col * 4..]);
                }
            }
        }
        for (value, &s) in dst.iter_mut().zip(sums.iter()) {
            *value = f64::from(s) * scale;
        }
    }
}

// A compact valid-width intermediate and one row for squares or products.
// The vertical pass accumulates whole slices to allow auto-vectorization.
struct Gaussian {
    weights: [f64; 11],
    product: Vec<f64>,
    horizontal: Vec<f64>,
}

impl Gaussian {
    fn new(w: usize, h: usize) -> Self {
        let taps: [f64; 11] = std::array::from_fn(|i| {
            let z = (i as f64 - 5.0) / 1.5;
            (-0.5 * z * z).exp() / (1.5 * 2.5066282746310007)
        });
        let sum: f64 = taps.iter().sum();
        Self {
            weights: taps.map(|v| v / sum),
            product: vec![0.0; w],
            horizontal: vec![0.0; (w - 10) * h],
        }
    }

    fn filter(&mut self, a: &[f64], b: Option<&[f64]>, out: &mut [f64]) {
        let w = self.product.len();
        let stride = w - 10;
        let kernel = self.weights;
        for (y, row) in self.horizontal.chunks_exact_mut(stride).enumerate() {
            let indices = y * w..(y + 1) * w;
            let raw = &a[indices.clone()];
            let src = if let Some(other) = b {
                for ((v, x), z) in self.product.iter_mut().zip(raw).zip(&other[indices]) {
                    *v = x * z;
                }
                &self.product[..]
            } else {
                raw
            };
            for (dst, taps) in row.iter_mut().zip(src.windows(11)) {
                let mut sum = kernel[5] * taps[5];
                for i in 0..5 {
                    sum += kernel[i] * (taps[i] + taps[10 - i]);
                }
                *dst = sum;
            }
        }
        let rows = &self.horizontal;
        for (y, row) in out.chunks_exact_mut(stride).enumerate() {
            let tap = |k: usize| &rows[(y + k) * stride..(y + k + 1) * stride];
            for (v, center) in row.iter_mut().zip(tap(5)) {
                *v = kernel[5] * center;
            }
            for (i, weight) in kernel[..5].iter().enumerate() {
                for ((v, left), right) in row.iter_mut().zip(tap(i)).zip(tap(10 - i)) {
                    *v += weight * (left + right);
                }
            }
        }
    }
}

fn native<'a>(original: Image<'a>, variants: &[Image<'a>]) -> Vec<f64> {
    let (width, height) = (original.width as usize, original.height as usize);
    let f = ((width.min(height) + 128) / 256).max(1);
    let (w, h) = (width.div_ceil(f), height.div_ceil(f));
    let n = (w - 10) * (h - 10);
    let mut gaussian = Gaussian::new(w, h);
    let mut sums = vec![0; w];
    let [mut x, mut y]: [_; 2] = std::array::from_fn(|_| vec![0.0; w * h]);
    let [mut mx, mut my, mut xx, mut yy, mut xy]: [_; 5] = std::array::from_fn(|_| vec![0.0; n]);
    let mut sample = |img: Image<'a>, out: &mut [f64]| match f {
        2 => downsample(img, 2, &mut sums, out),
        4 => downsample(img, 4, &mut sums, out),
        _ => downsample(img, f, &mut sums, out),
    };
    sample(original, &mut x);
    gaussian.filter(&x, None, &mut mx);
    gaussian.filter(&x, Some(&x), &mut xx);
    let c1 = (0.01 * 255.0_f64).powi(2);
    let c2 = (0.03 * 255.0_f64).powi(2);
    let mut scores = Vec::with_capacity(variants.len());
    for &variant in variants {
        sample(variant, &mut y);
        gaussian.filter(&y, None, &mut my);
        gaussian.filter(&y, Some(&y), &mut yy);
        gaussian.filter(&x, Some(&y), &mut xy);
        let mut sum = 0.0;
        for i in 0..n {
            let (a, b) = (mx[i], my[i]);
            let luminance = 2.0 * (a * b) + c1;
            let contrast = 2.0 * (xy[i] - a * b) + c2;
            let variance = (xx[i] - a * a) + (yy[i] - b * b);
            sum += luminance * contrast / ((a * a + b * b + c1) * (variance + c2));
        }
        scores.push(sum / n as f64);
    }
    scores
}

fn main() -> Result<(), Box<dyn Error>> {
    let mut args = env::args().skip(1);
    let width: u32 = args.next().ok_or("missing width")?.parse()?;
    let height: u32 = args.next().ok_or("missing height")?.parse()?;
    assert!(width.min(height) >= 11 && width.max(height) <= 16384);
    let buffers = args.map(fs::read).collect::<io::Result<Vec<_>>>()?;
    let images: Vec<_> = buffers
        .iter()
        .map(|data| {
            assert_eq!(data.len(), (width * height * 4) as usize);
            Image {
                width,
                height,
                data,
            }
        })
        .collect();
    let (&original, variants) = images.split_first().ok_or("missing original")?;
    for line in io::read_to_string(io::stdin())?.lines() {
        let mut fields = line.split_whitespace();
        let method = fields.next().ok_or("missing method")?;
        let batch: Vec<_> = fields
            .map(|i| variants[i.parse::<usize>().unwrap()])
            .collect();
        let start = Instant::now();
        let scores = match method {
            "rust" => native(original, &batch),
            "blood" if batch.len() == 1 => vec![ssim_blood::ssim(original, batch[0])?],
            "blood" => ssim_blood::prepare(original)?.compare_many(&batch)?,
            _ => return Err("unknown method".into()),
        };
        let ms = start.elapsed().as_secs_f64() * 1_000.0;
        println!("[{ms},{scores:?}]");
    }
    Ok(())
}
