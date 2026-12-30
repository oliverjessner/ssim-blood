use std::{env, fs, path::PathBuf, process::Command};

fn main() {
    let target = env::var("TARGET").unwrap();
    assert_eq!(
        target,
        env::var("HOST").unwrap(),
        "build on the target host"
    );
    let cpu = match target.as_str() {
        "aarch64-apple-darwin" => "apple-m1",
        "x86_64-unknown-linux-gnu" => "x86-64-v3",
        _ => panic!("unsupported target {target}"),
    };
    println!("cargo:rerun-if-env-changed=BLOOD");
    let blood = env::var_os("BLOOD").unwrap_or_else(|| "blood".into());
    let version = Command::new(&blood)
        .env("BLOOD_OFFLINE", "1")
        .arg("--version")
        .output()
        .expect("install Blood 0.0.28 on PATH or set BLOOD to its absolute path");
    assert!(
        version.status.success()
            && String::from_utf8_lossy(&version.stdout)
                .split_whitespace()
                .nth(1)
                == Some("0.0.28"),
        "requires Blood 0.0.28"
    );

    // Blood must never modify the packaged sources, even on a clean build.
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    for package in ["blood", "ffi"] {
        fs::create_dir_all(out.join(package)).unwrap();
    }
    for file in [
        "workspace.blood",
        "blood/package.blood",
        "blood/kernel.blood",
        "blood/api.blood",
        "ffi/package.blood",
        "ffi/adapter.blood",
    ] {
        println!("cargo:rerun-if-changed={file}");
        fs::copy(file, out.join(file)).unwrap();
    }
    let status = Command::new(blood)
        .current_dir(&out)
        .env("BLOOD_OFFLINE", "1")
        .env("BLOOD_CPU", cpu)
        .args(["build", "ssimb", "--offline", "--release", "--opt", "s"])
        .args([
            "--emit",
            "staticlib",
            "--rt-prefix",
            "ssimb",
            "--emit-header",
        ])
        .arg(out.join("ssimb.h"))
        .arg("-o")
        .arg(out.join("libssim_blood.a"))
        .status()
        .expect("run Blood");
    assert!(status.success(), "Blood staticlib build failed");
    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rustc-link-lib=static=ssim_blood");
    if target.ends_with("linux-gnu") {
        for system in ["m", "pthread", "dl"] {
            println!("cargo:rustc-link-lib={system}");
        }
    }
}
