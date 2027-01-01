// One zip per kit in public/download/, made from content/kits/<slug>/files (dotfolders included).
import { zipSync } from 'fflate';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = 'content/kits', OUT = 'public/download';
mkdirSync(OUT, { recursive: true });
// What Python and the Mac leave behind on a computer where the tests ran is not part of a kit.
const LEFT = /^(__pycache__|\.pytest_cache|\.DS_Store)$|\.pyc$/;
const walk = (d) => readdirSync(d).filter((f) => !LEFT.test(f)).flatMap((f) => { const p = path.join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const license = readFileSync('content/LICENSE');
for (const slug of readdirSync(ROOT)) {
  const base = path.join(ROOT, slug, 'files'), files = { [`${slug}/LICENSE`]: license };
  for (const f of walk(base).sort()) {
    // Scripts keep their right to run (unix mode in the zip's attributes).
    const run = /\.(sh|py)$/.test(f);
    files[`${slug}/${path.relative(base, f).replaceAll('\\', '/')}`] = [readFileSync(f), { os: 3, attrs: (run ? 0o100755 : 0o100644) << 16 }];
  }
  // A fixed date, so the same files always make the same zip.
  const zip = zipSync(files, { level: 9, mtime: new Date('2026-12-30T00:00:00Z') });
  writeFileSync(path.join(OUT, `${slug}.zip`), zip);
  console.log(`${slug}.zip ${(zip.length / 1024).toFixed(1)} KB, ${Object.keys(files).length} files`);
}
