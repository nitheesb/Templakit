# nithees.kits

[![CI](https://github.com/nitheesb/Templakit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/nitheesb/Templakit/actions/workflows/ci.yml)

Six free kits for Claude Code, live at https://kits.nithees.cv. Useful tools, and hooks that stop common destructive commands.

A personal project by [Nithees Balaji Mohan](https://nithees.cv), built with Claude Code. The [project page](https://nithees.cv/projects/claude-kits) explains the decisions, the tests and what is missing.

## How it works

The checks run outside the model, so a prompt cannot switch them off. They catch known patterns, not every way to do damage.

```mermaid
flowchart LR
  C[Claude Code] -->|wants to run a command| H{Hook, plain Python}
  H -->|allowed| S[Shell or kubectl]
  H -->|refused, with the reason| C
  C -->|MCP over stdio| M[Read-only MCP server]
  M --> E[Endpoint and certificate check]
  M --> L[End of a log, by name from a fixed list]
```

A pattern-matching hook stops accidents. It does not stop somebody who wants to get round it, so keep real permissions narrow as well.

## Run the tests

You need Python 3 and Node 22. These are the commands CI runs.

```bash
# Hooks: 120 tool calls that must be refused, 70 that must pass
python3 content/kits/guard-hooks/files/.claude/hooks/test_guard_hooks.py

# The Kubernetes agent's read-only rule: 23 commands refused, 13 allowed
python3 content/kits/agent-crew/files/.claude/hooks/test_kubectl_readonly.py

# MCP server
pip install -r content/kits/mcp-server-starter/files/mcp-server/requirements.txt
python3 -m pytest content/kits/mcp-server-starter/files/mcp-server
```

## Run the site

```bash
npm ci
npm run dev       # local copy
npm run check     # types
npm run build     # makes the zips, then dist/
CHROME=/path/to/chrome npm run test:browser   # the built site in a browser; without CHROME, the installed Chrome
```

## Where things are

```mermaid
flowchart LR
  K[content/kits] -->|scripts/zip.mjs| Z[Zip files]
  K --> P[Pages, Astro]
  G[src/gl, three.js] --> P
  Z --> D[Static site on Vercel]
  P --> D
```

- `content/kits/<slug>/`: `kit.json` (the page's text) and `files/` (the kit as people get it). The page and the zip come from the same files.
- `src/data/proof.json`: what each kit answers, shown on its poster. `python3 scripts/proof.py` runs the hooks and the MCP server and writes it; `--check` compares.
- `src/data/looks.ts`: colours and robot part of each kit, in scroll order.
- `src/gl/`: `parts.ts` (the shapes, all code), `stage.ts` (renderer, light), `home.ts` (the story), `kit.ts` (a kit's page).
- Without WebGL 2, with software drawing, reduced motion or no JavaScript, the page is plain posters with still pictures (`public/shots`). `scripts/shots.mjs` redraws them and the share pictures.
- Header: the same rule on all four sites. From 701 px the full name with the places beside it; up to 700 px the short name with the places on the right; under 320 px the places go under the name.
- `?3d` forces the 3D, `?still` settles it at once (for the pictures).

## Licence

The kits are MIT licensed (`content/LICENSE`). Not made or endorsed by Anthropic. The old template shop is in this repository's history before the "Agent kits" commit.
