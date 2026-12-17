<p align="center"><img src="src-tauri/icons/icon.png" alt="ForgeDB" width="128" /></p>

# ForgeDB

ForgeDB is Blacksmith Agency's database client: MySQL/MariaDB, PostgreSQL and SQLite (and
more through plugins), with a SQL editor, notebooks, a visual query builder, visual EXPLAIN,
and an MCP server so Claude and other AI tools can read schemas and run queries, with your
approval for writes.

It sits next to [ForgeSites](https://github.com/carlos-bsa/forge-sites) and
[ForgeGIT](https://github.com/carlos-bsa/forge-git), and shares their look: the same icon
style (here with a **D**), BSA's near-black and gold.

ForgeDB is a fork of [Tabularis](https://github.com/TabularisDB/tabularis) by Andrea
Debernardi and its contributors, under the Apache License 2.0 (see [LICENSE](LICENSE) and
[NOTICE](NOTICE)). Tabularis's own README, with every feature described, is kept in
[docs/tabularis/README.md](docs/tabularis/README.md).

## Download

- **Windows:** [ForgeDB_0.36.3_x64-setup.exe](https://github.com/carlos-bsa/forge-db-releases/releases/download/v0.36.3/ForgeDB_0.36.3_x64-setup.exe)
  (also as a [zip](https://github.com/carlos-bsa/forge-db-releases/releases/download/v0.36.3/ForgeDB_0.36.3_x64-setup.zip))

Every release is on [forge-db-releases](https://github.com/carlos-bsa/forge-db-releases/releases).
Installed copies update themselves from there (Settings → Info → Check for Updates).

## What's different from Tabularis

- Name, window titles, labels, icon and colours: ForgeDB, BSA's dark and light themes
  (the built-in **ForgeDB Dark** and **ForgeDB Light**).
- Its own data folder, keychain entries, MCP server name (`forgedb`) and `forgedb://` links,
  so it runs side by side with Tabularis without sharing settings or saved passwords.
  Connections come over from Tabularis as a file: export them there, then import the file
  in ForgeDB (**Import from another app → Tabularis**).
- Updates come from `carlos-bsa/forge-db-releases`; the release workflow builds the Windows
  setup (see [CLAUDE.md](CLAUDE.md)).
- No Discord, sponsorship or social links, and no Tabularis roadmap in the app.
- Versions follow Tabularis's (ForgeDB 0.36.0 is Tabularis 0.36.0), because plugins and
  themes check the app's version against the Tabularis version they need.

## Development

The same as Tabularis: [AGENTS.md](AGENTS.md) for the code's rules and
[CONTRIBUTING.md](CONTRIBUTING.md) for building and testing (`pnpm install`, `pnpm tauri dev`).
