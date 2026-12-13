// The words of the Reference tab (T-078): one plain sentence per instruction, written the way the
// lesson that introduces it explains it (content/README.md has the outline), and one line per
// memory landmark. Opcodes, modes and sizes come from the assembler, cycles and flags from
// timing.ts; nothing here repeats them.
//
// Sources for the instructions no lesson introduces yet (bit, bmi, bpl, brk, bvc, bvs, cli, clv,
// nop, rti, tsx, txs): masswerk.at, "6502 Instruction Set" (the same page as timing.ts). What they
// do to the flags is measured in timing.test.ts; `brk` going through the vector at $FFFE in
// text.test.ts.
import type { Mnemonic, Mode } from '../assembler';

export interface InstructionText {
  /** One sentence for a beginner. Backticks mark code. */
  summary: string;
  /** A second sentence where the lessons add a rule (decimal mode). */
  note?: string;
  /** Extra search words that are not in the sentences. */
  words?: string;
}

export const INSTRUCTION_TEXT: Record<Mnemonic, InstructionText> = {
  adc: {
    summary: 'Adds the byte and the C flag to A: A = A + byte + C. Clear C with `clc` first.',
    note: 'With D set (`sed`, lesson 3.6) it adds in decimal. Trust C, not Z: Z comes from the binary sum.',
    words: 'add plus sum addition',
  },
  and: {
    summary: 'Keeps the bits of A where the byte has a 1 and clears the others (a mask).',
    words: 'mask bits keep',
  },
  asl: {
    summary:
      'Shifts A, or the byte at the address, one bit left: bit 7 falls into C and bit 0 becomes 0, so the value doubles.',
    words: 'shift left multiply times 2',
  },
  bcc: {
    summary:
      'Branches to the label if C is clear. After a compare: the register was less than the value.',
    words: 'branch jump if less lower carry',
  },
  bcs: {
    summary:
      'Branches to the label if C is set. After a compare: the register was greater than or equal to the value.',
    words: 'branch jump if greater equal higher carry',
  },
  beq: {
    summary:
      'Branches to the label if Z is set: the last result was 0, or a compare found both equal.',
    words: 'branch jump if equal zero',
  },
  bit: {
    summary:
      'Tests the byte against A without changing A: Z is set if they have no 1 bit in common, and N and V get bits 7 and 6 of the byte.',
    words: 'test bits',
  },
  bmi: {
    summary: 'Branches to the label if N is set: the last result had bit 7 set ($80–$FF).',
    words: 'branch jump if minus negative',
  },
  bne: {
    summary:
      'Branches to the label if Z is clear: the last result was not 0, or a compare found them different.',
    words: 'branch jump if not equal zero loop',
  },
  bpl: {
    summary: 'Branches to the label if N is clear: the last result had bit 7 clear ($00–$7F).',
    words: 'branch jump if plus negative',
  },
  brk: {
    summary:
      'The byte $00. A software interrupt: pushes the return address and the flags, sets I and jumps to the address stored at $FFFE.',
    words: 'break stop interrupt',
  },
  bvc: {
    summary: 'Branches to the label if V is clear.',
    words: 'jump if overflow clear',
  },
  bvs: {
    summary: 'Branches to the label if V is set.',
    words: 'jump if overflow set',
  },
  clc: {
    summary: 'Clears C, the carry flag. Use it before `adc`.',
    words: 'clear carry',
  },
  cld: {
    summary: 'Clears D: decimal mode off, so `adc` and `sbc` count in binary again.',
    words: 'clear decimal bcd',
  },
  cli: {
    summary: 'Clears I: lets interrupts in again, the opposite of `sei`.',
    words: 'clear interrupt',
  },
  clv: {
    summary: 'Clears V, the overflow flag.',
    words: 'clear overflow',
  },
  cmp: {
    summary:
      'Compares A with the byte: subtracts it, sets N, Z and C from the result and throws the result away. A does not change.',
    words: 'compare',
  },
  cpx: {
    summary:
      'Compares X with the byte: subtracts it, sets N, Z and C from the result and throws the result away. X does not change.',
    words: 'compare',
  },
  cpy: {
    summary:
      'Compares Y with the byte: subtracts it, sets N, Z and C from the result and throws the result away. Y does not change.',
    words: 'compare',
  },
  dec: {
    summary: 'Takes 1 from the byte at the address, no register needed. $00 wraps to $FF.',
    words: 'decrement minus count down',
  },
  dex: {
    summary: 'Takes 1 from X. $00 wraps to $FF.',
    words: 'decrement minus count down',
  },
  dey: {
    summary: 'Takes 1 from Y. $00 wraps to $FF.',
    words: 'decrement minus count down',
  },
  eor: {
    summary: 'Flips the bits of A where the byte has a 1 (exclusive or).',
    words: 'mask bits flip xor',
  },
  inc: {
    summary: 'Adds 1 to the byte at the address, no register needed. $FF wraps to $00.',
    words: 'increment plus count up',
  },
  inx: {
    summary: 'Adds 1 to X. $FF wraps to $00.',
    words: 'increment plus count up',
  },
  iny: {
    summary: 'Adds 1 to Y. $FF wraps to $00.',
    words: 'increment plus count up',
  },
  jmp: {
    summary:
      'Goes to the label, always: a branch without a condition. `jmp ($0314)` goes to the address stored at $0314 and $0315.',
    words: 'jump goto loop',
  },
  jsr: {
    summary:
      'Calls a subroutine: pushes the return address and jumps to the label. The `rts` at its end comes back to the line after the `jsr`.',
    words: 'jump subroutine call stack',
  },
  lda: {
    summary: 'Loads A with the number after `#`, or with the byte at the address.',
    words: 'load',
  },
  ldx: {
    summary: 'Loads X with the number after `#`, or with the byte at the address.',
    words: 'load',
  },
  ldy: {
    summary: 'Loads Y with the number after `#`, or with the byte at the address.',
    words: 'load',
  },
  lsr: {
    summary:
      'Shifts A, or the byte at the address, one bit right: bit 0 falls into C and bit 7 becomes 0, so the value halves.',
    words: 'shift right divide by 2',
  },
  nop: {
    summary: 'Does nothing (no operation). It takes one byte and two cycles.',
    words: 'nothing',
  },
  ora: {
    summary: 'Sets the bits of A where the byte has a 1 and keeps the others (or).',
    words: 'mask bits set or',
  },
  pha: {
    summary: 'Pushes A onto the stack.',
    words: 'push stack save',
  },
  php: {
    summary: 'Pushes the flags onto the stack.',
    words: 'push stack save flags status',
  },
  pla: {
    summary: 'Pulls a byte off the stack into A, and sets N and Z from it.',
    words: 'pull pop stack restore',
  },
  plp: {
    summary: 'Pulls a byte off the stack into the flags.',
    words: 'pull pop stack restore flags status',
  },
  rol: {
    summary:
      'Shifts A, or the byte at the address, one bit left: bit 7 falls into C and the old C comes into bit 0.',
    words: 'rotate left shift',
  },
  ror: {
    summary:
      'Shifts A, or the byte at the address, one bit right: bit 0 falls into C and the old C comes into bit 7.',
    words: 'rotate right shift',
  },
  rti: {
    summary: 'Returns from an interrupt: pulls the flags, then the return address, off the stack.',
    words: 'return interrupt stack',
  },
  rts: {
    summary:
      'Returns from a subroutine to the line after its `jsr`, or from your program to BASIC.',
    words: 'return subroutine stack end',
  },
  sbc: {
    summary:
      'Subtracts the byte from A, and 1 more if C is clear (a borrow): A = A − byte − (1 − C). Set C with `sec` first.',
    note: 'With D set (`sed`, lesson 3.6) it subtracts in decimal. Trust C, not Z: Z comes from the binary result.',
    words: 'subtract minus borrow',
  },
  sec: {
    summary: 'Sets C, the carry flag. Use it before `sbc`.',
    words: 'set carry',
  },
  sed: {
    summary:
      'Sets D: `adc` and `sbc` count in decimal (BCD, one digit per nibble) until `cld` clears it.',
    words: 'set decimal bcd score',
  },
  sei: {
    summary: 'Sets I: turns interrupts off, such as the KERNAL’s, which runs sixty times a second.',
    words: 'set interrupt disable',
  },
  sta: {
    summary: 'Stores A into memory at the address. A and the flags do not change.',
    words: 'store write save',
  },
  stx: {
    summary: 'Stores X into memory at the address. X and the flags do not change.',
    words: 'store write save',
  },
  sty: {
    summary: 'Stores Y into memory at the address. Y and the flags do not change.',
    words: 'store write save',
  },
  tax: {
    summary: 'Copies A into X. A stays as it was.',
    words: 'transfer copy move',
  },
  tay: {
    summary: 'Copies A into Y. A stays as it was.',
    words: 'transfer copy move',
  },
  tsx: {
    summary: 'Copies the stack pointer SP into X.',
    words: 'transfer copy stack pointer',
  },
  txa: {
    summary: 'Copies X into A. X stays as it was.',
    words: 'transfer copy move',
  },
  txs: {
    summary: 'Copies X into the stack pointer SP. The flags do not change.',
    words: 'transfer copy stack pointer',
  },
  tya: {
    summary: 'Copies Y into A. Y stays as it was.',
    words: 'transfer copy move',
  },
};

