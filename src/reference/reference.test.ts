// T-078: the Reference tab's data. Cycles and flags are measured in timing.test.ts.
import { describe, expect, it } from 'vitest';
import { MODE_SIZE, OPCODES, assemble, type Mnemonic } from '../assembler';
import { loadRoms } from '../emulator/roms-node';
import { loadCourse } from '../course/content';
import { LANDMARKS } from '../course/modules';
import { emptyLessonProgress, emptyProgress } from '../course/progress';
import {
  INSTRUCTION_TEXT,
  LANDMARK_TEXT,
  flagSummary,
  instructionEntries,
  introductions,
  isExact,
  memoryEntries,
  metLessons,
  refFor,
  search,
  type Entry,
} from '.';

const instructions = instructionEntries();
const memory = memoryEntries();
const all: Entry[] = [...instructions, ...memory];
const names = (es: readonly Entry[]) =>
  es.map((e) => (e.kind === 'instruction' ? e.mnemonic : e.label));

describe('instructions', () => {
  it('lists the 56 official instructions with the assembler’s opcodes and sizes', () => {
    expect(instructions).toHaveLength(56);
    for (const e of instructions) {
      const table = OPCODES[e.mnemonic] as Record<string, number>;
      expect(e.modes.map((m) => m.mode)).toEqual(Object.keys(table));
      for (const row of e.modes) {
        expect(row.opcode).toBe(table[row.mode]);
        expect(row.bytes).toBe(MODE_SIZE[row.mode]);
      }
    }
  });

  it('shows every mode in a syntax our assembler takes, giving that opcode and size', () => {
    for (const e of instructions) {
      for (const row of e.modes) {
        const src = ['* = $c000', 'loop', 'plot', ` ${row.syntax}`].join('\n');
        const r = assemble({ 'main.asm': src }, 'main.asm');
        expect(r.ok, `${row.syntax}: ${r.diagnostics.map((d) => d.message).join('; ')}`).toBe(true);
        const bytes = r.segments.flatMap((s) => [...s.bytes]);
        expect(bytes[0], row.syntax).toBe(row.opcode);
        expect(bytes.length, row.syntax).toBe(row.bytes);
      }
    }
  });

  it('has one sentence for each, and code-width syntax that fits the narrow pane', () => {
    for (const e of instructions) {
      expect(e.summary.length, e.mnemonic).toBeGreaterThan(10);
      for (const row of e.modes) expect(row.syntax.length).toBeLessThanOrEqual(14);
    }
    expect(Object.keys(INSTRUCTION_TEXT).sort()).toEqual(Object.keys(OPCODES).sort());
  });

  it('describes flags in words', () => {
    const f = (m: Mnemonic) => flagSummary(instructions.find((e) => e.mnemonic === m)!.flags);
    expect(f('adc')).toBe('N V Z C from the result');
    expect(f('sta')).toBe('none change');
    expect(f('sei')).toBe('sets I');
    expect(f('clc')).toBe('clears C');
    expect(f('bit')).toBe('Z from the result, N = bit 7 of the byte, V = bit 6 of the byte');
    expect(f('plp')).toBe('all six pulled from the stack');
  });

  it('brk is the byte $00 and goes through the vector at $FFFE (text of brk)', async () => {
    expect(OPCODES.brk.imp).toBe(0x00);
    // The KERNAL's $FFFE vector: checked against the ROM the app runs.
    const { kernal } = await loadRoms();
    const vector = kernal[0x1ffe]! | (kernal[0x1fff]! << 8);
    expect(vector).toBe(0xff48);
  });
});

describe('memory', () => {
  it('has a line for every landmark', () => {
    expect(memory.map((m) => m.landmark)).toEqual([...LANDMARKS]);
    for (const l of LANDMARKS) expect(LANDMARK_TEXT[l.address], l.name).toBeTruthy();
  });

  it('writes zero page with two digits, the rest with four', () => {
    expect(memory.find((m) => m.landmark.address === 0xfb)!.label).toBe('$FB');
    expect(memory.find((m) => m.landmark.address === 0xd020)!.label).toBe('$D020');
  });
});

describe('search', () => {
  it('finds an instruction by name, first', () => {
    const r = search(all, 'adc');
    expect(names(r)[0]).toBe('adc');
    expect(isExact(r[0]!, 'ADC ')).toBe(true);
  });

  it('finds instructions by a word', () => {
    const carry = names(search(all, 'carry'));
    for (const m of ['clc', 'sec', 'adc', 'sbc', 'bcc', 'bcs', 'asl', 'lsr', 'rol', 'ror', 'cmp'])
      expect(carry, m).toContain(m);
    expect(carry).not.toContain('lda');
    expect(names(search(all, 'compare')).slice(0, 3)).toEqual(['cmp', 'cpx', 'cpy']);
    expect(names(search(all, 'compare'))).toEqual(
      expect.arrayContaining(['cmp', 'cpx', 'cpy', 'bcc', 'bcs', 'beq', 'bne']),
    );
  });

  it('finds an address with or without $, in either case', () => {
    for (const q of ['$D020', 'd020', '$d020', 'D020'])
      expect(names(search(all, q))[0], q).toBe('$D020');
    expect(names(search(all, 'fb'))).toContain('$FB');
    expect(names(search(all, '$00fb'))).toContain('$FB');
    expect(names(search(all, 'd02'))).toEqual(expect.arrayContaining(['$D020', '$D021']));
    expect(isExact(search(all, '$d020')[0]!, '$d020')).toBe(true);
  });

  it('finds a landmark by a word', () => {
    expect(names(search(all, 'joystick'))).toContain('$DC00');
    expect(names(search(all, 'border'))).toContain('$D020');
  });

  it('needs every word, and an empty query shows everything', () => {
    expect(names(search(all, 'branch carry'))).toEqual(['bcc', 'bcs']);
    expect(search(all, '  ')).toHaveLength(all.length);
    expect(search(all, 'zzzz')).toEqual([]);
  });
});

describe('introductions and what the learner has met', () => {
  const lessons = loadCourse();
  const intro = introductions(lessons);

  it('names the lesson that introduces an instruction or landmark', () => {
    expect(intro.instructions.get('adc')?.id).toBe('3.1');
    expect(intro.instructions.get('lda')?.id).toBe('0.2');
    expect(intro.addresses.get(0xd020)?.id).toBe('0.3');
  });

  it('counts the lessons opened and the one on screen', () => {
    const p = emptyProgress();
    const l21 = lessons.find((l) => l.id === '2.1')!;
    p.lessons['2.1'] = emptyLessonProgress(l21);
    const met = metLessons(lessons, p, '3.1');
    expect([...met].sort()).toEqual(['2.1', '3.1']);
  });
});

describe('refFor (instruction names and addresses in the lesson text)', () => {
  it('reads a mnemonic at the start of the code, or a landmark address on its own', () => {
    expect(refFor('lda #$05')).toBe('lda');
    expect(refFor('BNE')).toBe('bne');
    expect(refFor('$D020')).toBe('$d020');
    expect(refFor('$fb')).toBe('$fb');
    expect(refFor('ldaa')).toBeNull();
    expect(refFor('* = $0810')).toBeNull();
    expect(refFor('$0811')).toBeNull();
    expect(refFor('loop:')).toBeNull();
  });
});
