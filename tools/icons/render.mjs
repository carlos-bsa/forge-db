// Renders ForgeDB's icons from src-tauri/icons/app-icon.svg (a white Inter "D" over a gold bar
// on a charcoal tile with a gold rim: the same design as ForgeSites' "S" and ForgeGIT's "G"),
// with Chromium:
//
//   node tools/icons/render.mjs
//
// - icon.icns (macOS) keeps Apple's margins around the tile, like every other Dock icon.
// - Everything else (icon.ico for Windows, the PNGs) is the tile edge to edge, so it's as big
//   as it can be in a 16 px taskbar or title bar.
// - The web UI's logo (packages/web-ui/public/logo.svg, logo-sm.png) is the same tile.
import {execFileSync} from 'node:child_process';
import {copyFileSync, cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const icons = join(root, 'src-tauri', 'icons');
const publicDir = join(root, 'packages', 'web-ui', 'public');
const {chromium} = createRequire(import.meta.url)('playwright');
const work = mkdtempSync(join(tmpdir(), 'forgedb-icons-'));
const source = readFileSync(join(icons, 'app-icon.svg'), 'utf8');
const bleed = (svg) => svg.replace('viewBox="0 0 1024 1024"', 'viewBox="100 100 824 824"');

const browser = await chromium.launch();
async function render(svg, size, out) {
    const page = await browser.newPage({
        viewport: {width: size, height: size},
        deviceScaleFactor: 1,
    });
    await page.setContent(
        `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({path: out, omitBackground: true});
    await page.close();
}

const framed = join(work, 'framed.png');
const full = join(work, 'full.png');
await render(source, 1024, framed);
await render(bleed(source), 1024, full);
await render(bleed(source), 64, join(publicDir, 'logo-sm.png'));
await browser.close();
writeFileSync(join(publicDir, 'logo.svg'), bleed(source));

// Tauri's generator makes every size and format; run it on each source and keep what's wanted.
const tauri = (input, output) =>
    execFileSync('pnpm', ['exec', 'tauri', 'icon', input, '-o', output], {
        cwd: root,
        stdio: 'ignore',
    });
const fullOut = join(work, 'full');
const framedOut = join(work, 'framed');
tauri(full, fullOut);
tauri(framed, framedOut);
for (const name of [
    '32x32.png',
    '64x64.png',
    '128x128.png',
    '128x128@2x.png',
    'icon.png',
    'icon.ico',
    'StoreLogo.png',
]) {
    copyFileSync(join(fullOut, name), join(icons, name));
}
for (const size of [30, 44, 71, 89, 107, 142, 150, 284, 310]) {
    copyFileSync(
        join(fullOut, `Square${size}x${size}Logo.png`),
        join(icons, `Square${size}x${size}Logo.png`),
    );
}
for (const dir of ['android', 'ios'])
    cpSync(join(fullOut, dir), join(icons, dir), {recursive: true});
copyFileSync(join(framedOut, 'icon.icns'), join(icons, 'icon.icns'));
rmSync(work, {recursive: true, force: true});
console.log(`Rendered the icons into ${icons}`);