/** Addressing modes in plain words, as lesson 1.2 and later name them. */
export const MODE_LABEL: Record<Mode, string> = {
  imp: 'implied',
  acc: 'accumulator',
  imm: 'immediate',
  zp: 'zero page',
  zpx: 'zero page,X',
  zpy: 'zero page,Y',
  abs: 'absolute',
  absx: 'absolute,X',
  absy: 'absolute,Y',
  ind: 'indirect',
  indx: '(zp,X)',
  indy: '(zp),Y',
  rel: 'relative',
};

/**
 * An example of each mode as our assembler takes it (docs/assembler.md, "Instructions"), with the
 * addresses the lessons use. `text.test.ts` assembles every one and checks its opcode.
 */
export function modeSyntax(m: Mnemonic, mode: Mode): string {
  switch (mode) {
    case 'imp':
      return m;
    case 'acc':
      return m;
    case 'imm':
      return `${m} #$0f`;
    case 'zp':
      return `${m} $fb`;
    case 'zpx':
      return `${m} $fb,x`;
    case 'zpy':
      return `${m} $fb,y`;
    case 'abs':
      if (m === 'jmp') return 'jmp loop';
      if (m === 'jsr') return 'jsr plot';
      return `${m} $c000`;
    case 'absx':
      return `${m} $0400,x`;
    case 'absy':
      return `${m} $0400,y`;
    case 'ind':
      return `${m} ($0314)`;
    case 'indx':
      return `${m} ($fb,x)`;
    case 'indy':
      return `${m} ($fb),y`;
    case 'rel':
      return `${m} loop`;
  }
}

