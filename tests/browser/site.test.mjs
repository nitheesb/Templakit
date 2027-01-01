// The built site in a real browser: `npm run build && npm run test:browser`.
// CI uses the runner's own Chrome. Elsewhere set CHROME=/path/to/chrome when Chrome is not installed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright-core';
import { Pace } from '../../src/gl/pace.ts';

const repo = path.resolve(import.meta.dirname, '../..'), dist = path.join(repo, 'dist');
const axe = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const types = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', xml: 'application/xml', webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png', woff2: 'font/woff2', zip: 'application/zip', txt: 'text/plain' };
// The live site's own security policy, so what it would block fails here too. This server has no https.
const csp = JSON.parse(fs.readFileSync(path.join(repo, 'vercel.json'), 'utf8')).headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value.replace(/;\s*upgrade-insecure-requests/, '');
const fileOf = (p) => { const f = path.join(dist, decodeURIComponent(p)); return [f, `${f}.html`, path.join(f, 'index.html')].find((x) => x.startsWith(dist) && fs.existsSync(x) && fs.statSync(x).isFile()) ?? null; };
const pages = fs.readdirSync(dist, { recursive: true }).map(String).filter((f) => f.endsWith('.html') && f !== '404.html').map((f) => '/' + f.replaceAll(path.sep, '/').replace(/(^|\/)index\.html$/, '').replace(/\.html$/, '')).sort();

let base, server, browser;
before(async () => {
  server = http.createServer((q, r) => {
    const f = fileOf(new URL(q.url, 'http://x').pathname);
    r.writeHead(f ? 200 : 404, { 'content-type': types[path.extname(f ?? '.html').slice(1)] ?? 'application/octet-stream', 'content-security-policy': csp });
    fs.createReadStream(f ?? path.join(dist, '404.html')).pipe(r);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
});
after(async () => { await browser?.close(); server?.close(); });

/** Runs `use` with a page of its own; anything that went wrong on it fails the test. */
async function visit(address, { prepare, ...options }, use) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...options }), page = await context.newPage(), wrong = [], got = [];
  page.on('pageerror', (e) => wrong.push(`error: ${e.message}`));
  page.on('response', (r) => { got.push(new URL(r.url()).pathname); if (r.status() >= 400) wrong.push(`${r.status()}: ${r.url()}`); });
  try { await prepare?.(page, context); await page.goto(base + address, { waitUntil: 'load' }); await use(page, got); assert.deepEqual(wrong, []); } finally { await context.close(); }
}
const has = (page, c) => page.waitForFunction((n) => document.documentElement.classList.contains(n), c, { timeout: 45000 });
/** The file with three.js in it, by its size: no other script comes near. */
const heavy = fs.readdirSync(path.join(dist, '_astro')).filter((f) => f.endsWith('.js') && fs.statSync(path.join(dist, '_astro', f)).size > 300_000).map((f) => `/_astro/${f}`);
const small = { viewport: { width: 800, height: 500 }, deviceScaleFactor: 0.4 };   // the drawing is in software here

test('internal links, anchors and downloads lead somewhere', () => {
  const read = (f) => fs.readFileSync(f, 'utf8'), bad = [];
  for (const p of pages) for (const [, href] of read(fileOf(p)).matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)) {
    const u = new URL(href.replaceAll('&amp;', '&'), `https://kits.nithees.cv${p}`); if (u.origin !== 'https://kits.nithees.cv') continue;
    const f = fileOf(u.pathname);
    if (!f) bad.push(`${p} -> ${href}`); else if (u.hash.length > 1 && f.endsWith('.html') && !read(f).includes(`id="${u.hash.slice(1)}"`)) bad.push(`${p} -> ${href} (no such id)`);
  }
  assert.deepEqual(bad, []);
});

