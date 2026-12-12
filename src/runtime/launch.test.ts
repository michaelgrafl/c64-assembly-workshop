// Verifies the launch sequence on the real emulator: boot snapshot, loadPrg, keyboard buffer.
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble, basicStub } from '../assembler';
import { createMachine, type Machine, type Roms } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { bootToReady, launch, launchPlan, NDX, queueCommand, screenHasReady } from './launch';

const ROW_PROGRAM = `; 2.3  Fill the top row of the screen
        * = $0810

start:  ldx #$00        ; X = column counter
loop:   lda #$51        ; screen code for a ball
        sta $0400,x     ; store at $0400 + X
        inx             ; next column
        cpx #40         ; done 40 yet?
        bne loop        ; no: go round again
        rts             ; yes: back to BASIC
`;

let roms: Roms;
let m: Machine;
let boot: Uint8Array;
beforeAll(async () => {
  roms = await loadRoms();
  m = await createMachine(roms);
  bootToReady(m);
  boot = m.snapshot();
});

/** Screen row `row` as text, for the characters BASIC prints (screen codes 1-26 are A-Z). */
function row(machine: Machine, r: number): string {
  return [...machine.readRam(0x0400 + r * 40, 40)]
    .map((c) =>
      c >= 1 && c <= 26 ? String.fromCharCode(64 + c) : c < 64 ? String.fromCharCode(c) : '?',
    )
    .join('')
    .trimEnd();
}

describe('bootToReady', () => {
  it('stops at the READY. prompt with the keyboard buffer empty', () => {
    m.restore(boot);
    expect(screenHasReady(m)).toBe(true);
    expect(m.readRam(NDX, 1)[0]).toBe(0);
    expect(row(m, 1)).toContain('COMMODORE 64 BASIC V2');
  });
});

describe('launchPlan', () => {
  it('uses SYS with the start label', () => {
    const r = assemble({ 'main.asm': ROW_PROGRAM }, 'main.asm');
    expect(launchPlan(r)).toEqual({ command: 'SYS 2064', entry: 0x0810 });
  });

  it('uses the load address without a start label', () => {
    const r = assemble({ 'main.asm': '* = $c000\n inc $d020\n rts\n' }, 'main.asm');
    expect(launchPlan(r)).toEqual({ command: 'SYS 49152', entry: 0xc000 });
  });

  it('uses RUN for a program with a BASIC stub', () => {
    const src = basicStub(0x0810) + '\n' + ROW_PROGRAM.replace('* = $0810', '* = $0810');
    const r = assemble({ 'main.asm': src }, 'main.asm');
    expect(r.ok).toBe(true);
    expect(launchPlan(r)?.command).toBe('RUN');
  });

  it('returns null when there is nothing to run', () => {
    expect(launchPlan({ prg: null, labels: {} })).toBeNull();
  });
});

describe('launch', () => {
  it('runs the lesson 2.3 program via SYS 2064 typed into the keyboard buffer', () => {
    const r = assemble({ 'main.asm': ROW_PROGRAM }, 'main.asm');
    m.restore(boot);
    const before = m.readRam(0x0428, 960);
    launch(m, r.prg!, launchPlan(r)!);
    m.runFrames(5);
    expect([...m.readRam(0x0400, 40)]).toEqual(new Array(40).fill(0x51));
    // BASIC echoed the command and came back with READY. (the program ends with rts).
    const text = Array.from({ length: 25 }, (_, i) => row(m, i)).join('\n');
    expect(text).toContain('SYS 2064');
    expect(text.split('READY.').length - 1).toBe(2);
    // Only the rows below the first READY. changed apart from row 0.
    const after = m.readRam(0x0428, 960);
    expect(after.slice(0, 5 * 40)).toEqual(before.slice(0, 5 * 40));
  });

  it('is repeatable: the same program gives the same machine state', () => {
    const r = assemble({ 'main.asm': ROW_PROGRAM }, 'main.asm');
    const states = [0, 1].map(() => {
      m.restore(boot);
      launch(m, r.prg!, launchPlan(r)!);
      m.runFrames(10);
      return m.cpu();
    });
    expect(states[1]).toEqual(states[0]);
  });

  it('runs a program with a BASIC stub via RUN', () => {
    const src = basicStub(0x0810) + '\n' + ROW_PROGRAM;
    const r = assemble({ 'main.asm': src }, 'main.asm');
    m.restore(boot);
    launch(m, r.prg!, launchPlan(r)!);
    m.runFrames(10);
    expect([...m.readRam(0x0400, 40)]).toEqual(new Array(40).fill(0x51));
  });

  it('rejects a command longer than the buffer', () => {
    expect(() => queueCommand(m, 'SYS 123456\r')).toThrow(/does not fit/);
  });
});
