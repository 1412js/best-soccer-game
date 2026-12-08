#!/usr/bin/env node
// Hands in the soccer game in game/.
//
// The entry is game/: one self-contained index.html — the whole playable game — plus screenshots/,
// the renders of it. This program copies both into the output directory ($MAKEFUN_OUTPUT_DIR, or
// /output when unset) and writes output/dossier.json with buildDossier from vendor/makefun-game.ts,
// under the gate's caps: 160 KiB of source text, at most 4 screenshots of 256 KiB each, at most 993
// game files and directories of 48 MiB, and paths of 1000 bytes.
//
// Node 22, the standard library only, no build step: `node main.ts`. When buildDossier refuses the
// tree with a DossierError, the program prints every cap violation it can find in the copied game/
// and screenshots/ and exits 1.

import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Dirent, Stats } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
} from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

// The gate's caps, as gate.json names them.
const TEXT_MAX_BYTES = 163840;
const SCREENSHOT_MAX = Math.min(4, DOSSIER_MAX_IMAGES);
const SCREENSHOT_MAX_BYTES = 262144;
const GAME_MAX_FILES = 993;
const GAME_MAX_BYTES = 50331648;
const GAME_PATH_CAP_BYTES = 1000;
const PATH_MAX_BYTES = Math.min(GAME_PATH_CAP_BYTES, GAME_PATH_MAX_BYTES);

const CAPS: DossierCaps = {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: { max: SCREENSHOT_MAX, max_bytes: SCREENSHOT_MAX_BYTES },
  game_max_files: GAME_MAX_FILES,
  game_max_bytes: GAME_MAX_BYTES,
  game_path_max_bytes: GAME_PATH_CAP_BYTES,
};

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

const statOf = (path: string): Stats | null => {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
};

const opensWith = (bytes: Buffer, magic: readonly number[]): boolean => magic.every((b, i) => bytes[i] === b);

/** What game/ holds, walked the way readGameTree counts it: every file and directory, game/ itself aside. */
interface Walked {
  files: { path: string; bytes: number }[];
  paths: string[];
  count: number;
  totalBytes: number;
  problems: string[];
}

/** game/'s files, entry count and bytes, with what cannot be read or is not a plain file; null when game/ is no directory. */
function walkGame(gameDir: string): Walked | null {
  const root = statOf(gameDir);
  if (root === null || !root.isDirectory()) return null;
  const files: { path: string; bytes: number }[] = [];
  const paths: string[] = [];
  const problems: string[] = [];
  const stack: string[] = [''];
  let count = 0;
  let totalBytes = 0;
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let entries: Dirent[];
    try {
      entries = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch (err) {
      problems.push(`game/${rel === '' ? '' : `${rel}/`}: cannot be read (${(err as Error).message})`);
      continue;
    }
    for (const entry of entries) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      count++;
      paths.push(path);
      const stat = statOf(join(gameDir, path));
      if (stat === null) {
        problems.push(`game/${path}: cannot be read`);
      } else if (stat.isDirectory()) {
        stack.push(path);
      } else if (stat.isFile()) {
        totalBytes += stat.size;
        files.push({ path, bytes: stat.size });
      } else {
        problems.push(`game/${path}: a symbolic link or special file`);
      }
    }
  }
  return { files, paths, count, totalBytes, problems };
}

