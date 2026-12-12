// Node-only helper: load the ROM images from roms/ (ADR-0007). Not for browser code.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { Roms } from './machine';

export const ROM_FILES = {
  kernal: 'kernal-901227-03.bin',
  basic: 'basic-901226-01.bin',
  chargen: 'chargen-901225-01.bin',
} as const;

const DEFAULT_DIR = fileURLToPath(new URL('../../roms/', import.meta.url));

/** Read the three ROMs, or throw an error that says how to get them. */
export async function loadRoms(dir: string = DEFAULT_DIR): Promise<Roms> {
  const read = async (file: string) => {
    try {
      return new Uint8Array(await readFile(`${dir}/${file}`));
    } catch {
      throw new Error(
        `C64 ROM ${file} is missing from ${dir}. Run "node scripts/fetch-roms.mjs" (see roms/README.md, ADR-0007).`,
      );
    }
  };
  return {
    kernal: await read(ROM_FILES.kernal),
    basic: await read(ROM_FILES.basic),
    chargen: await read(ROM_FILES.chargen),
  };
}
