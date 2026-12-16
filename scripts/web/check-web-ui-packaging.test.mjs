import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('Tauri bundles the shared Web UI distribution as a resource', () => {
    const config = JSON.parse(read('src-tauri/tauri.conf.json'));

    assert.equal(config.build.frontendDist, '../packages/web-ui/dist');
    assert.equal(config.bundle.resources['../packages/web-ui/dist/'], 'web-ui/');
});

test('the Windows release builds with the Web UI resources from tauri.conf.json', () => {
    // ForgeDB's Build workflow (Tabularis's had per-platform verification steps).
    const workflow = read('.github/workflows/build.yml');

    assert.match(workflow, /pnpm tauri build --bundles nsis/);
    assert.doesNotMatch(workflow, /"resources"/);
});

test('deployment examples follow the completed remote security model', () => {
    const guide = read('docs/web/WEB_REMOTE_SECURITY.md');

    assert.match(guide, /## systemd example/);
    assert.match(guide, /## Container example/);
    assert.match(guide, /TABULARIS_WEB_PASSWORD/);
    assert.match(guide, /--public-url https:\/\//);
});
