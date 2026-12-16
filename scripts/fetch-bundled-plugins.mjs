#!/usr/bin/env node
// Downloads the driver plugins listed in src-tauri/bundled-plugins/plugins.json
// next to it, checking each archive's SHA-256, so the Windows setup ships them
// (see src-tauri/src/plugins/bundled.rs). The release build runs this before
// `tauri build`; without it the app simply has nothing bundled.
//
// node scripts/fetch-bundled-plugins.mjs [platform]   (default: win-x64)
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'bundled-plugins');
const platform = process.argv[2] ?? 'win-x64';
const {plugins} = JSON.parse(readFileSync(join(dir, 'plugins.json'), 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

for (const plugin of plugins) {
    if (plugin.platform !== platform && plugin.platform !== 'any') continue;
    if (plugin.file.includes('/') || plugin.file.includes('\\')) {
        throw new Error(`${plugin.id}: file must be a plain name, got ${plugin.file}`);
    }
    const target = join(dir, plugin.file);
    if (existsSync(target) && sha256(readFileSync(target)) === plugin.sha256) {
        console.log(`${plugin.id} ${plugin.version}: already here`);
        continue;
    }
    const response = await fetch(plugin.url);
    if (!response.ok) {
        throw new Error(`${plugin.id}: HTTP ${response.status} for ${plugin.url}`);
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    const actual = sha256(bytes);
    if (actual !== plugin.sha256) {
        throw new Error(`${plugin.id}: SHA-256 is ${actual}, plugins.json says ${plugin.sha256}`);
    }
    writeFileSync(target, bytes);
    console.log(`${plugin.id} ${plugin.version}: ${bytes.length} bytes`);
}
