#!/usr/bin/env node
// Downloads the original C64 ROM images into roms/ for local, personal use (ADR-0007).
// Source: the VICE emulator's data files, via the VICE-Team GitHub mirror of its SVN repository.
// Every file is checked against the SHA-1 listed in roms/README.md (same as MAME's c64 driver).
// The ROMs are copyrighted: roms/ is gitignored, never commit them.
//
// Usage: node scripts/fetch-roms.mjs [--force]
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = 'https://raw.githubusercontent.com/VICE-Team/svn-mirror/main/vice/data/C64/';
export const ROMS = [
  { file: 'kernal-901227-03.bin', size: 8192, sha1: '1d503e56df85a62fee696e7618dc5b4e781df1bb' },
  { file: 'basic-901226-01.bin', size: 8192, sha1: '79015323128650c742a3694c9429aa91f355905e' },
  { file: 'chargen-901225-01.bin', size: 4096, sha1: 'adc7c31e18c7c7413d54802ef2f4193da14711aa' },
];

const dir = fileURLToPath(new URL('../roms/', import.meta.url));
const force = process.argv.includes('--force');
const sha1 = (buf) => createHash('sha1').update(buf).digest('hex');

mkdirSync(dir, { recursive: true });
let failed = false;
for (const rom of ROMS) {
  const path = dir + rom.file;
  if (!force && existsSync(path) && sha1(readFileSync(path)) === rom.sha1) {
    console.log(`ok       ${rom.file} (already present)`);
    continue;
  }
  const res = await fetch(BASE + rom.file);
  if (!res.ok) {
    console.error(`FAILED   ${rom.file}: HTTP ${res.status}`);
    failed = true;
    continue;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const hash = sha1(buf);
  if (buf.length !== rom.size || hash !== rom.sha1) {
    console.error(
      `FAILED   ${rom.file}: got ${buf.length} bytes, sha1 ${hash}; expected ${rom.size} bytes, sha1 ${rom.sha1}`,
    );
    failed = true;
    continue;
  }
  writeFileSync(path, buf);
  console.log(`fetched  ${rom.file}`);
}
process.exit(failed ? 1 : 0);
