# nithees.kits

Free kits for Claude Code and agents, live at https://templakit.vercel.app. Built with Astro and three.js.

Each kit is a part on a plastic frame. Scrolling snaps the parts off, one colour each, and puts them together into a robot.

- `content/kits/<slug>/`: `kit.json` (the page's text) and `files/` (the kit as people get it). `scripts/zip.mjs` makes the zips at build time.
- `src/data/looks.ts`: colours, giant word and robot part of each kit, in scroll order.
- `src/gl/`: `parts.ts` (the shapes, all code), `stage.ts` (renderer, light), `home.ts` (the story), `kit.ts` (a kit's page).
- Without WebGL 2, with software drawing, reduced motion or no JavaScript, the page is plain posters with still pictures (`public/shots`). `scripts/shots.mjs` redraws them and the share pictures.
- `?3d` forces the 3D, `?still` settles it at once (for the pictures).

```bash
npm ci
npm run dev
npm run build     # zips, then dist/
npm run check
```

The kits are MIT licensed (`content/LICENSE`). Not made or endorsed by Anthropic. The old template shop is in this repository's history before the "Agent kits" commit.
