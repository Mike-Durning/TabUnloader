mod release;
use oxc::{
    allocator::Allocator,
    codegen::Codegen,
    parser::Parser,
    semantic::SemanticBuilder,
    span::SourceType,
    transformer::{TransformOptions, Transformer},
};
use std::{
    env, fs,
    io::{Read, Write},
    path::Path,
    process::Command,
};
use zip::{write::SimpleFileOptions, CompressionMethod, ZipArchive, ZipWriter};
const FILES: [&str; 20] = [
    "scheduler.js",
    "monitor.js",
    "media.js",
    "moon.svg",
    "paused.svg",
    "timestamp.js",
    "rules.js",
    "menus.js",
    "recovery.js",
    "dashboard.js",
    "updates.js",
    "dashboard.html",
    "style.css",
    "settings.js",
    "manifest.json",
    "tab_policy.wasm",
    "background.js",
    "activity.js",
    "popup.html",
    "popup.js",
];
fn compile(name: &str, smoke: bool, dir: &str) {
    let input = format!("extension/{name}.ts");
    let path = Path::new(&input);
    let mut src = fs::read_to_string(path).unwrap();
    if smoke && name == "dashboard" {
        src.push_str(&fs::read_to_string("tests/dashboard.ts").unwrap());
    }
    if smoke && name == "menus" {
        src.push_str(&fs::read_to_string("tests/nightly.ts").unwrap());
    }
    let alloc = Allocator::default();
    let parse = Parser::new(&alloc, &src, SourceType::from_path(path).unwrap()).parse();
    assert!(parse.errors.is_empty(), "{:?}", parse.errors);
    let mut ast = parse.program;
    let semantic = SemanticBuilder::new()
        .with_check_syntax_error(true)
        .build(&ast);
    assert!(semantic.errors.is_empty(), "{:?}", semantic.errors);
    let output = Transformer::new(&alloc, path, &TransformOptions::default())
        .build_with_scoping(semantic.semantic.into_scoping(), &mut ast);
    assert!(output.errors.is_empty(), "{:?}", output.errors);
    let code = Codegen::new().build(&ast).code;
    assert!(
        !code.contains("import ") && !code.contains("export "),
        "expected plain script"
    );
    fs::write(format!("{dir}/{name}.js"), code).unwrap();
}
fn main() -> std::io::Result<()> {
    env::set_current_dir(Path::new(env!("CARGO_MANIFEST_DIR")).join("../.."))?;
    let task = env::args().nth(1).unwrap_or("build".into());
    assert!(matches!(
        task.as_str(),
        "build" | "package" | "verify" | "smoke" | "publish"
    ));
    let dir = if task == "smoke" {
        ".local/smoke"
    } else {
        "dist/unpacked"
    };
    let version = release::version()?;
    let package = format!("dist/TabUnloader-{version}.xpi");
    let xpi = if task == "smoke" {
        ".local/test-only.xpi"
    } else {
        &package
    };
    if task != "verify" {
        assert!(Command::new(env!("CARGO"))
            .args([
                "build",
                "--locked",
                "--release",
                "-p",
                "tab-policy",
                "--target",
                "wasm32-unknown-unknown"
            ])
            .status()?
            .success());
        fs::create_dir_all(dir)?;
        fs::copy(
            "target/wasm32-unknown-unknown/release/tab_policy.wasm",
            format!("{dir}/tab_policy.wasm"),
        )?;
        for name in [
            "manifest.json",
            "popup.html",
            "style.css",
            "dashboard.html",
            "moon.svg",
            "paused.svg",
        ] {
            fs::copy(format!("extension/{name}"), format!("{dir}/{name}"))?;
        }
        for name in [
            "timestamp",
            "background",
            "scheduler",
            "monitor",
            "media",
            "activity",
            "popup",
            "rules",
            "recovery",
            "menus",
            "dashboard",
            "updates",
            "settings",
        ] {
            compile(name, task == "smoke", dir);
        }
        if task == "build" {
            return Ok(());
        }
        let mut zip = ZipWriter::new(fs::File::create(xpi)?);
        for file in FILES {
            zip.start_file(
                file,
                SimpleFileOptions::default().compression_method(CompressionMethod::Stored),
            )?;
            zip.write_all(&fs::read(format!("{dir}/{file}"))?)?;
        }
        zip.finish()?;
    }
    let mut zip = ZipArchive::new(fs::File::open(xpi)?)?;
    assert_eq!(zip.len(), FILES.len());
    for file in FILES {
        let mut buf = vec![];
        zip.by_name(file)?.read_to_end(&mut buf)?;
        assert_eq!(buf, fs::read(format!("{dir}/{file}"))?);
    }
    if task != "smoke" {
        release::feed(&version, xpi, task == "verify")?;
        if task == "publish" {
            release::publish(&version, xpi)?;
        }
    }
    println!("Verified {} bytes", fs::metadata(xpi)?.len());
    Ok(())
}
