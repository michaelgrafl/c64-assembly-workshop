/// <reference types="node" />
// Cross-checks the assembler against the real 64tass (ADR-0006, docs/assembler.md):
// - every program in ACCEPTED must assemble here without errors and give the same .prg, byte for
//   byte, as `64tass -a`;
// - every construct in REJECTED must be rejected here, and 64tass must do what the corpus says it
//   does with it (that keeps our messages and docs honest about 64tass).
//
// 64tass is looked for in .toolchain/64tass/bin/ (built by `sh scripts/build-64tass.sh`), then on
// the PATH. Without it the 64tass comparisons are skipped with a message saying how to build it.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, test } from 'vitest';
import { assemble } from './index.js';
import { ACCEPTED, REJECTED, type TassOutcome } from './tass64.corpus.js';

/** The 64tass release the corpus was checked against (scripts/build-64tass.sh builds it). */
const TESTED_VERSION = '1.60.3243';
/** Flags as documented in docs/assembler.md. */
const FLAGS = ['-a', '--quiet', '--no-caret-diag'];

const LOCAL = fileURLToPath(new URL('../../.toolchain/64tass/bin/64tass', import.meta.url));

function findTass(): { bin: string; version: string } | null {
  for (const bin of [LOCAL, '64tass']) {
    if (bin === LOCAL && !existsSync(bin)) continue;
    const probe = spawnSync(bin, ['--version'], { encoding: 'utf8' });
    if (!probe.error && probe.status === 0) return { bin, version: probe.stdout.trim() };
  }
  return null;
}

const tass = findTass();
const SKIP_MESSAGE =
  '64tass not found (looked in .toolchain/64tass/bin/ and on the PATH): skipping the cross-check ' +
  'against 64tass. Build it with `sh scripts/build-64tass.sh`.';
const skipped = (title: string): string =>
  tass ? title : `${title} (skipped: 64tass not found, see scripts/build-64tass.sh)`;

interface TassRun {
  ok: boolean;
  /** The whole .prg: load address, then the bytes. */
  prg: number[];
  /** The bytes after the load address. */
  bytes: number[];
  messages: string;
}

const workDir = mkdtempSync(join(tmpdir(), 'asm-xcheck-'));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));
let runNo = 0;

function runTass(files: Record<string, string>): TassRun {
  if (!tass) throw new Error(SKIP_MESSAGE);
  const dir = join(workDir, String(runNo++));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const out = join(dir, 'out.prg');
  const run = spawnSync(tass.bin, [...FLAGS, join(dir, 'main.asm'), '-o', out], {
    encoding: 'utf8',
  });
  const messages = (run.stderr + run.stdout).replaceAll(dir + '/', '');
  const ok = run.status === 0 && existsSync(out);
  const prg = ok ? Array.from(readFileSync(out)) : [];
  return { ok, prg, bytes: prg.slice(2), messages };
}

const hex = (bytes: ArrayLike<number>): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(' ');

describe('cross-check corpus', () => {
  test('the corpus covers every opcode', () => {
    // Our own assembly of the opcode programs must use all 151 opcodes.
    const used = new Set<number>();
    for (const c of ACCEPTED.filter((c) => c.name.startsWith('opcodes:'))) {
      const r = assemble(c.files, 'main.asm');
      for (const l of r.listing)
        if (l.mnemonic && l.bytes.length > 0) used.add(l.bytes[0] as number);
    }
    expect(used.size).toBe(151);
    if (!tass) console.warn(SKIP_MESSAGE);
  });

  test.skipIf(!tass)(skipped(`64tass is the version the corpus was checked with`), () => {
    if (!tass?.version.includes(TESTED_VERSION))
      console.warn(`64tass ${tass?.version}: the corpus was checked with ${TESTED_VERSION}.`);
  });
});

describe('accepted programs give the same bytes as 64tass -a', () => {
  for (const c of ACCEPTED) {
    test(`${c.name}: assembles without errors`, () => {
      const r = assemble(c.files, 'main.asm');
      expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    });
    test.skipIf(!tass)(skipped(`${c.name}: matches 64tass`), () => {
      const theirs = runTass(c.files);
      expect(theirs.ok, theirs.messages).toBe(true);
      const ours = assemble(c.files, 'main.asm').prg ?? new Uint8Array(0);
      // Compare as hex so a failure shows where the programs differ.
      expect(hex(ours)).toBe(hex(theirs.prg));
    });
  }
});

function describeOutcome(o: TassOutcome): string {
  if ('error' in o) return `64tass fails: ${o.error}`;
  if ('warning' in o) return `64tass warns: ${o.warning}`;
  return `64tass gives ${o.bytes || 'no bytes'}`;
}

describe('rejected constructs, and what 64tass does with them', () => {
  for (const c of REJECTED) {
    test(`${c.name}: rejected with ${c.code}`, () => {
      const r = assemble(c.files, 'main.asm');
      expect(r.ok).toBe(false);
      expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.code)).toContain(
        c.code,
      );
    });
    test.skipIf(!tass)(skipped(`${c.name}: ${describeOutcome(c.tass)}`), () => {
      const theirs = runTass(c.files);
      if ('error' in c.tass) {
        expect(theirs.ok, theirs.messages).toBe(false);
        expect(theirs.messages).toContain(c.tass.error);
      } else if ('warning' in c.tass) {
        expect(theirs.ok, theirs.messages).toBe(true);
        expect(theirs.messages).toContain(`warning: ${c.tass.warning}`);
      } else {
        expect(theirs.ok, theirs.messages).toBe(true);
        expect(hex(theirs.bytes)).toBe(c.tass.bytes);
      }
    });
  }
});
