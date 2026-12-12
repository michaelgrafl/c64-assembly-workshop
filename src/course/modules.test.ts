// The course map's data: modules, landmarks and what each lesson says it introduces, checked
// against the lessons' own programs and text, and the KERNAL ROM.
import { describe, expect, it } from 'vitest';
import { MNEMONICS, assemble } from '../assembler';
import { loadRoms } from '../emulator/roms-node';
import { loadCourse } from './content';
import type { Lesson } from './lesson';
import { LANDMARKS, MODULES } from './modules';

const lessons = loadCourse();

/** Every instruction in the lesson's .asm files (from the assembler's listing). */
function instructionsUsed(lesson: Lesson): Set<string> {
  const used = new Set<string>();
  for (const name of Object.keys(lesson.files)) {
    const r = assemble(lesson.files, name);
    for (const line of r.listing) if (line.file === name && line.mnemonic) used.add(line.mnemonic);
  }
  return used;
}

/** The lesson text (front matter left out), lower case. */
const lessonText = (l: Lesson) => l.sections.map((s) => s.markdown.toLowerCase()).join('\n');

describe('modules', () => {
  it('lists modules 0 to 10 and the Pong milestone after module 6', () => {
    expect(MODULES.map((m) => m.id)).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      'pong',
      '7',
      '8',
      '9',
      '10',
    ]);
  });

  it('every lesson belongs to a listed module', () => {
    const numbers = MODULES.map((m) => m.number);
    for (const l of lessons) expect(numbers, l.id).toContain(l.module);
  });
});

describe('introduced instructions and landmarks', () => {
  const introducedIn = new Map<string, Lesson>();
  for (const l of lessons) for (const m of l.introduces.instructions) introducedIn.set(m, l);

  it('reads the instructions from the programs', () => {
    const used = instructionsUsed(lessons.find((l) => l.id === '2.2')!);
    expect([...used].sort()).toEqual([
      'bcc',
      'cpx',
      'cpy',
      'inx',
      'iny',
      'ldx',
      'ldy',
      'rts',
      'stx',
      'sty',
    ]);
  });

  it('each instruction is introduced by one lesson at most', () => {
    const all = lessons.flatMap((l) => l.introduces.instructions);
    expect(all.length).toBe(new Set(all).size);
    expect(all.every((m) => MNEMONICS.includes(m))).toBe(true);
  });

  it.each(lessons.map((l) => [l.id, l] as const))(
    '%s uses only instructions introduced by it or an earlier lesson',
    (_, lesson) => {
      const index = lessons.indexOf(lesson);
      for (const m of instructionsUsed(lesson)) {
        const by = introducedIn.get(m);
        expect(by, `${lesson.dir} uses ${m}, which no lesson introduces`).toBeDefined();
        expect(
          lessons.indexOf(by!),
          `${lesson.dir} uses ${m}, introduced later in ${by!.id}`,
        ).toBeLessThanOrEqual(index);
      }
    },
  );

  it.each(lessons.map((l) => [l.id, l] as const))(
    '%s explains what it introduces in its text',
    (_, lesson) => {
      const text = lessonText(lesson);
      for (const m of lesson.introduces.instructions) {
        expect(text, `${lesson.dir}: ${m}`).toMatch(new RegExp(`\`${m}\\b`));
      }
      for (const a of lesson.introduces.addresses) {
        const hex = a < 0x100 ? a.toString(16).padStart(2, '0') : a.toString(16).padStart(4, '0');
        expect(text, `${lesson.dir}: $${hex}`).toMatch(new RegExp(`\\$${hex}\\b`));
      }
    },
  );

  it('every introduced address is a landmark, introduced once', () => {
    const all = lessons.flatMap((l) => l.introduces.addresses);
    expect(all.length).toBe(new Set(all).size);
    const known = LANDMARKS.map((m) => m.address);
    for (const a of all) expect(known, `$${a.toString(16)}`).toContain(a);
    expect(known.length).toBe(new Set(known).size);
  });

  it('the KERNAL IRQ handler jumps through the vector at $0314', async () => {
    // KERNAL ROM covers $E000-$FFFF; $FFFE/$FFFF hold the CPU's IRQ vector.
    const { kernal } = await loadRoms();
    const rd = (a: number) => kernal[a - 0xe000]!;
    const handler = rd(0xfffe) | (rd(0xffff) << 8);
    const code = [...kernal.subarray(handler - 0xe000, handler - 0xe000 + 32)];
    const jmp = code.findIndex(
      (b, i) => b === 0x6c && code[i + 1] === 0x14 && code[i + 2] === 0x03,
    );
    expect(jmp, `JMP ($0314) in the handler at $${handler.toString(16)}`).toBeGreaterThanOrEqual(0);
  });
});
