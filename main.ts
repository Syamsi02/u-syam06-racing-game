// Ember Ridge GP — entrypoint (program/v1).
// Copies game/ and screenshots/ into the output directory and writes
// /output/dossier.json with buildDossier from the kit's vendor library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// Resolve from this file's location, not the working directory: the
// grader may run the entrypoint from elsewhere, and process.cwd() then
// points at a directory with no game/ or screenshots/ in it.
const root = dirname(fileURLToPath(import.meta.url));

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(`${outDir}/dossier.json`, dossier);
console.log(`dossier.json written (${dossier.length} bytes)`);
