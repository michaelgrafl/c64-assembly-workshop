// Serves the C64 ROM images from roms/ to the browser app without committing them (ADR-0007).
// - dev (`vite`) and preview: GET <base>roms/<file> reads roms/<file> from disk.
// - build: the files present in roms/ are copied to dist/roms/. dist/ is gitignored; a build that
//   contains the ROMs is for the owner's own machine and must not be published.
// Missing files are not an error here: the app explains how to fetch them (src/runtime/roms.ts).
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';
import { ROM_FILES } from './src/emulator/roms-node.ts';

const ROM_DIR = fileURLToPath(new URL('./roms/', import.meta.url));
const FILES = new Set<string>(Object.values(ROM_FILES));

export function romsPlugin(dir: string = ROM_DIR): Plugin {
  const middleware = (
    req: { url?: string },
    res: {
      statusCode: number;
      setHeader(k: string, v: string): void;
      end(body?: Uint8Array | string): void;
    },
    next: () => void,
  ) => {
    const match = /\/roms\/([^/?#]+)(?:[?#].*)?$/.exec(req.url ?? '');
    if (!match || !FILES.has(match[1]!)) return next();
    const path = dir + match[1];
    if (!existsSync(path)) {
      res.statusCode = 404;
      res.end(`${match[1]} is missing from roms/. Run "npm run fetch-roms".`);
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.end(readFileSync(path));
  };
  return {
    name: 'c64-roms',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
    generateBundle() {
      const missing: string[] = [];
      for (const file of FILES) {
        const path = dir + file;
        if (existsSync(path)) {
          this.emitFile({ type: 'asset', fileName: `roms/${file}`, source: readFileSync(path) });
        } else missing.push(file);
      }
      if (missing.length) {
        this.warn(
          `C64 ROMs missing from roms/ (${missing.join(', ')}): the built app will ask for them. ` +
            'Run "npm run fetch-roms" and build again.',
        );
      }
    },
  };
}
