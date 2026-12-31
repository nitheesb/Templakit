// Reads content/kits at build time: the text from kit.json, the files as they are.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { LOOKS } from './looks';
import proofs from './proof.json';
export interface Proof { lead: string; rows: { a: string; b: string; ok: boolean }[] }
export interface Kit { slug: string; title: string; kind: string; line: string; why: string; install: { text: string; code?: string }[]; needs: string[]; files: { path: string; note: string }[] }
const dir = path.resolve(process.env.KITS_DIR ?? 'content/kits');
export const kits = LOOKS.map((look) => {
  const kit = JSON.parse(readFileSync(path.join(dir, look.slug, 'kit.json'), 'utf8')) as Kit;
  return { ...kit, look, files: kit.files.map((f) => ({ ...f, code: readFileSync(path.join(dir, look.slug, 'files', f.path), 'utf8') })), zip: `/download/${look.slug}.zip`, proof: (proofs as Record<string, Proof>)[look.slug]! };
});
export type FullKit = (typeof kits)[number];
export const langOf = (p: string) => (({ md: 'markdown', json: 'json', py: 'python', yml: 'yaml', yaml: 'yaml', sh: 'bash', txt: 'text', toml: 'toml' }) as const)[p.split('.').pop() as 'md'] ?? 'text';
