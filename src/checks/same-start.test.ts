// The machine the learner watches (MachineHost, src/runtime/) and the machine checks run on start
// programs identically: the same boot state, the same launch, the same results.
import { beforeAll, describe, expect, it } from 'vitest';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { MachineHost } from '../runtime/host';
import { bootToReady as bootVisible, launchPlan } from '../runtime/launch';
import { assembleProgram } from './program';
import { ProgramRunner, bootToReady } from './runner';
import { DEFAULT_RUN } from './spec';

const ROW = `        * = $0810
start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop
        rts
`;

let visible: Machine;
let checker: Machine;
beforeAll(async () => {
  const roms = await loadRoms();
  visible = await createMachine(roms);
  checker = await createMachine(roms);
});

describe('visible machine and check machine', () => {
  it('boot to the same state', () => {
    bootVisible(visible);
    const a = visible.snapshot();
    const b = bootToReady(checker);
    expect(a.length).toBe(b.length);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('run a lesson program to the same end state', () => {
    const program = assembleProgram({ 'row.asm': ROW }, 'row.asm', DEFAULT_RUN.entry);
    const prg = program.prg!;
    const plan = launchPlan(program)!;
    expect(plan.command).toBe('RUN'); // the program sits behind its BASIC stub at $0801

    // The visible machine: MachineHost's launch command, then let it run a few frames.
    const host = new MachineHost(visible, () => {});
    host.init();
    host.handle({ op: 'launch', prg: prg.slice(), plan });
    host.handle({ op: 'runFrames', n: 5 });

    const runner = new ProgramRunner(checker);
    const record = runner.run(prg, DEFAULT_RUN);
    expect(record.outcome).toBe('returned');
    const end = record.end.memory;
    // Screen RAM matches outside the line BASIC prints its prompt on afterwards: the check run
    // stops at the program's RTS, the visible machine goes on to print READY.
    const screen = visible.read(0x0400, 1000);
    expect([...screen.slice(0, 80)]).toEqual([...end.slice(0x0400, 0x0450)]);
    expect([...visible.read(0xd800, 1000).slice(0, 80)]).toEqual([...end.slice(0xd800, 0xd850)]);
  });
});
