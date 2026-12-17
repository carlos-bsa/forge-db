use directories::BaseDirs;
use serde::Serialize;
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

#[cfg(test)]
mod tests;

/// Host-side MCP client configuration operations shared by desktop and Web UI transports.
#[derive(Clone, Debug)]
pub enum McpHostCommand {
    GetStatus,
    InstallConfig { client_id: String },
}

/// "file" means a standard mcpServers JSON file; "command" uses a client CLI.
#[derive(Clone, Debug, Serialize)]
pub struct McpClientStatus {
    pub client_id: String,
    pub client_name: String,
    pub installed: bool,
    pub config_path: Option<String>,
    pub executable_path: String,
    pub client_type: String,
    pub manual_command: Option<String>,
}

struct McpClient {
    id: &'static str,
    name: &'static str,
    config_path: Option<PathBuf>,
    client_type: &'static str,
}

pub async fn execute(command: McpHostCommand) -> Result<Value, String> {
    match command {
        McpHostCommand::GetStatus => serde_json::to_value(get_status().await?)
            .map_err(|error| format!("Failed to serialize MCP status: {error}")),
        McpHostCommand::InstallConfig { client_id } => {
            serde_json::to_value(install_config(client_id).await?)
                .map_err(|error| format!("Failed to serialize MCP install result: {error}"))
        }
    }
}

pub async fn get_status() -> Result<Vec<McpClientStatus>, String> {
    tokio::task::spawn_blocking(get_status_blocking)
        .await
        .map_err(|error| format!("Failed to inspect MCP host configuration: {error}"))?
}

pub async fn install_config(client_id: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || install_config_blocking(&client_id))
        .await
        .map_err(|error| format!("Failed to update MCP host configuration: {error}"))?
}

fn get_status_blocking() -> Result<Vec<McpClientStatus>, String> {
    let executable_path = std::env::current_exe()
        .map_err(|error| format!("Failed to get executable path: {error}"))?
        .to_string_lossy()
        .to_string();

    Ok(get_all_clients()
        .into_iter()
        .map(|client| {
            let installed = match client.client_type {
                "command" if cfg!(windows) => is_installed_in_wsl(),
                "command" => client
                    .config_path
                    .as_ref()
                    .is_some_and(is_command_client_installed),
                _ => client
                    .config_path
                    .as_ref()
                    .is_some_and(is_tabularis_in_mcp_servers),
            };
            McpClientStatus {
                client_id: client.id.to_string(),
                client_name: client.name.to_string(),
                installed,
                config_path: if client.client_type == "command" && cfg!(windows) {
                    Some("~/.claude.json (WSL)".to_string())
                } else {
                    client
                        .config_path
                        .map(|path| path.to_string_lossy().to_string())
                },
                executable_path: executable_path.clone(),
                client_type: client.client_type.to_string(),
                manual_command: build_manual_command(client.id, &executable_path),
            }
        })
        .collect())
}

fn install_config_blocking(client_id: &str) -> Result<String, String> {
    let executable_path = std::env::current_exe()
        .map_err(|error| format!("Failed to get executable path: {error}"))?;
    let executable = executable_path.to_string_lossy().to_string();
    let clients = get_all_clients();
    let client = clients
        .iter()
        .find(|client| client.id == client_id)
        .ok_or_else(|| format!("Unknown client: {client_id}"))?;

    if client.client_type == "command" {
        let (program, args) = build_command_client_invocation(client.id, &executable)
            .ok_or_else(|| format!("Unsupported command client: {}", client.id))?;
        let manual_command = build_manual_command(client.id, &executable)
            .unwrap_or_else(|| format!("{} {}", program, args.join(" ")));
        let output = hidden_command(&program).args(&args).output().map_err(|error| {
            if cfg!(windows) {
                format!(
                    "WSL isn't available, and Claude Code runs there. Install WSL, then Claude Code in it, then run this in WSL:\n{manual_command}\n(Error: {error})"
                )
            } else {
                format!(
                    "{} isn't installed. Install it, or run this in a terminal:\n{manual_command}\n(Error: {error})",
                    client.name
                )
            }
        })?;

        if !output.status.success() {
            // 127: the shell didn't find `claude`.
            if output.status.code() == Some(127) {
                return Err(format!(
                    "{} isn't installed{}. Install it, then try again or run:\n{manual_command}",
                    client.name,
                    if cfg!(windows) { " in WSL" } else { "" }
                ));
            }
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(format!("claude mcp add failed: {}", stderr.trim()));
        }

        return Ok(client.name.to_string());
    }

    let config_path = client
        .config_path
        .as_ref()
        .ok_or("Could not determine config path for this OS")?;
    if let Some(parent) = config_path.parent() {
        fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    }

    let mut config: Value = if config_path.exists() {
        let content = fs::read_to_string(config_path).map_err(|error| error.to_string())?;
        serde_json::from_str(&content).unwrap_or_else(|_| json!({}))
    } else {
        json!({})
    };
    if config.get("mcpServers").is_none() {
        config["mcpServers"] = json!({});
    }
    config["mcpServers"]["forgedb"] = json!({
        "command": executable,
        "args": ["--mcp"]
    });

    let content = serde_json::to_string_pretty(&config).map_err(|error| error.to_string())?;
    fs::write(config_path, content).map_err(|error| error.to_string())?;
    Ok(client.name.to_string())
}

