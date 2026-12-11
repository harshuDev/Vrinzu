/*
 * Renders the built-in sticker library (art.mjs) to transparent WebP files.
 *
 *   node scripts/stickers/build.mjs [--fonts <dir>] [--sheet <file.png>]
 *
 * Output:
 *   public/stickers/builtin/<id>.webp   256 x 256, transparent, ~6–20 KB each
 *   src/stickers/catalog.json           categories + sticker metadata for the app
 *
 * This is a developer tool (not part of the app build). It needs Playwright
 * with Chromium installed (`npx playwright install chromium` if missing) and,
 * for the text stickers, the Fredoka and Caveat fonts (SIL Open Font License):
 * pass a folder containing fredoka-latin-600-normal.woff2 and
 * caveat-latin-700-normal.woff2 (from the @fontsource packages) with --fonts.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, STICKERS } from './art.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = path.join(ROOT, 'public/stickers/builtin');
const CATALOG = path.join(ROOT, 'src/stickers/catalog.json');
const SIZE = 256;

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : null;
};

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  for (const candidate of ['playwright', process.env.PLAYWRIGHT_PATH, '/opt/node-tools/node_modules/playwright']) {
    if (!candidate) continue;
    try {
      return require(candidate);
    } catch {
      // try the next location
    }
  }
  throw new Error('Playwright not found. Install it (npm i -D playwright) or set PLAYWRIGHT_PATH.');
}

const dataUri = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

// The two mascot stickers reuse the app's own fish artwork.
function rasterSources() {
  const classic = execFileSync('git', ['show', '06144b1:public/logo.png'], { cwd: ROOT });
  return {
    fish: `data:image/png;base64,${classic.toString('base64')}`,
    fishWinter: dataUri(path.join(ROOT, 'public/logo.png'), 'image/png'),
  };
}

// White die-cut border + soft shadow, shared by every sticker.
const DIECUT = `
  <filter id="diecut" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius="9" result="grown"/>
    <feGaussianBlur in="grown" stdDeviation="1.2" result="soft"/>
    <feComponentTransfer in="soft" result="edge"><feFuncA type="discrete" tableValues="0 1 1 1"/></feComponentTransfer>
    <feFlood flood-color="#ffffff"/><feComposite in2="edge" operator="in" result="white"/>
    <feGaussianBlur in="edge" stdDeviation="5" result="blur"/><feOffset in="blur" dy="4" result="drop"/>
    <feFlood flood-color="#2c2440" flood-opacity=".22"/><feComposite in2="drop" operator="in" result="shadow"/>
    <feMerge><feMergeNode in="shadow"/><feMergeNode in="white"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`;

function stickerSvg(sticker, rasters) {
  const inner = sticker.raster
    ? `<image href="${rasters[sticker.raster]}" x="10" y="10" width="180" height="180" preserveAspectRatio="xMidYMid meet"/>`
    : sticker.svg;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-22 -22 244 244" width="${SIZE}" height="${SIZE}"><defs>${DIECUT}</defs><g filter="url(#diecut)">${inner}</g></svg>`;
}

async function main() {
  const fontsDir = arg('--fonts');
  const fontCss = fontsDir
    ? `@font-face{font-family:Fredoka;font-weight:600;src:url(${dataUri(path.join(fontsDir, 'fredoka-latin-600-normal.woff2'), 'font/woff2')})}
       @font-face{font-family:Caveat;font-weight:700;src:url(${dataUri(path.join(fontsDir, 'caveat-latin-700-normal.woff2'), 'font/woff2')})}`
    : '';
  if (!fontsDir) console.warn('No --fonts folder given: text stickers will use a fallback font.');

  const ids = new Set();
  for (const s of STICKERS) {
    if (ids.has(s.id)) throw new Error(`Duplicate sticker id: ${s.id}`);
    ids.add(s.id);
    if (!CATEGORIES.some((c) => c.id === s.category)) throw new Error(`Unknown category for ${s.id}`);
  }

  const rasters = rasterSources();
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch(
    existsSync('/opt/pw-browsers') && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  );
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE }, deviceScaleFactor: 1 });
  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(path.dirname(CATALOG), { recursive: true });

  const sheet = [];
  for (const s of STICKERS) {
    await page.setContent(
      `<!doctype html><style>${fontCss} html,body{margin:0;background:transparent}</style>${stickerSvg(s, rasters)}`,
    );
    await page.evaluate(() => document.fonts.ready);
    const png = await page.locator('svg').screenshot({ omitBackground: true });
    // Re-encode as WebP in the browser (no image tools needed).
    const webp = await page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', 0.9).split(',')[1];
    }, png.toString('base64'));
    writeFileSync(path.join(OUT_DIR, `${s.id}.webp`), Buffer.from(webp, 'base64'));
    sheet.push({ id: s.id, png: png.toString('base64') });
  }

  const catalog = {
    version: 1,
    categories: CATEGORIES,
    stickers: STICKERS.map(({ id, name, category, keywords }) => ({ id, name, category, keywords })),
  };
  writeFileSync(CATALOG, `${JSON.stringify(catalog, null, 2)}\n`);

  const sheetFile = arg('--sheet');
  if (sheetFile) {
    const cells = sheet
      .map((c) => `<figure><img src="data:image/png;base64,${c.png}"><figcaption>${c.id}</figcaption></figure>`)
      .join('');
    await page.setViewportSize({ width: 1400, height: 800 });
    await page.setContent(
      `<style>body{margin:0;padding:16px;display:grid;grid-template-columns:repeat(10,1fr);gap:6px;background:#eef0f6;font:11px sans-serif}figure{margin:0;text-align:center}img{width:120px;height:120px}</style>${cells}`,
    );
    await page.screenshot({ path: sheetFile, fullPage: true });
  }
  await browser.close();
  console.log(`Rendered ${STICKERS.length} stickers to ${path.relative(ROOT, OUT_DIR)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
