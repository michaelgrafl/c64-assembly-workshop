// End-to-end: assembler output runs on the real emulator core.
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble, basicStub } from './assembler';
import { createMachine, type Machine, type Roms } from './emulator';
import { loadRoms } from './emulator/roms-node';

let roms: Roms;
beforeAll(async () => {
  roms = await loadRoms();
});

async function booted(): Promise<Machine> {
  const m = await createMachine(roms);
  m.runFrames(200);
  return m;
}

function type(m: Machine, text: string): void {
  m.typeText(text);
  let guard = 0;
  while (m.pendingKeys() > 0 && guard++ < 2000) m.runFrames(1);
  m.runFrames(10);
}

const ROW_PROGRAM = `
        * = $0810
start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop
        rts
`;

describe('assembler + emulator', () => {
  it('runs the lesson 2.3 program through the BASIC stub with RUN', async () => {
    const result = assemble({ 'main.asm': basicStub(0x0810) + '\n' + ROW_PROGRAM }, 'main.asm');
    expect(result.diagnostics).toEqual([]);
    expect(result.prg).not.toBeNull();

    const m = await booted();
    const before = m.readRam(0x0428, 40);
    m.loadPrg(result.prg!);
    type(m, 'LIST\r');
    type(m, 'RUN\r');

    expect([...m.readRam(0x0400, 40)]).toEqual(new Array(40).fill(0x51));
    expect([...m.readRam(0x0428, 40)]).toEqual([...before]);
  });
});
