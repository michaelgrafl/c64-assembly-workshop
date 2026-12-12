// Loading the ROMs over HTTP (browser and worker). The files are served from roms/ by the Vite
// plugin in vite-plugin-roms.ts, in dev and in the build, and never committed (ADR-0007).
import type { Roms } from '../emulator';

/** File names in roms/ (the same as ROM_FILES in src/emulator/roms-node.ts, checked by a test). */
export const ROM_URL_FILES = {
  kernal: 'kernal-901227-03.bin',
  basic: 'basic-901226-01.bin',
  chargen: 'chargen-901225-01.bin',
} as const;

export const MISSING_ROMS_HELP =
  'The C64 ROM images are missing. Run "npm run fetch-roms" once, then restart the dev server ' +
  'or rebuild (see roms/README.md).';

/** Fetch the three ROMs from `base` (a URL ending in '/'). */
export async function fetchRoms(base: string, fetchFn: typeof fetch = fetch): Promise<Roms> {
  const get = async (file: string) => {
    const url = new URL(file, base);
    let res: Response;
    try {
      res = await fetchFn(url);
    } catch (e) {
      throw new Error(`could not load ${url.href}: ${(e as Error).message}. ${MISSING_ROMS_HELP}`, {
        cause: e,
      });
    }
    if (!res.ok)
      throw new Error(`could not load ${url.href} (HTTP ${res.status}). ${MISSING_ROMS_HELP}`);
    return new Uint8Array(await res.arrayBuffer());
  };
  const [kernal, basic, chargen] = await Promise.all([
    get(ROM_URL_FILES.kernal),
    get(ROM_URL_FILES.basic),
    get(ROM_URL_FILES.chargen),
  ]);
  return { kernal, basic, chargen };
}
