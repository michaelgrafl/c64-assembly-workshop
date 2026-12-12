// T-040: breakpoint conditions. The parser, and the worker on the real emulator running lesson
// 2.3's row.asm (40 passes of `sta $0400,x`).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assembleProgram } from '../checks';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { conditionHolds, formatCondition, parseCondition, type BreakCondition } from './condition';
import { MachineHost } from './host';
import { launchPlan } from './launch';
import type { MachineStatus } from './protocol';

const cond = (text: string): BreakCondition | null => {
  const p = parseCondition(text);
  if (!p.ok) throw new Error(p.error);
  return p.condition;
};

describe('parseCondition', () => {
  it('reads a register, a comparison and a number', () => {
    expect(cond('x = $27')).toEqual({ register: 'x', op: '=', value: 0x27 });
    expect(cond('  X=39 ')).toEqual({ register: 'x', op: '=', value: 39 });
    expect(cond('a == %101')).toEqual({ register: 'a', op: '=', value: 5 });
    expect(cond('y != 0')).toEqual({ register: 'y', op: '<>', value: 0 });
    expect(cond('Y <> $ff')).toEqual({ register: 'y', op: '<>', value: 0xff });
    expect(cond('a<10')).toEqual({ register: 'a', op: '<', value: 10 });
    expect(cond('a >= $80')).toEqual({ register: 'a', op: '>=', value: 0x80 });
    expect(cond('x <= 3')).toEqual({ register: 'x', op: '<=', value: 3 });
    expect(cond('x > 3')).toEqual({ register: 'x', op: '>', value: 3 });
  });

  it('empty text is no condition', () => {
    expect(parseCondition('')).toEqual({ ok: true, condition: null });
    expect(parseCondition('   ')).toEqual({ ok: true, condition: null });
  });

  it('says what is wrong', () => {
    for (const bad of ['x', 'x =', 'pc = $0810', 'x = 1 and y = 2', 'x => 3', '= 3']) {
      const p = parseCondition(bad);
      expect(p.ok, bad).toBe(false);
      if (!p.ok) expect(p.error).toMatch(/like x = \$27/);
    }
    const nan = parseCondition('x = 27h');
    expect(nan.ok).toBe(false);
    if (!nan.ok) expect(nan.error).toMatch(/27h is not a number/);
    const big = parseCondition('x = $100');
    expect(big.ok).toBe(false);
    if (!big.ok) expect(big.error).toMatch(/byte/);
  });

  it('formats as the paused note shows it', () => {
    expect(formatCondition(cond('x=39')!)).toBe('X = $27');
    expect(formatCondition(cond('a != 0')!)).toBe('A <> $00');
  });
});

describe('conditionHolds', () => {
  const regs = { a: 0x80, x: 0x27, y: 0 };
  it('compares unsigned bytes', () => {
    expect(conditionHolds(null, regs)).toBe(true);
    expect(conditionHolds(cond('x = $27'), regs)).toBe(true);
    expect(conditionHolds(cond('x = $28'), regs)).toBe(false);
    expect(conditionHolds(cond('y <> 0'), regs)).toBe(false);
    expect(conditionHolds(cond('a > $7f'), regs)).toBe(true);
    expect(conditionHolds(cond('a < $7f'), regs)).toBe(false);
    expect(conditionHolds(cond('a >= $80'), regs)).toBe(true);
    expect(conditionHolds(cond('a <= $7f'), regs)).toBe(false);
  });
});

// ---------------------------------------------------------------------------------------------

let m: Machine;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
});

const ROW = readFileSync(
  new URL('../../content/module-2/2.3-indexing-with-x/row.asm', import.meta.url),
  'utf8',
);
const ENTRY = 0x0810;