/**
 * One line per memory landmark (`LANDMARKS` in src/course/modules.ts), in the words of the lesson
 * that introduces it. Landmarks no lesson introduces yet get a line that only restates what
 * modules.ts says (and checks) about them. A landmark missing here shows its name alone.
 */
export const LANDMARK_TEXT: Record<number, string> = {
  0x0810: 'Where the course’s programs start (`* = $0810`): the CPU reads your bytes from here on.',
  0xd020: 'The border colour: a number from 0 to 15. Only 4 bits are kept.',
  0xd021: 'The background colour of the screen: a number from 0 to 15.',
  0xc000: '$C000–$CFFF: 4 KB of RAM that BASIC leaves free for you. Game variables live here.',
  0x00fb:
    '$FB–$FE: zero-page bytes BASIC and the KERNAL leave unused. `plot` uses $FB–$FD; $FE is free.',
  0x0400: 'Screen RAM, $0400–$07E7: one screen code per character cell, at row × 40 + column.',
  0xd800:
    'Colour RAM: the colour of each character cell, laid out like screen RAM ($D800 + row × 40 + column).',
  0x0100: 'The stack, $0100–$01FF: `pha` and `jsr` push here, SP counts down.',
  0xd012:
    'The raster line the beam is on. Lines 256–311 read as 0–55; bit 7 of $D011 is the 9th bit.',
  0xdc00:
    'Joystick 2: bits 0–4 are up, down, left, right and fire, 0 while held. Also selects the keyboard line.',
  0xdc01: 'The keyboard: the keys of the line selected in $DC00, a bit at 0 while its key is held.',
  0xd000: 'The VIC-II register for sprite 0’s X position.',
  0xd015: 'The VIC-II register that switches sprites on, one bit per sprite.',
  0xd027: 'Sprite 0’s colour, 0 to 15. Sprite n’s is at $D027 + n.',
  0xd010: 'Bit 8 of each sprite’s X, one bit per sprite: set, the sprite’s X is 256 more.',
  0x07f8: 'The sprite pointers: the last 8 bytes of the 1 KB of screen RAM, one per sprite.',
  0x0314: 'The IRQ vector: the address the KERNAL’s interrupt jumps through.',
  0xd019:
    'The VIC-II’s interrupt register: bit 0 is set when the raster interrupt’s line came. A handler writes a 1 there to say “seen”.',
  0xd01f:
    'Sprites touching characters: bit n is set when a pixel of sprite n was drawn over a character’s pixel. Reading it clears it.',
  0xd018:
    'Where the VIC-II reads the screen and the characters: bits 1–3 × $0800 is the character set’s address.',
  0xd400:
    'The first SID register: the low byte of voice 1’s frequency value. The high byte is at $D401. The registers cannot be read back.',
  0xd404:
    'Voice 1’s control register: bit 0 is the gate, bits 4 to 7 pick triangle, sawtooth, pulse, noise.',
  0xd405:
    'Voice 1’s envelope: attack (upper 4 bits) and decay. $D406 has sustain (upper 4 bits) and release.',
  0xd418: 'The SID’s volume, 0 to 15, in the low 4 bits.',
};