for (const p of pages) test(`${p}: no errors, nothing wider than the screen, no accessibility violations, no 3D download`, async () => {
  await visit(p, { bypassCSP: true, reducedMotion: 'reduce' }, async (page, got) => {
    for (const width of [280, 320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(150);   // the first frame after a resize still has the old widths
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert.ok(over <= 0, `${over} px too wide at ${width}`);
      if (width !== 390 && width !== 1280) continue;
      await page.evaluate(axe);
      assert.deepEqual(await page.evaluate(async () => (await globalThis.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)), [], `at ${width}`);
    }
    assert.ok(heavy.length > 0); assert.deepEqual(got.filter((g) => heavy.includes(g)), []);
  });
});

test('the home page draws its story where it may, and shows every kit without it', async () => {
  await visit('/?3d', small, async (page, got) => { await has(page, 'ready'); assert.ok(got.some((g) => heavy.includes(g))); assert.equal(await page.evaluate(() => document.documentElement.classList.contains('live')), true); });
  await visit('/', { javaScriptEnabled: false }, async (page) => { for (const k of ['Guard hooks', 'Platform pack']) assert.ok(await page.getByText(k).first().isVisible(), k); });
});

test('when the 3D does not arrive, or its graphics are lost, the posters are the page', async () => {
  const shown = async (page) => { await has(page, 'plain'); assert.equal(await page.evaluate(() => document.documentElement.classList.contains('live')), false); assert.ok(await page.locator('.beat h2').first().isVisible()); };
  await visit('/?3d', { ...small, prepare: (page) => page.route((u) => heavy.includes(u.pathname), (r) => r.abort()) }, shown);
  await visit('/?3d', small, async (page) => { await has(page, 'ready'); await page.evaluate(() => document.querySelector('#stage').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()); await shown(page); });
});

test('a kit page: its part can be drawn, and Copy copies exactly the file', async () => {
  await visit('/kits/guard-hooks?3d', small, async (page) => { await has(page, 'live'); });
  await visit('/kits/guard-hooks', { prepare: (_, c) => c.grantPermissions(['clipboard-read', 'clipboard-write']) }, async (page) => {
    const b = page.locator('button[aria-label$="guard_secrets.py"]'); await b.evaluate((e) => { e.closest('details').open = true; }); await b.click();
    await page.waitForFunction(() => /^Copied/.test(document.querySelector('.said').textContent));
    const file = fs.readFileSync(path.join(repo, 'content/kits/guard-hooks/files/.claude/hooks/guard_secrets.py'), 'utf8');
    assert.equal((await page.evaluate(() => navigator.clipboard.readText())).trimEnd(), file.trimEnd());
  });
});

test('the header’s four places and the name share one line on the narrowest phone', () => visit('/', { viewport: { width: 320, height: 568 } }, async (page) => {
  const tops = await page.evaluate(() => [...document.querySelectorAll('.top .mark, .places a')].map((e) => Math.round(e.getBoundingClientRect().top)));
  assert.equal(new Set(tops).size, 1, `${tops}`);
}));

test('a computer that claims a good graphics card but draws far too slowly gets the posters, and the next page starts with them', () => visit('/', { viewport: { width: 1366, height: 768 }, prepare: (page) => page.addInitScript(() => {
  const P = WebGL2RenderingContext.prototype, get = P.getParameter; P.getParameter = function (k) { return k === 37446 ? 'Test GPU 9000X' : get.call(this, k); };
  const draw = P.drawElements; P.drawElements = function (...a) { const t = performance.now(); while (performance.now() - t < 6); return draw.apply(this, a); };   // slow on any machine
}) }, async (page) => {
  assert.ok(await page.evaluate(() => document.documentElement.classList.contains('live')), 'it starts in 3D');
  await page.waitForFunction(() => !document.documentElement.classList.contains('live'), null, { timeout: 40000 });
  await page.reload(); assert.equal(await page.evaluate(() => document.documentElement.classList.contains('live')), false);
}));

test('a device that turns out too slow gets the posters, and again on the next visit without the 3D', async () => {
  // This browser draws in software; with the name hidden that is only found out while the 3D runs. Large, so that it is slow everywhere.
  const prepare = (page) => page.addInitScript(() => { WebGL2RenderingContext.prototype.getParameter = new Proxy(WebGL2RenderingContext.prototype.getParameter, { apply: (f, gl, [k]) => (k === 0x9246 ? 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11)' : Reflect.apply(f, gl, [k])) }); });
  await visit('/', { prepare, viewport: { width: 2400, height: 1500 }, deviceScaleFactor: 2 }, async (page, got) => {
    await has(page, 'plain'); assert.ok(Number(await page.evaluate(() => localStorage.getItem('nk-slow'))) > 0);
    got.length = 0; await page.reload({ waitUntil: 'load' }); await has(page, 'plain'); assert.deepEqual(got.filter((g) => heavy.includes(g)), []);
  });
});

test('late frames: lower, then the plain page; a good device and a pause change nothing', () => {
  // seconds of frames of `ms`, from a fresh start; the first verdicts given
  const run = (ms, floor, sec = 12) => { const p = new Pace(), said = []; for (let t = 0; t < sec * 1000; t += ms) { const v = p.frame(ms, floor); if (v) said.push(v); } return said; };
  assert.deepEqual(run(16.7, false), []); assert.deepEqual(run(33.4, true), [], 'a browser that holds pages at 30'); assert.equal(run(33.4, false)[0], 'lower');
  assert.equal(run(90, false)[0], 'lowest'); assert.equal(run(90, true)[0], 'stop'); assert.equal(run(1800, true, 30)[0], 'stop');
  const p = new Pace(); for (let i = 0; i < 200; i++) p.frame(16.7, true); assert.equal(p.frame(60000, true), null);
});

const SLUGS = ['prompt-patterns', 'mcp-server-starter', 'guard-hooks', 'ops-skills', 'ci-runner', 'agent-crew'];
/** The home page with its 3D, settled at once; drawn coarsely, because it is drawn in software here. */
const story = (width, height, use, query = '?3d&still&debug') => visit(`/${query}`, { viewport: { width, height }, deviceScaleFactor: 0.4 }, async (page) => { await has(page, 'ready'); await page.evaluate(() => document.fonts.ready); await use(page); });

for (const [w, h] of [[1366, 600], [1280, 720], [844, 390], [768, 800], [640, 400], [390, 700], [360, 640], [320, 568]]) test(`3D at ${w} x ${h}: no panel reaches the header, and on a narrow screen no part is behind its panel`, () => story(w, h, async (page) => {
  const bad = await page.evaluate(async () => {
    const out = [], secs = [...document.querySelectorAll('[data-beat]')], head = Math.max(...[...document.querySelectorAll('.top a, .top button')].map((e) => e.getBoundingClientRect().bottom)) - 10, top = (i) => secs[i].querySelector('.panel').getBoundingClientRect().top;   // 10: the links are taller than their words
    secs.forEach((s, i) => { if (i && top(i) < head) out.push(`${s.id || 'end'} starts at ${Math.round(top(i))}, the header ends at ${Math.round(head)}`); });
    if (innerWidth > 859 || (innerHeight <= 520 && innerWidth >= 560)) return out;
    for (let i = 1; i <= 6; i++) {
      scrollTo(0, secs[i].offsetTop + (secs[i].offsetHeight - innerHeight) * 0.35); const { stage, st } = globalThis.tk, half = ['ops-skills', 'guard-hooks', 'ci-runner'].includes(secs[i].id) ? 1.4 : 1.15;
      let low = 0; for (let n = 0; n < 40; n++) { await new Promise((r) => setTimeout(r, 50)); const was = low; low = innerHeight * (0.5 - (st[i - 1].p.y - half * st[i - 1].s) / stage.view.h); if (n > 4 && Math.abs(was - low) < 0.2) break; }
      if (low > top(i) + 2) out.push(`${secs[i].id} reaches ${Math.round(low)}, its panel starts at ${Math.round(top(i))}`);
    }
    return out;
  });
  assert.deepEqual(bad, []);
}));

test('with the 3D a screen reader finds the title and every kit, wherever the page stands', () => story(800, 500, async (page) => {
  await page.evaluate(() => scrollTo(0, document.querySelector('.beat--end').offsetTop)); await page.waitForFunction(() => document.documentElement.dataset.now === '7');
  const names = await page.getByRole('heading').allTextContents();
  for (const n of ['nithees.kits', 'Prompt patterns', 'MCP starter', 'Guard hooks', 'Ops skills', 'CI runner', 'Agent crew', 'All kits']) assert.ok(names.includes(n), `${n} is missing from ${names}`);
  assert.equal(await page.getByRole('link', { name: 'Install it' }).count(), 6);
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.panel:not(.on) :is(.ln > span, .line, .proof, .go)')].filter((e) => getComputedStyle(e).opacity !== '0' && !e.getAnimations().length).length), 0, 'what is not up is not seen');
}));

test('with the 3D the Tab key goes through the kits, and a dot at the side takes the focus along', () => story(1000, 600, async (page) => {
  const at = () => page.evaluate(() => [document.activeElement.closest('[data-beat]')?.id, document.activeElement.textContent.trim()]), up = (i) => page.waitForFunction((n) => document.documentElement.dataset.now === String(n), i, { timeout: 15000 });
  await page.locator('.beat--hero .btn').focus(); await page.keyboard.press('Tab'); assert.deepEqual(await at(), ['prompt-patterns', 'Install it']); await up(1);
  await page.locator('.ticks a').nth(3).focus(); await page.keyboard.press('Enter'); assert.deepEqual(await at(), ['guard-hooks', 'Guard hooks']); await up(3);
  await page.keyboard.press('Tab'); assert.deepEqual(await at(), ['guard-hooks', 'Install it']);
}));

test('the picture of the frame is whole: nothing touches its edges', () => visit('/', { reducedMotion: 'reduce' }, async (page) => {
  const touched = await page.evaluate(async () => {
    const img = new Image(); img.src = '/shots/frame.webp'; await img.decode(); const c = document.createElement('canvas'), w = (c.width = img.naturalWidth), h = (c.height = img.naturalHeight), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return Object.entries({ top: [0, 0, w, 1], bottom: [0, h - 1, w, 1], left: [0, 0, 1, h], right: [w - 1, 0, 1, h] }).filter(([, r]) => g.getImageData(...r).data.some((v, i) => i % 4 === 3 && v > 8)).map(([k]) => k);
  });
  assert.deepEqual(touched, []);
}));

test('the last letter of the big title is not cut', () => visit('/', { reducedMotion: 'reduce' }, async (page) => {
  for (const width of [390, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(150);
    const spare = await page.evaluate(() => { const ln = document.querySelector('h1 .ln'), r = document.createRange(); r.selectNodeContents(ln); return (ln.getBoundingClientRect().right - r.getClientRects()[r.getClientRects().length - 1].right) / parseFloat(getComputedStyle(ln).fontSize); });
    assert.ok(spare > 0.065, `at ${width} only ${spare.toFixed(3)} em are left for the letter, which stands out by 0.065`);
  }
}));

test('a kit page without JavaScript has no dead Copy button', () => visit('/kits/guard-hooks', { javaScriptEnabled: false }, async (page) => {
  assert.equal(await page.locator('[data-copy]:visible').count(), 0); assert.ok(await page.getByText('python3 .claude/hooks/test_guard_hooks.py').first().isVisible());
}));

test('on a kit page the words are never on the picture, and the 3D is not stretched', async () => {
  const sizes = [[320, 568], [390, 700], [390, 844], [640, 400], [844, 390], [1280, 600]];
  for (const slug of SLUGS) await visit(`/kits/${slug}`, { reducedMotion: 'reduce' }, async (page) => { for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height }); await page.waitForTimeout(100);
    // The picture is square with room round the part, so its inner part counts.
    const over = await page.evaluate(() => { const p = document.querySelector('.khero .shot').getBoundingClientRect(), l = p.left + p.width * 0.2, r = p.right - p.width * 0.2, t = p.top + p.height * 0.06, b = p.bottom - p.height * 0.06; return [...document.querySelectorAll('.khero__t :is(h1, p.line, a)')].filter((e) => { const q = document.createRange(); q.selectNodeContents(e); return [...q.getClientRects()].some((c) => c.right > l && c.left < r && c.bottom > t && c.top + c.height * 0.15 < b); }).map((e) => e.textContent); });
    assert.deepEqual(over, [], `${slug} at ${width} x ${height}`);
  } });
  await visit('/kits/guard-hooks?3d', { ...small }, async (page) => { await has(page, 'live'); const c = await page.evaluate(() => { const e = document.querySelector('#part'); return e.width / e.height / (e.clientWidth / e.clientHeight); }); assert.ok(Math.abs(c - 1) < 0.02, `stretched by ${c}`); });
});

test('the header keeps the rule of all four sites: full name and places on the left from 701 px, short name and places on the right below', () => visit('/', { reducedMotion: 'reduce' }, async (page) => {
  const look = async (width) => { await page.setViewportSize({ width, height: 800 }); await page.waitForTimeout(150); return page.evaluate(() => { const m = document.querySelector('.mark').getBoundingClientRect(), p = document.querySelector('.places').getBoundingClientRect(); return { full: document.querySelector('.mark span').offsetWidth > 0, gap: p.left - m.right, right: innerWidth - p.right, under: p.top > m.top + 10 }; }); };
  for (const w of [701, 768, 844, 1280]) { const l = await look(w); assert.ok(l.full && l.gap < 46 && !l.under, `${w}: ${JSON.stringify(l)}`); }
  for (const w of [320, 390, 700]) { const l = await look(w); assert.ok(!l.full && l.right < 29 && !l.under, `${w}: ${JSON.stringify(l)}`); }
  assert.ok((await look(319)).under);
}));

test('the zips hold the kits and nothing that a test run left behind', () => {
  for (const slug of SLUGS) assert.deepEqual(Object.keys(unzipSync(fs.readFileSync(path.join(dist, 'download', `${slug}.zip`)))).filter((f) => /__pycache__|\.pytest_cache|\.pyc$|\.DS_Store/.test(f)), [], slug);
});
