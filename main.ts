// Ember Ridge GP — entrypoint (program/v1).
// Copies game/ and screenshots/ into the output directory and writes
// /output/dossier.json with buildDossier from the kit's vendor library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { buildDossier } from './vendor/makefun-game.ts';

const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const root = process.cwd();

mkdirSync(outDir, { recursive: true });
cpSync(`${root}/game`, `${outDir}/game`, { recursive: true });
cpSync(`${root}/screenshots`, `${outDir}/screenshots`, { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(`${outDir}/dossier.json`, dossier);
console.log(`dossier.json written (${dossier.length} bytes)`);