/** Lesson 2.3's program in a host, as the Workbench launches it. `sta` is line 6. */
function setup() {
  let time = 0;
  const statuses: MachineStatus[] = [];
  const host = new MachineHost(
    m,
    (msg) => {
      if (msg.type === 'status') statuses.push(msg.status);
    },
    () => time,
  );
  host.init();
  const r = assembleProgram({ 'row.asm': ROW }, 'row.asm', ENTRY);
  expect(r.ok).toBe(true);
  const plan = launchPlan(r)!;
  const lineAddr = (line: number) =>
    r.listing.find((l) => l.file === 'row.asm' && l.line === line)!.address!;
  expect(r.listing.find((l) => l.file === 'row.asm' && l.line === 6)!.mnemonic).toBe('sta');
  host.handle({
    op: 'setSource',
    addrs: r.listing.filter((l) => l.mnemonic && l.address !== null).map((l) => l.address!),
  });
  const tick = (ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      time += 20;
      host.tick();
    }
  };
  const last = () => statuses.at(-1)!;
  const run = (pause = false) =>
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY, pause } });
  return { host, lineAddr, tick, last, run };
}

describe('a breakpoint with a condition (lesson 2.3)', () => {
  it('without one, Assemble & run stops on the first pass', () => {
    const { host, lineAddr, tick, last, run } = setup();
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(6)] });
    run();
    tick(200);
    expect(last().stop).toBe('breakpoint');
    expect(last().cpu.pc).toBe(lineAddr(6));
    expect(last().cpu.x).toBe(0);
  });

  it('with X = $27, Assemble & run stops on the last pass, before its sta', () => {
    const { host, lineAddr, tick, last, run } = setup();
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(6)], when: cond('x = $27') });
    run();
    tick(200);
    const s = last();
    expect(s.running).toBe(false);
    expect(s.stop).toBe('breakpoint');
    expect(s.cpu.pc).toBe(lineAddr(6));
    expect(s.cpu.x).toBe(0x27);
    expect(s.cpu.a).toBe(0x51);
    // 39 cells are written, the 40th ($0427) is what this sta is about to write.
    expect([...m.read(0x0400, 0x28)]).toEqual([...Array<number>(0x27).fill(0x51), 0x20]);
    // Run again: the condition never holds again, and the program returns to BASIC.
    host.handle({ op: 'run' });
    tick(200);
    expect(last().running).toBe(true);
    expect(last().program?.returned).toBe(true);
    expect(m.read(0x0427, 1)[0]).toBe(0x51);
  });

  it('a condition that never holds lets the program run to its end', () => {
    const { host, lineAddr, tick, last, run } = setup();
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(6)], when: cond('x = $28') });
    run();
    tick(200);
    expect(last().running).toBe(true);
    expect(last().program?.returned).toBe(true);
  });

  it('runFrames honours it too', () => {
    const { host, lineAddr, last, run } = setup();
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(9)], when: cond('x >= 40') });
    run();
    const res = host.handle({ op: 'runFrames', n: 10 }) as { stop: string };
    expect(res.stop).toBe('breakpoint');
    expect(last().cpu.pc).toBe(lineAddr(9)); // bne, after the 40th cpx
    expect(last().cpu.x).toBe(40);
  });

  it('debugger moves stop at it only when it holds, and Back undoes such a move', () => {
    const { host, lineAddr, last, run } = setup();
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(6)], when: cond('x = 5') });
    run(true); // Assemble & step
    expect(last().stop).toBe('entry');
    const info = host.handle({ op: 'runToReturn' });
    expect(info).toMatchObject({ kind: 'return', stop: 'breakpoint' });
    expect(last().cpu.pc).toBe(lineAddr(6));
    expect(last().cpu.x).toBe(5);
    // Changing the condition is not a change to the machine: Back still works.
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(6)], when: cond('x = $27') });
    expect(host.status().debug.back).toBe(1);
    host.handle({ op: 'runToReturn' });
    expect(last().cpu.pc).toBe(lineAddr(6));
    expect(last().cpu.x).toBe(0x27);
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(last().cpu.x).toBe(5);
    host.handle({ op: 'setBreakpoints', addrs: [lineAddr(6)], when: null });
    host.handle({ op: 'stepInto' }); // the sta itself
    host.handle({ op: 'stepInto' }); // inx
    expect(last().cpu.x).toBe(6);
  });
});
