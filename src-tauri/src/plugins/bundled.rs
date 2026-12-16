//! Driver plugins that ship inside ForgeDB's Windows setup.
//!
//! Carlos chose to have PostgreSQL, SQL Server, Elasticsearch, Google Sheets
//! and CSV Folder built in (2026-12-16). They stay ordinary plugins from the
//! Tabularis registry (so they update and uninstall like any other), but the
//! release build puts each one's archive in the app's resources under
//! `bundled-plugins/`, listed in `plugins.json`, and the desktop app installs
//! and activates them on start without going to the network.
//!
//! What has been installed this way is recorded per plugin and version in
//! `.forgedb-bundled.json` in the plugins folder. A version is offered once: a
//! user who uninstalls a bundled plugin keeps it uninstalled until a ForgeDB
//! release bundles a newer version, and a newer copy from the registry is never
//! replaced by an older bundled one.

use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use crate::plugins::force_install::{
    persist_activation, PluginActivatedPayload, PLUGIN_ACTIVATED_EVENT,
};
use crate::plugins::installer;
use crate::runtime::RuntimeContext;

/// Folder of the app's resources that holds the bundled archives.
pub const BUNDLED_DIR: &str = "bundled-plugins";
/// The list of bundled plugins inside [`BUNDLED_DIR`].
pub const INDEX_FILE: &str = "plugins.json";
/// What has been installed from the bundle, inside the plugins folder.
pub const STATE_FILE: &str = ".forgedb-bundled.json";

const LOG_PREFIX: &str = "[bundled-plugins]";

#[derive(Deserialize, Debug, Clone, PartialEq)]
pub struct BundledPlugin {
    /// Plugin id, as in its `.tabularium` manifest.
    pub id: String,
    /// The version the archive's manifest reports.
    pub version: String,
    /// Platform key (`win-x64`, ...) the archive is built for; `any` for
    /// plugins with no native code.
    pub platform: String,
    /// Archive file name inside [`BUNDLED_DIR`].
    pub file: String,
    /// SHA-256 of the archive, checked before installing.
    pub sha256: String,
}

#[derive(Deserialize)]
struct Index {
    plugins: Vec<BundledPlugin>,
}

#[derive(Serialize, Deserialize, Default, Debug, PartialEq)]
pub(crate) struct State {
    /// Plugin id -> the last bundled version installed or found installed.
    #[serde(default)]
    pub(crate) installed: BTreeMap<String, String>,
}

#[derive(Debug, PartialEq)]
pub(crate) enum Action {
    /// This version (or a newer one) was already offered: leave it alone.
    Skip,
    /// The plugin is already installed at this version or newer: just record it.
    Record,
    /// Install it from the bundle.
    Install,
}

/// Whether `a` is at least `b`. Versions that are not semver are compared for
/// equality only, so an odd version never blocks or forces an install.
pub(crate) fn at_least(a: &str, b: &str) -> bool {
    match (semver::Version::parse(a), semver::Version::parse(b)) {
        (Ok(a), Ok(b)) => a >= b,
        _ => a == b,
    }
}

pub(crate) fn decide(bundled: &str, recorded: Option<&str>, installed: Option<&str>) -> Action {
    if recorded.is_some_and(|recorded| at_least(recorded, bundled)) {
        return Action::Skip;
    }
    if installed.is_some_and(|installed| at_least(installed, bundled)) {
        return Action::Record;
    }
    Action::Install
}

/// The bundled plugins for `platform` whose archive is present, with its path.
/// A missing or unreadable index means nothing is bundled (development builds).
pub fn read_index(resource_dir: &Path, platform: &str) -> Vec<(BundledPlugin, PathBuf)> {
    let dir = resource_dir.join(BUNDLED_DIR);
    let Ok(content) = fs::read_to_string(dir.join(INDEX_FILE)) else {
        return Vec::new();
    };
    let index: Index = match serde_json::from_str(&content) {
        Ok(index) => index,
        Err(error) => {
            log::warn!("{LOG_PREFIX} unreadable {INDEX_FILE}: {error}");
            return Vec::new();
        }
    };
    index
        .plugins
        .into_iter()
        .filter(|plugin| plugin.platform == platform || plugin.platform == "any")
        .filter_map(|plugin| {
            let path = dir.join(&plugin.file);
            if plugin.file.contains(['/', '\\']) || !path.is_file() {
                return None;
            }
            Some((plugin, path))
        })
        .collect()
}