fn get_all_clients() -> Vec<McpClient> {
    let base = BaseDirs::new();
    let claude_path = base.as_ref().map(|base| {
        base.config_dir()
            .join("Claude")
            .join("claude_desktop_config.json")
    });

    vec![
        McpClient {
            id: "claude",
            name: "Claude Desktop",
            config_path: claude_path,
            client_type: "file",
        },
        McpClient {
            id: "claude_code",
            name: "Claude Code",
            config_path: base
                .as_ref()
                .map(|base| base.home_dir().join(".claude.json")),
            client_type: "command",
        },
    ]
}

fn is_tabularis_in_mcp_servers(path: &PathBuf) -> bool {
    if !path.exists() {
        return false;
    }
    fs::read_to_string(path)
        .ok()
        .and_then(|content| serde_json::from_str::<Value>(&content).ok())
        .and_then(|config| config.get("mcpServers").cloned())
        .is_some_and(|servers| servers.get("forgedb").is_some())
}

fn is_command_client_installed(path: &PathBuf) -> bool {
    if !path.exists() {
        return false;
    }
    fs::read_to_string(path)
        .map(|content| content.contains("\"forgedb\""))
        .unwrap_or(false)
}

/// Claude Code is added with its own CLI. On Windows that's the one in WSL
/// (BSA works in WSL, like ForgeSites): `wsl.exe` runs it in a login,
/// interactive bash so nvm's or ~/.local/bin's `claude` is found, and the
/// server is this program through its /mnt path (WSL runs Windows programs).
fn build_command_client_invocation(
    client_id: &str,
    executable: &str,
) -> Option<(String, Vec<String>)> {
    if client_id != "claude_code" {
        return None;
    }
    if cfg!(windows) {
        let script = format!(
            "claude mcp add --scope user forgedb \"$(wslpath -u {})\" -- --mcp",
            shell_quote(executable)
        );
        return Some((
            "wsl.exe".to_string(),
            vec!["-e".into(), "bash".into(), "-lic".into(), script],
        ));
    }
    Some((
        "claude".to_string(),
        [
            "mcp", "add", "--scope", "user", "forgedb", executable, "--", "--mcp",
        ]
        .into_iter()
        .map(str::to_string)
        .collect(),
    ))
}

/// What to run by hand: in WSL on Windows, in a terminal elsewhere.
fn build_manual_command(client_id: &str, executable: &str) -> Option<String> {
    if client_id != "claude_code" {
        return None;
    }
    let exe = if cfg!(windows) {
        wsl_mount_path(executable)
    } else {
        executable.to_string()
    };
    Some(format!(
        "claude mcp add --scope user forgedb {} -- --mcp",
        shell_quote(&exe)
    ))
}

/// `C:\Users\me\forgedb.exe` as WSL sees it: `/mnt/c/Users/me/forgedb.exe`.
fn wsl_mount_path(path: &str) -> String {
    let mut chars = path.chars();
    match (chars.next(), chars.next()) {
        (Some(drive), Some(':')) if drive.is_ascii_alphabetic() => format!(
            "/mnt/{}{}",
            drive.to_ascii_lowercase(),
            chars.as_str().replace('\\', "/")
        ),
        _ => path.replace('\\', "/"),
    }
}

/// Quotes a word for sh only when it needs it.
fn shell_quote(word: &str) -> String {
    if !word.is_empty()
        && word
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "/._-:".contains(c))
    {
        return word.to_string();
    }
    format!("'{}'", word.replace('\'', "'\\''"))
}

/// Whether Claude Code in WSL lists ForgeDB (its ~/.claude.json names it).
fn is_installed_in_wsl() -> bool {
    hidden_command("wsl.exe")
        .args([
            "-e",
            "sh",
            "-c",
            "grep -qs '\"forgedb\"' \"$HOME/.claude.json\"",
        ])
        .output()
        .is_ok_and(|output| output.status.success())
}

/// A command that opens no console window on Windows.
fn hidden_command(program: &str) -> std::process::Command {
    #[allow(unused_mut)]
    let mut command = std::process::Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        command.creation_flags(CREATE_NO_WINDOW);
    }
    command
}
