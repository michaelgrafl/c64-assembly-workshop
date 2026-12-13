// T-087: the `sid` check kind, and the SID behaviour it rests on, measured in the emulator.
import { beforeAll, describe, expect, it } from 'vitest';
import { runChecks, sidVoice } from './evaluate';
import { assembleProgram } from './program';
import type { ProgramRunner } from './runner';
import { nodeRunner } from './runner-node';
import { Issues } from './schema';
import { DEFAULT_RUN, parseChecks, type RunOptions } from './spec';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const RUN: RunOptions = { ...DEFAULT_RUN, stop: 'frames', frames: 40 };

/**
 * Voice 1: sawtooth at 7493 ($1D45), attack 0, decay 9, sustain 0, release 0, volume 15; the gate
 * goes on at once and off after 20 frames. Voice 3 gets a pulse width and nothing else.
 */
const BEEP = `
        * = $0810
        lda #15
        sta $d418
        lda #$45
        sta $d400
        lda #$1d
        sta $d401
        lda #$09
        sta $d405
        lda #$a4
        sta $d406
        lda #$21
        sta $d404
        lda #$34
        sta $d410
        lda #$f8
        sta $d411
        ldx #20
wait:   lda $d012
        cmp #250
        bne wait
same:   cmp $d012
        beq same
        dex
        bne wait
        lda #$20
        sta $d404
stay:   jmp stay
`;

const parse = (yaml: unknown[]) => {
  const issues = new Issues();
  const specs = parseChecks(yaml, RUN, 'checks', issues);
  return { specs, issues: issues.list };
};
const run = (source: string, yaml: unknown[]) => {
  const { specs, issues } = parse(yaml);
  expect(issues).toEqual([]);
  return runChecks(runner, { 'main.asm': source }, 'main.asm', specs, RUN);
};

describe('the SID as the checks see it', () => {
  it('keeps what was stored, though the program cannot read it back', () => {
    const p = assembleProgram({ 'main.asm': BEEP }, 'main.asm', 0x0810);
    expect(p.diagnostics).toEqual([]);
    runner.run(p.prg!, { ...RUN, frames: 5 });
    const m = runner.machine;
    const v = sidVoice(m.sid(), 1);
    expect(v).toMatchObject({
      frequency: 0x1d45,
      waveform: 'sawtooth',
      gate: true,
      attack: 0,
      decay: 9,
      sustain: 10,
      release: 4,
    });
    expect(v.level).toBeGreaterThan(0);
    expect(sidVoice(m.sid(), 3)).toMatchObject({ pulse: 0x834, waveform: 'none', level: 0 });
    expect(m.sid().regs[0x18]! & 15).toBe(15);
    // Write-only: the CPU reads something else than the $45 and $21 it stored.
    expect(m.read(0xd400, 1)[0]).not.toBe(0x45);
    expect(m.read(0xd404, 1)[0]).not.toBe(0x21);
  });
});

describe('sid checks', () => {
  it('passes for what was stored and says what it saw otherwise', () => {
    const r = run(BEEP, [
      { id: 'on', title: 't', kind: 'sid', voice: 1, gate: true, sounding: true, after: 5 },
      {
        id: 'all',
        title: 't',
        kind: 'sid',
        voice: 1,
        frequency: 7493,
        waveform: 'sawtooth',
        attack: 0,
        decay: 9,
        sustain: 10,
        release: 4,
        volume: 15,
        after: 5,
      },
      { id: 'span', title: 't', kind: 'sid', voice: 1, frequency: '7000-8000' },
      { id: 'pulse', title: 't', kind: 'sid', voice: 3, pulse: 0x834, waveform: 'none' },
      { id: 'off', title: 't', kind: 'sid', voice: 1, gate: false, sounding: false },
      { id: 'volume', title: 't', kind: 'sid', volume: 15 },
      { id: 'w-gate', title: 't', kind: 'sid', voice: 1, gate: false, after: 5 },
      { id: 'w-wave', title: 't', kind: 'sid', voice: 1, waveform: 'pulse', frequency: 100 },
      { id: 'w-env', title: 't', kind: 'sid', voice: 1, attack: 2, release: 0 },
      { id: 'w-silent', title: 't', kind: 'sid', voice: 2, sounding: true },
      { id: 'w-sound', title: 't', kind: 'sid', voice: 1, sounding: false, after: 5 },
      { id: 'w-volume', title: 't', kind: 'sid', volume: 8 },
      {
        id: 'in',
        title: 't',
        kind: 'within',
        frames: 30,
        check: { kind: 'sid', voice: 1, gate: false },
      },
    ]);
    const by = Object.fromEntries(r.results.map((x) => [x.id, x]));
    for (const id of ['on', 'all', 'span', 'pulse', 'off', 'volume', 'in']) {
      expect(by[id], id).toMatchObject({ status: 'pass' });
    }
    const failed = r.results.filter((x) => x.status !== 'pass').map((x) => [x.id, x.detail]);
    expect(Object.fromEntries(failed)).toMatchInlineSnapshot(`
      {
        "w-env": "voice 1's attack (the upper 4 bits of $D405) is 0, expected 2; voice 1's release (the lower 4 bits of $D406) is 4, expected 0",
        "w-gate": "at the end of frame 5: voice 1's gate (bit 0 of $D404) is on, expected off",
        "w-silent": "voice 2 is silent (its envelope is at 0), expected it to sound",
        "w-sound": "at the end of frame 5: voice 1 still sounds (its envelope is at 170), expected silence",
        "w-volume": "the volume ($D418) is 15, expected 8",
        "w-wave": "voice 1's frequency ($D400, $D401) is 7493, expected 100; voice 1's waveform ($D404) is sawtooth, expected pulse",
      }
    `);
    expect(by.all!.expected).toMatchInlineSnapshot(
      `"voice 1: frequency 7493, waveform sawtooth, attack 0, decay 9, sustain 10, release 4; volume 15, at the end of frame 5"`,
    );
  });

  it('rejects what it cannot judge', () => {
    expect(
      parse([
        { id: 'a', title: 't', kind: 'sid' },
        { id: 'b', title: 't', kind: 'sid', gate: true },
        { id: 'c', title: 't', kind: 'sid', voice: 4, gate: true },
        { id: 'd', title: 't', kind: 'sid', voice: 1, waveform: 'square' },
        { id: 'e', title: 't', kind: 'sid', voice: 1, attack: 16 },
        { id: 'f', title: 't', kind: 'sid', voice: 1, frequency: 70000 },
        { id: 'g', title: 't', kind: 'sid', voice: 1, loud: true },
      ]).issues,
    ).toMatchInlineSnapshot(`
      [
        "checks[0]: a sid check needs at least one of frequency, pulse, waveform, gate, attack, decay, sustain, release, sounding, volume",
        "checks[1]: say which voice: voice: 1, 2 or 3",
        "checks[2].voice: 4 is out of range (1 to 3)",
        "checks[3].waveform: expected triangle, sawtooth, pulse, noise or none, got string "square"",
        "checks[4].attack: 16 is out of range (0 to 15)",
        "checks[5].frequency: 70000 is out of range (0 to 65535)",
        "checks[6].loud: unknown key; allowed: kind, voice, frequency, pulse, waveform, gate, attack, decay, sustain, release, sounding, volume, id, title, after, every, by",
        "checks[6]: a sid check needs at least one of frequency, pulse, waveform, gate, attack, decay, sustain, release, sounding, volume",
      ]
    `);
  });
});
