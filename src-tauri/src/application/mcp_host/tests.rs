use super::*;

#[test]
fn lists_only_claude_desktop_and_claude_code() {
    let ids: Vec<&str> = get_all_clients().iter().map(|client| client.id).collect();
    assert_eq!(ids, ["claude", "claude_code"]);
}

#[test]
fn builds_claude_code_manual_command() {
    assert_eq!(
        build_manual_command("claude_code", "/Applications/ForgeDB.app/tabularis").as_deref(),
        Some("claude mcp add --scope user forgedb /Applications/ForgeDB.app/tabularis -- --mcp")
    );
}

#[test]
fn detects_claude_code_config() {
    let temp_dir = tempfile::tempdir().unwrap();
    let config_path = temp_dir.path().join(".claude.json");
    fs::write(
        &config_path,
        r#"{"mcpServers":{"forgedb":{"command":"/Applications/ForgeDB.app/tabularis","args":["--mcp"]}}}"#,
    )
    .unwrap();

    assert!(is_command_client_installed(&config_path));
}

#[test]
fn rejects_unknown_host_client_without_writing_configuration() {
    let error = install_config_blocking("unknown-client")
        .expect_err("unknown MCP clients must be rejected");

    assert_eq!(error, "Unknown client: unknown-client");
}

#[test]
fn claude_desktop_config_is_directly_under_the_os_claude_directory() {
    let clients = get_all_clients();
    let claude = clients.iter().find(|client| client.id == "claude").unwrap();
    assert_eq!(
        claude.config_path,
        Some(
            BaseDirs::new()
                .unwrap()
                .config_dir()
                .join("Claude")
                .join("claude_desktop_config.json")
        )
    );
}
