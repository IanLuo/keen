fn main() {
    // Ship the git pack inside the app bundle. Dev reads the repo file directly.
    let dest_dir = std::path::Path::new("packs");
    std::fs::create_dir_all(dest_dir).expect("create src-tauri/packs");
    std::fs::copy("../packs/sample.json", dest_dir.join("sample.json")).expect("copy sample pack");
    println!("cargo:rerun-if-changed=../packs/sample.json");
    tauri_build::build()
}