/** Every cap violation and other refusal the copied tree holds, checked the way buildDossier checks it. */
function inspect(out: string): string[] {
  const problems: string[] = [];

  const gameDir = join(out, 'game');
  const tree = walkGame(gameDir);
  if (tree === null) {
    problems.push('game/: missing or not a directory (the game is a directory of static files)');
  } else {
    problems.push(...tree.problems);
    if (tree.count > GAME_MAX_FILES) {
      problems.push(`game/: ${tree.count} files and directories, over the ${GAME_MAX_FILES} allowed (game_max_files)`);
    }
    if (tree.totalBytes > GAME_MAX_BYTES) {
      problems.push(`game/: ${tree.totalBytes} bytes, over the ${GAME_MAX_BYTES} allowed (game_max_bytes)`);
    }
    for (const path of tree.paths) {
      const bytes = Buffer.byteLength(path, 'utf8');
      if (bytes > PATH_MAX_BYTES) {
        problems.push(`game/${path}: a path of ${bytes} bytes, over the ${PATH_MAX_BYTES} allowed (game_path_max_bytes)`);
      }
    }
    const index = tree.files.find((file) => file.path === 'index.html');
    if (index === undefined) {
      problems.push("game/index.html: missing or not a file (the game's page)");
    } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      problems.push(`game/index.html: ${index.bytes} bytes, over the ${INDEX_HTML_MAX_BYTES} a page may be`);
    }
  }

  const shotsDir = join(out, 'screenshots');
  const shotsStat = statOf(shotsDir);
  if (shotsStat === null || !shotsStat.isDirectory()) {
    problems.push('screenshots/: missing or not a directory');
  } else {
    const names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();
    if (names.length === 0) problems.push('screenshots/: holds no image (the first by name is the cover)');
    if (names.length > SCREENSHOT_MAX) {
      problems.push(`screenshots/: ${names.length} images, over the ${SCREENSHOT_MAX} allowed (screenshots.max)`);
    }
    for (const name of names) {
      const stat = statOf(join(shotsDir, name));
      if (stat === null) {
        problems.push(`screenshots/${name}: cannot be read`);
        continue;
      }
      if (stat.size > SCREENSHOT_MAX_BYTES) {
        problems.push(`screenshots/${name}: ${stat.size} bytes, over the ${SCREENSHOT_MAX_BYTES} allowed (screenshots.max_bytes)`);
      }
      let bytes: Buffer;
      try {
        bytes = readFileSync(join(shotsDir, name));
      } catch {
        problems.push(`screenshots/${name}: cannot be read`);
        continue;
      }
      if (!opensWith(bytes, PNG_MAGIC) && !opensWith(bytes, JPEG_MAGIC)) {
        problems.push(`screenshots/${name}: neither a PNG nor a JPEG`);
      }
    }
  }

  const dossier = join(out, 'dossier.json');
  const dossierStat = statOf(dossier);
  if (dossierStat !== null && dossierStat.isFile() && dossierStat.size > DOSSIER_MAX_BYTES) {
    problems.push(`dossier.json: ${dossierStat.size} bytes, over the ${DOSSIER_MAX_BYTES} one holds`);
  }

  return problems;
}

/** The refusal report: the error, the caps it was held to, and every violation in the copied tree. */
function refuse(out: string, err: DossierError): void {
  const problems = inspect(out);
  const lines = [
    'Hand-in refused: buildDossier wrote no dossier.',
    `  ${err.message}`,
    err.limit === null ? '  refused for its input, not a cap' : `  refused by the cap: ${err.limit}`,
    '',
    `Caps: text ${TEXT_MAX_BYTES} B; screenshots ${SCREENSHOT_MAX} x ${SCREENSHOT_MAX_BYTES} B; ` +
      `game ${GAME_MAX_FILES} entries, ${GAME_MAX_BYTES} B, paths ${PATH_MAX_BYTES} B; ` +
      `dossier ${DOSSIER_MAX_BYTES} B and ${DOSSIER_MAX_IMAGES} images at most.`,
    '',
  ];
  if (problems.length === 0) {
    lines.push('No cap violation in the copied game/ and screenshots/ (the refusal is not a cap overflow).');
  } else {
    lines.push(`Problems found (${problems.length}):`);
    for (const problem of problems) lines.push(`  - ${problem}`);
  }
  console.error(lines.join('\n'));
}

/** Copy src over dest, replacing whatever dest held. */
function copyTree(src: string, dest: string): void {
  rmSync(dest, { recursive: true, force: true });
  cpSync(src, dest, { recursive: true });
}

/** How many screenshots the copied tree holds (a file, not a dotfile). */
function countScreenshots(dir: string): number {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && !entry.name.startsWith('.')).length;
  } catch {
    return 0;
  }
}

function main(): void {
  const here = import.meta.dirname;
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  if (resolve(out) === resolve(here)) {
    console.error(`Hand-in refused: the output directory ${out} is this program's own directory.`);
    process.exitCode = 1;
    return;
  }

  const gameSrc = join(here, 'game');
  const shotsSrc = join(here, 'screenshots');
  if (!existsSync(gameSrc)) {
    console.error('Hand-in refused: game/ is missing (the game is game/index.html plus its files).');
    process.exitCode = 1;
    return;
  }
  if (!existsSync(shotsSrc)) {
    console.error('Hand-in refused: screenshots/ is missing (the renders, the first by name the cover).');
    process.exitCode = 1;
    return;
  }

  mkdirSync(out, { recursive: true });
  copyTree(gameSrc, join(out, 'game'));
  copyTree(shotsSrc, join(out, 'screenshots'));

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(out, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      refuse(out, err);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  writeFileSync(join(out, 'dossier.json'), dossier);

  const tree = walkGame(join(out, 'game'));
  console.log('Handed in Comets vs Rockets (5v5 soccer).');
  console.log(`  output: ${out}`);
  if (tree !== null) console.log(`  game/: ${tree.count} files and directories, ${tree.totalBytes} bytes`);
  console.log(`  screenshots/: ${countScreenshots(join(out, 'screenshots'))} images`);
  console.log(`  dossier.json: ${dossier.length} bytes`);
}

main();
