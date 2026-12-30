fn main() {
    if std::env::var_os("CARGO_FEATURE_BLOOD").is_some() {
        println!("cargo:rerun-if-changed=../../blood");
        let out = std::env::var("OUT_DIR").unwrap();
        let status = std::process::Command::new("blood")
            .current_dir("../../blood")
            .args(["build", "--release", "--emit", "staticlib", "-o"])
            .arg(format!("{out}/libdex.a"))
            .status()
            .expect("install Blood 0.0.27 to build the experimental backend");
        assert!(status.success(), "Blood DEX library build failed");
        println!("cargo:rustc-link-search=native={out}");
        println!("cargo:rustc-link-lib=static=dex");
    }
    println!("cargo:rerun-if-changed=../../runtime/native/macos-font.h");
    println!("cargo:rerun-if-changed=../../runtime/native/macos-text.m");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        cc::Build::new()
            .file("../../runtime/native/macos-text.m")
            .flag("-fobjc-arc")
            .flag("-Wall")
            .flag("-Wextra")
            .compile("droidless_text");
        println!("cargo:rustc-link-lib=framework=AppKit");
    }
}
