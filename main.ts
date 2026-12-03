// main.ts — hands One Letter Lies in to make.fun (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop browser
// loads offline (game/index.html plus its ES modules, no library, no network).
// This program copies game/ and screenshots/ beside it to /output and writes
// /output/dossier.json with the vendored make.fun library, exactly as the gate
// rebuilds it. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate scorer's caps for this bounty. Only text_max_bytes shapes the dossier
// bytes; the rest refuse an entry the scorer would refuse anyway, so a local run
// names the problem before submission instead of after it.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const line of localRefusalHints(out)) console.error(`  ${line}`);
  process.exitCode = 1;
}

/** Plain-language hints for the refusals buildDossier is most likely to raise here. */
function localRefusalHints(dir: string): string[] {
  const hints: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.'));
    if (shots.length < 3 || shots.length > 4) {
      hints.push(`screenshots/ holds ${shots.length} files; the gate wants 3 or 4`);
    }
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > 262144) hints.push(`screenshots/${name} is ${size} bytes; the cap is 262144`);
      if (!/\.(png|jpe?g)$/i.test(name)) hints.push(`screenshots/${name} is not a PNG or JPEG name`);
    }
  } else {
    hints.push('screenshots/ is missing');
  }
  const indexPath = join(dir, 'game', 'index.html');
  if (!existsSync(indexPath)) hints.push('game/index.html is missing');
  else if (lstatSync(indexPath).size > 1048576) hints.push('game/index.html is over the 1 MiB cap');
  return hints;
}
