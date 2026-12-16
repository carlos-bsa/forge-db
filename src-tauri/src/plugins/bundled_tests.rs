use super::bundled::*;
use std::fs;

#[test]
fn installs_when_never_offered_and_missing() {
    assert_eq!(decide("1.0.3", None, None), Action::Install);
}

#[test]
fn installs_over_an_older_copy() {
    assert_eq!(decide("1.0.3", None, Some("1.0.1")), Action::Install);
    assert_eq!(
        decide("1.0.3", Some("1.0.1"), Some("1.0.1")),
        Action::Install
    );
}

#[test]
fn records_a_copy_that_is_already_current() {
    assert_eq!(decide("1.0.3", None, Some("1.0.3")), Action::Record);
    assert_eq!(decide("1.0.3", None, Some("1.1.0")), Action::Record);
}

#[test]
fn leaves_an_uninstalled_plugin_alone_until_a_newer_bundle() {
    assert_eq!(decide("1.0.3", Some("1.0.3"), None), Action::Skip);
    assert_eq!(decide("1.0.4", Some("1.0.3"), None), Action::Install);
}

#[test]
fn compares_prerelease_versions() {
    assert!(at_least("1.0.0-rc.17", "1.0.0-rc.16"));
    assert!(!at_least("1.0.0-rc.16", "1.0.0-rc.17"));
    assert!(at_least("1.0.0", "1.0.0-rc.17"));
}

#[test]
fn compares_odd_versions_for_equality_only() {
    assert!(at_least("weird", "weird"));
    assert!(!at_least("weird", "1.0.0"));
}

fn write_bundle(dir: &std::path::Path) {
    let bundle = dir.join(BUNDLED_DIR);
    fs::create_dir_all(&bundle).unwrap();
    fs::write(bundle.join("csv.zip"), b"zip").unwrap();
    fs::write(bundle.join("pg-win.zip"), b"zip").unwrap();
    fs::write(
        bundle.join(INDEX_FILE),
        r#"{"plugins":[
            {"id":"csv","version":"1.0.5","platform":"any","file":"csv.zip","sha256":"x"},
            {"id":"postgresql","version":"1.0.0-rc.17","platform":"win-x64","file":"pg-win.zip","sha256":"x"},
            {"id":"sqlserver","version":"1.0.3","platform":"win-x64","file":"missing.zip","sha256":"x"},
            {"id":"evil","version":"1","platform":"any","file":"../csv.zip","sha256":"x"}
        ]}"#,
    )
    .unwrap();
}

#[test]
fn index_keeps_this_platform_and_present_archives() {
    let dir = tempfile::tempdir().unwrap();
    write_bundle(dir.path());

    let ids = |platform| {
        read_index(dir.path(), platform)
            .into_iter()
            .map(|(plugin, _)| plugin.id)
            .collect::<Vec<_>>()
    };
    assert_eq!(ids("win-x64"), ["csv", "postgresql"]);
    assert_eq!(ids("linux-x64"), ["csv"]);
}

#[test]
fn no_index_means_nothing_bundled() {
    let dir = tempfile::tempdir().unwrap();
    assert!(read_index(dir.path(), "win-x64").is_empty());
}

#[test]
fn refuses_an_archive_with_the_wrong_hash() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("a.zip");
    fs::write(&path, b"abc").unwrap();
    let abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    assert_eq!(read_verified(&path, abc).unwrap(), b"abc");
    assert!(read_verified(&path, &"0".repeat(64))
        .unwrap_err()
        .contains("SHA-256 mismatch"));
}

#[test]
fn state_defaults_to_empty() {
    let dir = tempfile::tempdir().unwrap();
    assert!(read_state(dir.path()).installed.is_empty());
}

fn plugin_zip(manifest: &str) -> Vec<u8> {
    use std::io::Write;
    let mut buffer = std::io::Cursor::new(Vec::new());
    {
        let mut zip = zip::ZipWriter::new(&mut buffer);
        let options = zip::write::SimpleFileOptions::default();
        zip.start_file(".tabularium", options).unwrap();
        zip.write_all(manifest.as_bytes()).unwrap();
        zip.start_file("plugin.py", options).unwrap();
        zip.write_all(b"print('hi')").unwrap();
        zip.finish().unwrap();
    }
    buffer.into_inner()
}

const CSV_MANIFEST: &str = r#"{"id":"csv","name":"CSV","version":"1.0.5","description":"CSV folder","executable":"plugin.py","kind":"driver","capabilities":{}}"#;

#[tokio::test]
async fn installs_an_archive_from_memory() {
    let dir = tempfile::tempdir().unwrap();
    let cancellation = crate::plugins::install_cancellation::begin("csv").unwrap();
    crate::plugins::installer::install_archive_into(
        dir.path(),
        "csv",
        &plugin_zip(CSV_MANIFEST),
        Some("1.0.5"),
        cancellation.cancellation(),
        "test",
    )
    .await
    .unwrap();

    let installed = crate::plugins::installer::list_installed_from(dir.path());
    assert_eq!(installed.len(), 1);
    assert_eq!(
        (installed[0].id.as_str(), installed[0].version.as_str()),
        ("csv", "1.0.5")
    );
}

#[tokio::test]
async fn refuses_an_archive_whose_version_differs_from_the_index() {
    let dir = tempfile::tempdir().unwrap();
    let cancellation = crate::plugins::install_cancellation::begin("csv-version").unwrap();
    let error = crate::plugins::installer::install_archive_into(
        dir.path(),
        "csv",
        &plugin_zip(CSV_MANIFEST),
        Some("2.0.0"),
        cancellation.cancellation(),
        "test",
    )
    .await
    .unwrap_err();
    assert!(error.contains("version mismatch"), "{error}");
    assert!(crate::plugins::installer::list_installed_from(dir.path()).is_empty());
}
