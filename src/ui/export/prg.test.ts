/// <reference types="node" />
// T-072: the exported .prg. It is the program "Assemble & run" launches; loaded into a fresh C64 the
// way LOAD"NAME",8,1 does and started by typing RUN, it runs; and it equals what the real 64tass
// writes for the same source (when the local 64tass build is present).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { basicStub } from '../../assembler';
import { assembleExercise, assembleScratch, loadCourse } from '../../course';
import { milestoneSolutionFiles } from '../../course/project';
import { SCRATCH_FILE } from '../../course/progress';
import { EXERCISE_STEPS, type Lesson } from '../../course/lesson';
import { createMachine, type Machine, type Roms } from '../../emulator';
import { loadRoms } from '../../emulator/roms-node';
import { bootToReady, launchPlan, screenHasReady } from '../../runtime/launch';
import { prgExport, prgFileName } from './prg';

const lessons = loadCourse();
const lesson = (id: string): Lesson => lessons.find((l) => l.id === id)!;

describe('prgFileName', () => {
  it('is the lesson slug without its number', () => {
    expect(prgFileName({ id: '2.4', slug: '2.4-counting-down' })).toBe('counting-down.prg');
    expect(prgFileName({ id: '10.4', slug: '10.4-breakout' })).toBe('breakout.prg');
    expect(prgFileName({ id: '1.1', slug: '1.1-Store & Copy!' })).toBe('store-copy.prg');
  });

  it('falls back to the lesson id when the slug has no name', () => {
    expect(prgFileName({ id: '3.1', slug: '3.1' })).toBe('lesson-3-1.prg');
  });
});

describe('prgExport', () => {
  it('exports exactly the bytes that are launched, load address first', () => {
    const l = lesson('2.3');
    const result = assembleExercise(l, 'make', l.files['hearts-solution.asm']!);
    const e = prgExport(result, 'indexing-with-x.prg');
    expect(e.ok).toBe(true);
    if (!e.ok) return;
    expect([...e.bytes]).toEqual([...result.prg!]);
    expect(e.bytes).not.toBe(result.prg); // a copy, so a download never shares the live buffer
    expect(e.bytes[0]! | (e.bytes[1]! << 8)).toBe(0x0801);
    expect(launchPlan(result)).toEqual({ command: 'RUN', entry: 0x0801 });
  });

  it('gives a reason while the source does not assemble', () => {
    const one = prgExport(assembleScratch(' lda #\n', SCRATCH_FILE), 'x.prg');
    expect(one).toEqual({
      ok: false,
      name: 'x.prg',
      reason: 'The program does not assemble (an error). Fix it to export.',
    });
    const two = prgExport(assembleScratch(' lda #\n ldq\n', SCRATCH_FILE), 'x.prg');
    expect(two.ok ? '' : two.reason).toContain('(2 errors)');
  });

  it('gives a reason when nothing was emitted', () => {
    const e = prgExport({ ok: true, prg: null, diagnostics: [] }, 'x.prg');
    expect(e.ok ? '' : e.reason).toBe('Nothing to export: the program has no bytes.');
  });
});

/**
 * Put a PRG into the machine as the BASIC command LOAD"NAME",8,1 in direct mode does, from the
 * KERNAL and BASIC ROMs (901227-03, 901226-01), read in roms/ for T-072:
 * - the KERNAL's serial LOAD ($F4C4-) stores the file's first byte in $AE and its second in $AF
 *   (JSR ACPTR; STA $AE at $F4D5, JSR ACPTR; STA $AF at $F4E0): the load address, low byte first.
 *   With secondary address 1 it keeps that address and stores the rest of the file from there,
 *   advancing $AE/$AF, and returns with X/Y = $AE/$AF, the address after the last byte ($F5A9:
 *   CLC; LDX $AE; LDY $AF; RTS). C64-Wiki "LOAD" (https://www.c64-wiki.com/wiki/LOAD): ",1 The
 *   program will be loaded absolute, namely it is stored to the location defined by the first two
 *   bytes in the PRG file image."
 * - BASIC's LOAD ($E16F) then, in direct mode, stores X/Y in VARTAB ($E1A7: STX $2D; STY $2E),
 *   prints READY., and does CLR and LINKPRG ($A52A: JSR $A659; JSR $A533). CLR copies VARTAB to
 *   ARYTAB $2F/$30 and STREND $31/$32. C64-Wiki "Zeropage" (https://www.c64-wiki.com/wiki/Zeropage):
 *   $2D/$2E "VARTAB, end of BASIC program text+1 / start of numeric variables"; $AE/$AF "End
 *   address of LOAD/VERIFY/SAVE"; TXTTAB $2B/$2C "start of BASIC program text, default: 2049 /
 *   $0801", which LOAD does not change.
 * RUN does CLR itself, and the stub's line links are already right, so neither is repeated here.
 * Deliberately not Machine.loadPrg, so this test does not depend on the code it checks against.
 */