pub(crate) fn read_state(plugins_dir: &Path) -> State {
    fs::read_to_string(plugins_dir.join(STATE_FILE))
        .ok()
        .and_then(|content| serde_json::from_str(&content).ok())
        .unwrap_or_default()
}

fn write_state(plugins_dir: &Path, state: &State) {
    let result = serde_json::to_string_pretty(state)
        .map_err(|error| error.to_string())
        .and_then(|content| {
            fs::create_dir_all(plugins_dir).map_err(|error| error.to_string())?;
            fs::write(plugins_dir.join(STATE_FILE), content).map_err(|error| error.to_string())
        });
    if let Err(error) = result {
        log::warn!("{LOG_PREFIX} could not save {STATE_FILE}: {error}");
    }
}

/// Reads the archive and checks it against the SHA-256 in the index.
pub(crate) fn read_verified(path: &Path, sha256: &str) -> Result<Vec<u8>, String> {
    let bytes = fs::read(path).map_err(|error| format!("could not read {path:?}: {error}"))?;
    let actual = format!("{:x}", Sha256::digest(&bytes));
    if !actual.eq_ignore_ascii_case(sha256) {
        return Err(format!(
            "SHA-256 mismatch for {path:?}: expected {sha256}, got {actual}"
        ));
    }
    Ok(bytes)
}

/// Installs and activates every bundled plugin that [`decide`] says to.
/// Every failure is logged and the plugin is tried again on the next start.
pub async fn ensure_bundled_plugins(runtime: &RuntimeContext, resource_dir: &Path) {
    let bundled = read_index(
        resource_dir,
        &crate::plugins::registry::get_current_platform(),
    );
    if bundled.is_empty() {
        return;
    }
    let plugins_dir = runtime.paths.plugins_dir();
    let mut state = read_state(&plugins_dir);
    let installed = installer::list_installed_from(&plugins_dir);

    for (plugin, path) in bundled {
        let installed_version = installed
            .iter()
            .find(|info| info.id == plugin.id)
            .map(|info| info.version.as_str());
        let recorded = state.installed.get(&plugin.id).map(String::as_str);
        match decide(&plugin.version, recorded, installed_version) {
            Action::Skip => continue,
            Action::Record => {}
            Action::Install => {
                if let Err(error) = install(runtime, &plugin, &path).await {
                    log::warn!("{LOG_PREFIX} {} {}: {error}", plugin.id, plugin.version);
                    continue;
                }
                log::info!("{LOG_PREFIX} installed {} {}", plugin.id, plugin.version);
            }
        }
        state
            .installed
            .insert(plugin.id.clone(), plugin.version.clone());
        write_state(&plugins_dir, &state);
    }
}

async fn install(
    runtime: &RuntimeContext,
    plugin: &BundledPlugin,
    path: &Path,
) -> Result<(), String> {
    let archive = read_verified(path, &plugin.sha256)?;
    crate::application::plugins::install_plugin_archive(
        runtime,
        &plugin.id,
        &archive,
        &plugin.version,
        &format!("bundled {}", plugin.file),
    )
    .await?;
    // Loaded for this session; this keeps it active on the next start.
    persist_activation(runtime, &plugin.id)?;
    let payload = serde_json::to_value(PluginActivatedPayload {
        plugin_id: &plugin.id,
    })
    .unwrap_or_default();
    if let Err(error) = runtime.events.emit(PLUGIN_ACTIVATED_EVENT, payload) {
        log::warn!("{LOG_PREFIX} could not emit {PLUGIN_ACTIVATED_EVENT}: {error}");
    }
    Ok(())
}
