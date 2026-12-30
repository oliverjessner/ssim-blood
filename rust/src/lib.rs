#![doc = include_str!("../README.md")]

use std::fmt;

unsafe extern "C" {
    fn ssim_run(
        rgba: *const u8,
        bytes: usize,
        work: *mut f64,
        words: usize,
        width: u32,
        height: u32,
        prepare: u32,
    ) -> f64;
    fn ssimb_last_trap_code() -> i32;
}

/// A borrowed, tightly packed RGBA8 image. Alpha is ignored.
#[derive(Clone, Copy, Debug)]
pub struct Image<'a> {
    pub data: &'a [u8],
    pub width: u32,
    pub height: u32,
}

/// Invalid images, unavailable resources and kernel failures never return a score.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[non_exhaustive]
pub enum Error {
    UnsupportedCpu,
    Dimensions,
    Length,
    Mismatch,
    Allocation,
    Trap(i32),
    InvalidResult,
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::UnsupportedCpu => f.write_str("CPU lacks x86-64-v3 features"),
            Self::Dimensions => f.write_str("each dimension must be in 11..=16384"),
            Self::Length => f.write_str("expected width * height * 4 bytes"),
            Self::Mismatch => f.write_str("image dimensions differ"),
            Self::Allocation => f.write_str("could not allocate SSIM storage"),
            Self::Trap(code) => write!(f, "Blood trap {code}"),
            Self::InvalidResult => f.write_str("invalid Blood result"),
        }
    }
}
impl std::error::Error for Error {}

#[cfg(target_arch = "x86_64")]
fn supports_v3() -> bool {
    use std::{arch::x86_64::__cpuid, sync::OnceLock};
    static SUPPORTED: OnceLock<bool> = OnceLock::new();
    *SUPPORTED.get_or_init(|| {
        // The AVX checks include OS support for saving the YMM registers.
        // SAFETY: CPUID is available on x86-64. Extended leaf 1 reports LAHF/SAHF.
        let lahf = unsafe { __cpuid(0x8000_0001).ecx & 1 != 0 };
        lahf && is_x86_feature_detected!("cmpxchg16b")
            && is_x86_feature_detected!("popcnt")
            && is_x86_feature_detected!("sse3")
            && is_x86_feature_detected!("ssse3")
            && is_x86_feature_detected!("sse4.1")
            && is_x86_feature_detected!("sse4.2")
            && is_x86_feature_detected!("avx")
            && is_x86_feature_detected!("avx2")
            && is_x86_feature_detected!("bmi1")
            && is_x86_feature_detected!("bmi2")
            && is_x86_feature_detected!("f16c")
            && is_x86_feature_detected!("fma")
            && is_x86_feature_detected!("lzcnt")
            && is_x86_feature_detected!("movbe")
    })
}

/// Reusable allocation for images of one size. Contains no borrowed data.
pub struct Workspace {
    width: u32,
    height: u32,
    planes: Vec<f64>,
}

fn validate_dimensions(width: u32, height: u32) -> Result<(), Error> {
    if width.min(height) < 11 || width.max(height) > 16_384 {
        return Err(Error::Dimensions);
    }
    Ok(())
}

fn check(image: Image<'_>, width: u32, height: u32) -> Result<(), Error> {
    if (image.width, image.height) != (width, height) {
        return Err(Error::Mismatch);
    }
    // Already bounded by validate_dimensions. At most 2^30 bytes.
    if image.data.len() != 4 * width as usize * height as usize {
        return Err(Error::Length);
    }
    Ok(())
}

impl Workspace {
    /// Reserve both the cache and all temporary storage up front.
    pub fn new(width: u32, height: u32) -> Result<Self, Error> {
        validate_dimensions(width, height)?;
        Self::allocate(width, height)
    }

    fn allocate(width: u32, height: u32) -> Result<Self, Error> {
        #[cfg(target_arch = "x86_64")]
        if !supports_v3() {
            return Err(Error::UnsupportedCpu);
        }
        let factor = ((width.min(height) + 128) / 256).max(1);
        let n = width.div_ceil(factor) as usize * height.div_ceil(factor) as usize;
        // Each SIMD pass may access up to three elements past the logical end.
        let words = (n + 4) * 8;
        let mut planes = Vec::new();
        planes
            .try_reserve_exact(words)
            .map_err(|_| Error::Allocation)?;
        planes.resize(words, 0.0);
        Ok(Self {
            width,
            height,
            planes,
        })
    }

    /// Number of bytes used by the kernel, excluding inputs and outputs.
    pub fn bytes(&self) -> usize {
        self.planes.len() * size_of::<f64>()
    }

    /// Populate the reference cache in this allocation.
    pub fn prepare(self, original: Image<'_>) -> Result<Prepared, Error> {
        check(original, self.width, self.height)?;
        self.populate(original)
    }

    fn populate(mut self, original: Image<'_>) -> Result<Prepared, Error> {
        self.run(original.data, true)?;
        Ok(Prepared(self))
    }

    fn run(&mut self, data: &[u8], preparing: bool) -> Result<f64, Error> {
        // SAFETY: validated slices stay live for the entire synchronous call.
        // The private Vec is exclusively borrowed and disjoint from the input.
        // The trap record belongs to this thread and must be read immediately.
        let (score, trap) = unsafe {
            let value = ssim_run(
                data.as_ptr(),
                data.len(),
                self.planes.as_mut_ptr(),
                self.planes.len(),
                self.width,
                self.height,
                u32::from(preparing),
            );
            (value, ssimb_last_trap_code())
        };
        if trap != 0 {
            Err(Error::Trap(trap))
        } else if !(-2.0..=2.0).contains(&score) || (preparing && score != 0.0) {
            Err(Error::InvalidResult)
        } else {
            Ok(score)
        }
    }
}

/// Cached luminance and reference moments. Dropping this frees the workspace.
pub struct Prepared(Workspace);

impl Prepared {
    /// Score one image using the same scratch planes on every call.
    pub fn compare(&mut self, variant: Image<'_>) -> Result<f64, Error> {
        check(variant, self.0.width, self.0.height)?;
        self.0.run(variant.data, false)
    }

    /// Return scores in input order. On any failure no partial list is returned.
    pub fn compare_many(&mut self, variants: &[Image<'_>]) -> Result<Vec<f64>, Error> {
        let mut scores = Vec::new();
        scores
            .try_reserve_exact(variants.len())
            .map_err(|_| Error::Allocation)?;
        for &variant in variants {
            scores.push(self.compare(variant)?);
        }
        Ok(scores)
    }

    /// Consume the reference, retaining its allocation for another original.
    pub fn into_workspace(self) -> Workspace {
        self.0
    }
}

/// Cache one original without retaining its bytes.
pub fn prepare(original: Image<'_>) -> Result<Prepared, Error> {
    let Image { width, height, .. } = original;
    validate_dimensions(width, height)?;
    check(original, width, height)?;
    Workspace::allocate(width, height)?.populate(original)
}

/// Mean Gaussian SSIM for one pair, using the Wang downsampling factor.
pub fn ssim(original: Image<'_>, variant: Image<'_>) -> Result<f64, Error> {
    prepare(original)?.compare(variant)
}