function loadLikeLoad(m: Machine, file: Uint8Array): number {
  const start = file[0]! | (file[1]! << 8);
  const data = file.subarray(2);
  const end = start + data.length;
  m.write(start, data);
  const ptr = Uint8Array.of(end & 0xff, end >> 8);
  for (const zp of [0xae, 0x2d, 0x2f, 0x31]) m.write(zp, ptr);
  return end;
}

describe('the exported file on a fresh C64', () => {
  let roms: Roms;
  beforeAll(async () => {
    roms = await loadRoms();
  });

  it('runs after LOAD"…",8,1 and RUN typed on the keyboard', async () => {
    const l = lesson('2.3');
    const e = prgExport(assembleExercise(l, 'make', l.files['hearts-solution.asm']!), 'x.prg');
    if (!e.ok) throw new Error(e.reason);

    const m = await createMachine(roms);
    bootToReady(m);
    expect(m.readRam(0x2b, 2)).toEqual(Uint8Array.of(0x01, 0x08)); // TXTTAB: BASIC text at $0801
    const end = loadLikeLoad(m, e.bytes);
    expect(end).toBe(0x0801 + e.bytes.length - 2);

    // The bottom row is empty (spaces) before the run.
    expect([...m.readRam(0x07c0, 40)].every((c) => c === 0x20)).toBe(true);
    m.setBreakpoints([0x0810]);
    m.typeText('RUN\r');
    let reached = false;
    for (let f = 0; f < 100 && !reached; f++) reached = m.runFrames(1) === 'breakpoint';
    expect(reached).toBe(true); // the stub's SYS 2064 got to the program's first instruction
    expect(m.cpu().pc).toBe(0x0810);

    m.setBreakpoints([]);
    m.runFrames(10);
    expect([...m.readRam(0x07c0, 40)].every((c) => c === 0x53)).toBe(true); // 40 hearts
    expect(screenHasReady(m)).toBe(true);
    // READY. twice: after boot, and after the program returned to BASIC.
    const screen = [...m.readRam(0x0400, 1000)];
    const readies = screen
      .map((_, i) => screen.slice(i, i + 6).join())
      .filter((s) => s === [18, 5, 1, 4, 25, 46].join()).length;
    expect(readies).toBe(2);
  });
});

// The same source through the real 64tass (as src/assembler/tass64.test.ts finds it).
const LOCAL = fileURLToPath(new URL('../../../.toolchain/64tass/bin/64tass', import.meta.url));
const tass = existsSync(LOCAL) ? LOCAL : null;
const workDir = mkdtempSync(join(tmpdir(), 'prg-export-'));
afterAll(() => rmSync(workDir, { recursive: true, force: true }));

describe.runIf(tass)('the exported file equals 64tass output', () => {
  // A project (T-084) has no solution of its own: export its last milestone's reference program.
  const cases = lessons.flatMap((l) =>
    EXERCISE_STEPS.flatMap((step) => {
      const e = l.exercises[step];
      if (!e) return [];
      const code: string | Record<string, string> = l.project
        ? milestoneSolutionFiles(l, l.project.milestones.at(-1)!)
        : l.files[e.solution]!;
      return [{ l, step, e, code }];
    }),
  );

  it('covers every exercise', () => {
    expect(cases.length).toBeGreaterThan(10);
  });

  it.each(cases.map((c) => [`${c.l.id} ${c.step}`, c] as const))('%s solution', (name, c) => {
    const code = c.code;
    const e = prgExport(assembleExercise(c.l, c.step, code), 'x.prg');
    if (!e.ok) throw new Error(e.reason);

    // What assembleProgram builds: the stub, then an .include of the learner's file.
    const dir = join(workDir, name.replace(/[^\w.]+/g, '-'));
    const files =
      typeof code === 'string' ? { ...c.l.files, [c.e.starter]: code } : { ...c.l.files, ...code };
    for (const [file, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, file)), { recursive: true });
      writeFileSync(join(dir, file), text);
    }
    const main = join(dir, 'export-main.asm');
    writeFileSync(main, `${basicStub(c.e.run.entry)}\n        .include "${c.e.starter}"\n`);
    const out = join(dir, 'out.prg');
    const run = spawnSync(tass!, ['-a', '--quiet', '--no-caret-diag', main, '-o', out], {
      encoding: 'utf8',
    });
    expect(run.status, run.stderr + run.stdout).toBe(0);
    expect([...e.bytes]).toEqual([...readFileSync(out)]);
  });
});
