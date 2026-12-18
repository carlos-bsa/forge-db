# ForgeDB: project notes

Read this before changing anything. It records **what ForgeDB is and the decisions behind
it**, so the reasoning isn't lost between people or AI sessions. The code's own rules
(Tabularis's) are in [AGENTS.md](AGENTS.md) and `.rules/`: follow them. When a decision
changes, update this file in the same commit.

## What it is

ForgeDB is Blacksmith Agency's (BSA) database client, the third app beside ForgeSites
(`carlos-bsa/forge-sites`, local WordPress sites in WSL) and ForgeGIT (`carlos-bsa/forge-git`,
git client). It is a fork of [Tabularis](https://github.com/TabularisDB/tabularis)
(Tauri 2: Rust in `src-tauri/`, React in `packages/web-ui/`), started from Tabularis 0.36.0
(commit `c413e659`, which is `main`'s first state in this repo). Carlos asked for it on
2026-12-16: "a clone of Tabularis, rebranded for BSA".

## Licence (Apache-2.0): what it asks

- Keep `LICENSE` (Apache-2.0) and the copyright notices in the code.
- `NOTICE` says ForgeDB is a modified Tabularis and what changed; keep it, add to it when
  something big changes. Both ship inside the app (`tauri.conf.json` resources), which is
  how the installed app carries the attribution (section 4d) since Carlos removed the "Built on
  Tabularis" section from Settings → Info (2026-12-16).
- Apache-2.0 gives no right to Tabularis's name or logo (section 6), which is why the app
  shows ForgeDB everywhere and names Tabularis only as attribution (the Info page's one-line
  description, NOTICE).

## Rebrand: what was renamed and what wasn't

Renamed (what people see, and what would clash with Tabularis installed on the same machine):
- `productName` ForgeDB, `mainBinaryName` forgedb, identifier
  `com.blacksmithagency.forgedb`, window titles, every "Tabularis" in the UI's languages
  and in Rust messages (`perl -pi -e 's/\bTabularis\b(?!DB)/ForgeDB/g'`).
- Data folder (`paths.rs`, `ProjectDirs("", "", "forgedb")`), plugin folder
  (`plugins/installer.rs`), keychain service `forgedb` (`keychain_utils.rs`,
  `runtime/secrets.rs`, `backup/mod.rs`), MCP server name `forgedb` (`mcp_host.rs`),
  link scheme `forgedb://` (`tauri.conf.json`, `plugins/deep_link.rs`,
  `transport/desktop/mod.rs`).
- Colours: the built-in `tabularis-dark` / `tabularis-light` themes (ids kept, names
  **ForgeDB Dark/Light**) use ForgeGIT's palette: page `#161718`, panels `#1b1d1e`, gold
  accent `#c9a46e` (`#806339` where white text sits on it; `#a68254` rim). They must pass
  `pnpm test:contrast`; their golden render is `tests/fixtures/themes/builtin-rendering.json`.
- Icon: the ForgeSites/ForgeGIT design with a **D** (Inter ExtraBold on a charcoal tile, gold
  rim and bar). Source `src-tauri/icons/app-icon.svg`; `node tools/icons/render.mjs` makes
  every size, `icon.ico`, `icon.icns` and the web UI's `logo.svg`/`logo-sm.png`.
- Removed: Discord button and callout, the first-run "Join the community" window,
  sponsorship in What's New, social links but GitHub, the Tabularis roadmap in Info, and every
  upstream workflow (winget, snap, AUR, flatpak, docker, npm, nightly, signing, labels).

Kept on purpose (renaming would break compatibility or is invisible):
- Code identifiers (`TabularisClient`, `@tabularis/*` packages, `tabularis_lib`, the cargo
  package `tabularis`, `TABULARIS_*` env vars, event names, storage keys).
- File formats: `-- Tabularis table export` headers, `.tabularis-notebook`, the Tabularis
  JSON export (so files from Tabularis import into ForgeDB), theme package format.
- The plugin registry (Tabularis's): ForgeDB installs Tabularis plugins.
- **The version line.** ForgeDB's version is Tabularis's (0.36.0 first). Plugins and theme
  packages declare `min_tabularis_version` and are checked against the app version, so a
  ForgeDB 0.1.0 would refuse them.

## Opening a database from ForgeSites (2026-12-17)

Carlos asked for a button on each ForgeSites site that opens its database in ForgeDB.
ForgeSites opens `forgedb://open?name=&driver=mysql&host=&port=&user=&password=&database=`.
`plugins/deep_link.rs` (`parse_open_url`) accepts it **only for MySQL on this computer**
(127.0.0.1, localhost, ::1) with plain database and user names, so a link on a web page can't
point ForgeDB at another server. The request is emitted as `forgedb://open-connection` and kept
for a cold start (`consume_pending_open_connection`). `components/OpenConnectionLink.tsx` (main
window only) reuses a saved connection with the same driver, host, port, user and database
(refreshing its password if connecting fails), or saves a new one named after the site, then
connects and shows it. The single-instance handler looks for `forgedb:` arguments (it still
said `tabularis:` after the rebrand), and so does `cli.rs` (`is_platform_launch_argument`):
until 0.36.5 it allowed only `tabularis:`, so clap refused a `forgedb://` launch and ForgeDB
quit before opening a window.

## AI clients and built-in plugins (2026-12-16)

- The MCP page offers only **Claude Desktop and Claude Code** (Carlos); Codex, Cursor,
  Windsurf and Antigravity were removed (`application/mcp_host.rs`).
- **Claude Code means Claude Code in WSL on Windows** (Carlos, 2026-12-17): Install runs
  `wsl.exe -e bash -lic 'claude mcp add --scope user forgedb "$(wslpath -u <forgedb.exe>)" -- --mcp'`
  (login + interactive so nvm's or ~/.local/bin's `claude` is found; WSL runs the Windows
  program over stdio), and "installed" means WSL's `~/.claude.json` names `forgedb`.
- **Built-in driver plugins** (Carlos): PostgreSQL, SQL Server, Elasticsearch, Google Sheets
  and CSV Folder ship inside the Windows setup. They are the Tabularis plugins, unchanged,
  pinned with their SHA-256 in `src-tauri/bundled-plugins/plugins.json`; the release build
  downloads them with `scripts/fetch-bundled-plugins.mjs` into the app's resources, and
  `plugins/bundled.rs` installs and activates them on start, offline. Each version is offered
  once (`.forgedb-bundled.json` in the plugins folder): an uninstalled one stays uninstalled
  until a newer one is bundled, and a newer copy from the registry is never downgraded. They
  update from the registry like any plugin. To bundle a newer version: change its entry
  (version, url, sha256) in `plugins.json`.
- CSV Folder is a Python script: it needs Python 3 on the user's PATH (`python` on Windows).

## Releases and updates

Same model as ForgeSites and ForgeGIT: one releases-only repo per app.
- **The source repository is public** (Carlos, 2026-12-17) so GitHub Actions' standard runners
  are free (private repos' minutes cost money); the releases repository stays private. Never
  commit a secret: tokens and the signing key live only in Actions secrets.
- `.github/workflows/build.yml`: a push to `main` whose `package.json` version has no
  release builds the Windows NSIS setup (`ForgeDB_<v>_x64-setup.exe`, plus a zip because
  Carlos can't download bare .exe files), releases it here and publishes it to
  **`carlos-bsa/forge-db-releases`** with `latest.json`. Release notes are the version's
  section of `CHANGELOG.md`, which must come first in the file.
- To release: bump `version` in `package.json`, run `node scripts/sync-version.js` (updates
  tauri.conf.json, Cargo.toml, web-ui), add the CHANGELOG section, push to main.
- **The releases repository is private, like ForgeSites'** (Carlos, 2026-12-16; it was
  public for 0.36.0). The app reads it with a read-only token built in at compile time
  (`FORGEDB_UPDATE_TOKEN` from the `UPDATE_TOKEN` secret, `option_env!` in
  `transport/desktop/updater.rs`): the update check calls the GitHub API with it, and the
  Tauri updater reads the latest release's `latest.json` through its API asset address with
  `Authorization` and `Accept: application/octet-stream`; `latest.json`'s `url` is the
  setup's API asset address too. The signature is still checked against
  `plugins.updater.pubkey`. The build fails without `UPDATE_TOKEN`. A refused (expired)
  token makes the check say so; the next version is then installed by hand once. 0.36.0
  was built without a token, so it can't see 0.36.1.
- What's New is built into the app (`useChangelog` imports `CHANGELOG.md`), so nothing reads
  the releases repository for it.
- Secrets in forge-db: `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
  (the key pair was made for ForgeDB on 2026-12-16; losing it means installed copies can't
  update), `RELEASES_TOKEN` (Contents read/write on forge-db-releases), `UPDATE_TOKEN`
  (fine-grained, Contents **read-only** on forge-db-releases only; it ships inside the app;
  in forge-db it was saved as `UPDATES_TOKEN`, which build.yml also reads).
- **Windows only** for now, like ForgeGIT. The Windows setup is not code-signed
  (SmartScreen warns). macOS/Linux builds can be added from Tabularis's old build.yml (git
  history) when needed.
- **No release channels** (Carlos, 2026-12-16): Tabularis's Stable/Nightly choice was removed from
  Settings and the updater; every install updates from forge-db-releases' latest release.
