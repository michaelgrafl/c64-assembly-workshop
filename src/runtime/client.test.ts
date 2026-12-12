// The protocol end to end under Node: MachineClient ↔ MessageChannel ↔ serve() with a real Machine.
import { MessageChannel, type MessagePort } from 'node:worker_threads';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import { loadRoms, ROM_FILES } from '../emulator/roms-node';
import { MachineClient } from './client';
import { launchPlan } from './launch';
import type { MachineStatus, Port } from './protocol';
import { ROM_URL_FILES } from './roms';
import { serve } from './serve';

const ROW = `* = $0810
start:  ldx #$00
loop:   lda #$51
        sta $0400,x
        inx
        cpx #40
        bne loop
        rts
`;
const FOREVER = `* = $c000
start:  inc $d020
        jmp start
`;

let client: MachineClient;
let stop: () => void;
let ports: MessagePort[];

function nextStatus(c: MachineClient, pred: (s: MachineStatus) => boolean): Promise<MachineStatus> {
  return new Promise((resolve) => {
    const off = c.onStatus((s) => {
      if (pred(s)) {
        off();
        resolve(s);
      }
    });
  });
}

beforeAll(async () => {
  const channel = new MessageChannel();
  ports = [channel.port1, channel.port2];
  stop = serve(channel.port2 as unknown as Port, { loadRoms: () => loadRoms() });
  client = new MachineClient(channel.port1 as unknown as Port);
  channel.port1.start();
  channel.port2.start();
  const { bootFrames } = await client.init({ romBase: 'unused/' });
  expect(bootFrames).toBeGreaterThan(50);
});

afterAll(() => {
  stop();
  for (const p of ports) p.close();
});

describe('MachineClient over a port', () => {
  it('rejects a second init and reports errors', async () => {
    await expect(client.init({ romBase: 'x/' })).rejects.toThrow(/already/);
    await expect(client.call({ op: 'setSpeed', speed: -1 })).rejects.toThrow(/bad speed/);
  });

  it('assembles, launches and runs the 2.3 program in real time', async () => {
    const r = assemble({ 'main.asm': ROW }, 'main.asm');
    await client.call({ op: 'watch', ranges: [{ addr: 0x0400, length: 80 }] });
    const range = await client.call({ op: 'launch', prg: r.prg!.slice(), plan: launchPlan(r)! });
    expect(range).toEqual({ start: 0x0810, end: 0x081d, paused: false });
    // Let it run for real (50 Hz pacing): wait until at least 10 frames went by.
    const s = await nextStatus(client, (st) => st.running && st.frames >= 10);
    expect([...s.memory[0]!.bytes.slice(0, 40)]).toEqual(new Array(40).fill(0x51));
    expect([...s.memory[0]!.changed.slice(0, 40)]).toEqual(new Array(40).fill(1));
  });

  it('pausing gives a status that agrees with the machine', async () => {
    await client.call({
      op: 'watch',
      ranges: [
        { addr: 0x0400, length: 1000 },
        { addr: 0x0100, length: 256 },
      ],
    });
    const paused = nextStatus(client, (st) => !st.running);
    await client.pause();
    const s = await paused;
    expect(s.stop).toBe('pause');
    expect(s.cpu.atBoundary).toBe(true);
    expect(await client.call({ op: 'cpu' })).toEqual(s.cpu);
    expect(await client.read(0x0400, 1000)).toEqual(s.memory[0]!.bytes);
    expect(await client.read(0x0100, 256)).toEqual(s.memory[1]!.bytes);
    // Still the same after a while: a paused machine does not move.
    await new Promise((r) => setTimeout(r, 60));
    expect(await client.call({ op: 'cpu' })).toEqual(s.cpu);
  });

  it('steps one instruction and highlights what it changed', async () => {
    const r = assemble({ 'main.asm': FOREVER }, 'main.asm');
    await client.call({ op: 'launch', prg: r.prg!.slice(), plan: launchPlan(r)! });
    await nextStatus(client, (st) => st.frames >= 5);
    await client.call({ op: 'setBreakpoints', addrs: [0xc000] });
    const hit = await nextStatus(client, (st) => !st.running);
    expect(hit.stop).toBe('breakpoint');
    expect(hit.cpu.pc).toBe(0xc000);
    await client.call({ op: 'setBreakpoints', addrs: [] });
    await client.call({ op: 'watch', ranges: [{ addr: 0xd020, length: 1 }] });
    const border = (await client.read(0xd020, 1))[0]!;
    const stepped = nextStatus(client, () => true);
    expect(await client.step()).toBe('step');
    const s = await stepped;
    expect(s.cpu.pc).toBe(0xc003);
    expect(s.baseCpu.pc).toBe(0xc000);
    // Compare the colour number only (low nibble).
    expect(s.memory[0]!.bytes[0]! & 0x0f).toBe((border + 1) & 0x0f);
    expect(s.memory[0]!.changed[0]).toBe(1);
  });

  it('runs frames on request and round-trips snapshots', async () => {
    const snap = await client.call({ op: 'snapshot' });
    const cpu = await client.call({ op: 'cpu' });
    const { stop, ms } = await client.call({ op: 'runFrames', n: 50 });
    expect(stop).toBe('limit');
    expect(ms).toBeGreaterThan(0);
    expect((await client.call({ op: 'cpu' })).cycles).toBeGreaterThan(cpu.cycles);
    await client.call({ op: 'restore', snapshot: snap });
    expect(await client.call({ op: 'cpu' })).toEqual(cpu);
  });
});

describe('ROM file names', () => {
  it('match the Node loader', () => {
    expect(ROM_URL_FILES).toEqual(ROM_FILES);
  });
});
