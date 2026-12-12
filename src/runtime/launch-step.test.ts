// T-041: Assemble & step (a launch that pauses on the program's first instruction), following the
// program until its last rts returns to BASIC, and the "To rts" move. Real Machine, real ROMs.
import { beforeAll, describe, expect, it } from 'vitest';
import { assembleProgram } from '../checks';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { MachineHost } from './host';
import { launchPlan } from './launch';
import type { MachineStatus } from './protocol';

let m: Machine;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
});

// A lesson program as the Workbench launches it: behind `10 SYS 2064`, started with RUN.
const PROGRAM = `
        * = $0810
        lda #1
        sta $d020
        ldx #3
loop:   dex
        bne loop
        jsr sub
        rts
sub:    lda #7
        rts
`;
const ENTRY = 0x0810;
/** Where the program's final rts returns to (measured below). */
const SYS_RETURN = 0xe147;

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
  const r = assembleProgram({ 'main.asm': PROGRAM }, 'main.asm', ENTRY);
  expect(r.ok).toBe(true);
  const plan = launchPlan(r)!;
  expect(plan.command).toBe('RUN');
  const lineAddr = (line: number) =>
    r.listing.find((l) => l.file === 'main.asm' && l.line === line)!.address!;
  const addrs = r.listing.filter((l) => l.mnemonic && l.address !== null).map((l) => l.address!);
  host.handle({ op: 'setSource', addrs });
  const tick = (ms: number) => {
    for (let t = 0; t < ms; t += 20) {
      time += 20;
      host.tick();
    }
  };
  const last = () => statuses.at(-1)!;
  return { host, r, plan, lineAddr, tick, last, statuses };
}

describe('Assemble & step', () => {
  it('pauses on the first instruction at once, without ever reporting "running"', () => {
    const { host, r, plan, last, statuses } = setup();
    const n = statuses.length;
    const res = host.handle({
      op: 'launch',
      prg: r.prg!,
      plan,
      start: { entry: ENTRY, pause: true },
    }) as { paused: boolean };
    expect(res.paused).toBe(true);
    expect(statuses.slice(n).some((s) => s.running)).toBe(false);
    const s = last();
    expect(s.running).toBe(false);
    expect(s.stop).toBe('entry');
    expect(s.cpu.pc).toBe(ENTRY);
    expect(s.cpu.atBoundary).toBe(true);
    // RUN, then the stub's SYS: measured 2 frames after the launch.
    expect(s.frames).toBeLessThanOrEqual(3);
    expect(s.program).toEqual({ entry: ENTRY, sp: s.cpu.sp, returned: false, hook: null });
    expect(s.debug.back).toBe(0);
    // SYS (BASIC's code in the KERNAL ROM chip) pushed $E146: its rts goes on at $E147.
    const lo = m.read(0x100 + ((s.cpu.sp + 1) & 0xff), 1)[0]!;
    const hi = m.read(0x100 + ((s.cpu.sp + 2) & 0xff), 1)[0]!;
    expect((lo | (hi << 8)) + 1).toBe(SYS_RETURN);
  });

  it('Step runs the first instruction and Back returns to the start', () => {
    const { host, r, plan, last } = setup();
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY, pause: true } });
    host.handle({ op: 'stepInto' });
    expect(last().cpu.pc).toBe(ENTRY + 2); // lda #1 is 2 bytes
    expect(last().cpu.a).toBe(1);
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(last().cpu.pc).toBe(ENTRY);
  });

  it('a learner breakpoint on the first line still stops there as a breakpoint', () => {
    const { host, r, plan, last } = setup();
    host.handle({ op: 'setBreakpoints', addrs: [ENTRY] });
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY } });
    host.handle({ op: 'runFrames', n: 10 });
    expect(last().stop).toBe('breakpoint');
    expect(last().cpu.pc).toBe(ENTRY);
    expect(last().program?.sp).toBe(last().cpu.sp);
  });
});

describe('following the program to its return', () => {
  it('a plain run notices the return to BASIC without stopping', () => {
    const { host, r, plan, tick, last } = setup();
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY } });
    tick(200);
    expect(last().running).toBe(true);
    expect(last().program?.returned).toBe(true);
    host.handle({ op: 'pause' });
    expect(last().program?.returned).toBe(true);
    expect(host.handle({ op: 'runToReturn' })).toBeNull();
    expect(last().running).toBe(false);
  });

  it('runFrames runs through the followed entry and return', () => {
    const { host, r, plan, last } = setup();
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY } });
    const res = host.handle({ op: 'runFrames', n: 20 }) as { stop: string };
    expect(res.stop).toBe('limit');
    expect(last().frames).toBe(20);
    expect(last().program?.returned).toBe(true);
  });

  it('"To rts" stops on the last rts, not on the subroutine\'s, and Back undoes the return', () => {
    const { host, r, plan, lineAddr, last } = setup();
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY, pause: true } });
    const info = host.handle({ op: 'runToReturn' });
    expect(info).toMatchObject({ kind: 'return', stop: 'step' });
    const s = last();
    expect(s.cpu.pc).toBe(lineAddr(9)); // the rts after jsr sub
    expect(s.cpu.a).toBe(7);
    expect(s.cpu.x).toBe(0);
    expect(s.program?.returned).toBe(false);
    host.handle({ op: 'stepInto' }); // the rts: back in BASIC
    expect(last().program?.returned).toBe(true);
    expect(last().cpu.pc).toBe(SYS_RETURN);
    expect(host.handle({ op: 'stepBack' })).toBe(true);
    expect(last().cpu.pc).toBe(lineAddr(9));
    expect(last().program?.returned).toBe(false);
    expect(host.handle({ op: 'stepBack' })).toBe(true); // undo "To rts" too
    expect(last().cpu.pc).toBe(ENTRY);
  });

  it('nothing to follow: no program, or a boot clears it', () => {
    const { host, r, plan, last } = setup();
    expect(host.handle({ op: 'runToReturn' })).toBeNull();
    host.handle({ op: 'launch', prg: r.prg!, plan, start: { entry: ENTRY, pause: true } });
    expect(last().program).not.toBeNull();
    host.handle({ op: 'boot' });
    expect(last().program).toBeNull();
    host.handle({ op: 'launch', prg: r.prg!, plan });
    expect(last().program).toBeNull();
  });
});
