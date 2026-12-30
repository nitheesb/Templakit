// The still pictures: parts, frame and robot (for visitors without the 3D) and the share pictures. Run by hand after a change to the 3D:
// npm run build && npx astro preview --port 4321 & node scripts/shots.mjs http://localhost:4321   (needs Playwright and sharp)
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] ?? 'http://localhost:4321', only = process.argv[3];
const KITS = { 'prompt-patterns': 'head', 'mcp-server-starter': 'core', 'guard-hooks': 'hook', 'ops-skills': 'claw', 'ci-runner': 'legs', 'agent-crew': 'pack' };
mkdirSync('public/shots', { recursive: true }); mkdirSync('public/og', { recursive: true });
const b = await chromium.launch(), page = async (w, h, u) => { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.goto(`${base}${u}`); await p.evaluate(() => document.fonts.ready); return p; };
const alone = 'html,body{background:transparent!important}body *{visibility:hidden!important}canvas{visibility:visible!important;display:block!important}';
const to = (i) => { const s = document.querySelectorAll('[data-beat]')[i]; scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * (i === 7 ? 0.8 : 0.15)); };
if (only !== 'og') {
  for (const [slug, part] of Object.entries(KITS)) {
    const p = await page(1000, 1000, `/kits/${slug}?3d&still`); await p.addStyleTag({ content: `${alone}#part{position:fixed!important;inset:0!important;width:1000px!important;height:1000px!important;z-index:99}.khero{overflow:visible!important}` });
    await p.evaluate(() => dispatchEvent(new Event('resize'))); await p.waitForTimeout(2500); await sharp(await p.screenshot({ omitBackground: true })).webp({ quality: 84, alphaQuality: 90 }).toFile(`public/shots/${part}.webp`); await p.close();
  }
  for (const [name, w, h, i] of [['frame', 1200, 1000, 0], ['robot', 1000, 1200, 7]]) {
    const p = await page(w, h, '/?3d&still&center'); await p.addStyleTag({ content: alone }); await p.evaluate(to, i); await p.waitForTimeout(4000);
    await sharp(await p.screenshot({ omitBackground: true })).webp({ quality: 84, alphaQuality: 90 }).toFile(`public/shots/${name}.webp`); await p.close();
  }
}
const p = await page(1200, 630, '/?3d&still'); await p.addStyleTag({ content: '.top nav,.ticks,.go{visibility:hidden!important}' });
for (const [i, name] of ['home', ...Object.keys(KITS)].entries()) { await p.evaluate(to, i); await p.waitForTimeout(3000); await p.screenshot({ path: `public/og/${name}.jpg`, type: 'jpeg', quality: 86 }); }
await b.close();
