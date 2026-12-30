// Both builds consume the same two opaque inputs and print one f64.
use std::hint::black_box;

fn main() {
    let a = black_box([0_u8; 484]);
    let b = black_box([255_u8; 484]);
    #[cfg(with_ssim)]
    let value = {
        let original = ssim_blood::Image {
            data: &a,
            width: 11,
            height: 11,
        };
        let variant = ssim_blood::Image {
            data: &b,
            ..original
        };
        ssim_blood::prepare(original)
            .unwrap()
            .compare_many(&[variant])
            .unwrap()[0]
    };
    #[cfg(not(with_ssim))]
    let value = f64::from(a[0]) + f64::from(b[0]);
    println!("{value}");
}
