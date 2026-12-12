import { describe, expect, test } from 'vitest';
import { assemble } from './index.js';
import { MNEMONICS, OPCODES } from './opcodes.js';

// Every official opcode with its addressing mode and expected bytes. Copied from the
// per-instruction tables of https://www.masswerk.at/6502/6502_instruction_set.html (mode names as
// written there), with $12 as zero-page/immediate operand, $1234 as absolute operand, and branches
// at $1000 to $1012 (offset $10). Independent of the table in opcodes.ts.
const CASES: [string, string, string, number[]][] = [
  ['ADC', 'immediate', 'adc #$12', [0x69, 0x12]],
  ['ADC', 'zeropage', 'adc $12', [0x65, 0x12]],
  ['ADC', 'zeropage,X', 'adc $12,x', [0x75, 0x12]],
  ['ADC', 'absolute', 'adc $1234', [0x6d, 0x34, 0x12]],
  ['ADC', 'absolute,X', 'adc $1234,x', [0x7d, 0x34, 0x12]],
  ['ADC', 'absolute,Y', 'adc $1234,y', [0x79, 0x34, 0x12]],
  ['ADC', '(indirect,X)', 'adc ($12,x)', [0x61, 0x12]],
  ['ADC', '(indirect),Y', 'adc ($12),y', [0x71, 0x12]],
  ['AND', 'immediate', 'and #$12', [0x29, 0x12]],
  ['AND', 'zeropage', 'and $12', [0x25, 0x12]],
  ['AND', 'zeropage,X', 'and $12,x', [0x35, 0x12]],
  ['AND', 'absolute', 'and $1234', [0x2d, 0x34, 0x12]],
  ['AND', 'absolute,X', 'and $1234,x', [0x3d, 0x34, 0x12]],
  ['AND', 'absolute,Y', 'and $1234,y', [0x39, 0x34, 0x12]],
  ['AND', '(indirect,X)', 'and ($12,x)', [0x21, 0x12]],
  ['AND', '(indirect),Y', 'and ($12),y', [0x31, 0x12]],
  ['ASL', 'accumulator', 'asl a', [0x0a]],
  ['ASL', 'zeropage', 'asl $12', [0x06, 0x12]],
  ['ASL', 'zeropage,X', 'asl $12,x', [0x16, 0x12]],
  ['ASL', 'absolute', 'asl $1234', [0x0e, 0x34, 0x12]],
  ['ASL', 'absolute,X', 'asl $1234,x', [0x1e, 0x34, 0x12]],
  ['BCC', 'relative', 'bcc $1012', [0x90, 0x10]],
  ['BCS', 'relative', 'bcs $1012', [0xb0, 0x10]],
  ['BEQ', 'relative', 'beq $1012', [0xf0, 0x10]],
  ['BIT', 'zeropage', 'bit $12', [0x24, 0x12]],
  ['BIT', 'absolute', 'bit $1234', [0x2c, 0x34, 0x12]],
  ['BMI', 'relative', 'bmi $1012', [0x30, 0x10]],
  ['BNE', 'relative', 'bne $1012', [0xd0, 0x10]],
  ['BPL', 'relative', 'bpl $1012', [0x10, 0x10]],
  ['BRK', 'implied', 'brk', [0x00]],
  ['BVC', 'relative', 'bvc $1012', [0x50, 0x10]],
  ['BVS', 'relative', 'bvs $1012', [0x70, 0x10]],
  ['CLC', 'implied', 'clc', [0x18]],
  ['CLD', 'implied', 'cld', [0xd8]],
  ['CLI', 'implied', 'cli', [0x58]],
  ['CLV', 'implied', 'clv', [0xb8]],
  ['CMP', 'immediate', 'cmp #$12', [0xc9, 0x12]],
  ['CMP', 'zeropage', 'cmp $12', [0xc5, 0x12]],
  ['CMP', 'zeropage,X', 'cmp $12,x', [0xd5, 0x12]],
  ['CMP', 'absolute', 'cmp $1234', [0xcd, 0x34, 0x12]],
  ['CMP', 'absolute,X', 'cmp $1234,x', [0xdd, 0x34, 0x12]],
  ['CMP', 'absolute,Y', 'cmp $1234,y', [0xd9, 0x34, 0x12]],
  ['CMP', '(indirect,X)', 'cmp ($12,x)', [0xc1, 0x12]],
  ['CMP', '(indirect),Y', 'cmp ($12),y', [0xd1, 0x12]],
  ['CPX', 'immediate', 'cpx #$12', [0xe0, 0x12]],
  ['CPX', 'zeropage', 'cpx $12', [0xe4, 0x12]],
  ['CPX', 'absolute', 'cpx $1234', [0xec, 0x34, 0x12]],
  ['CPY', 'immediate', 'cpy #$12', [0xc0, 0x12]],
  ['CPY', 'zeropage', 'cpy $12', [0xc4, 0x12]],
  ['CPY', 'absolute', 'cpy $1234', [0xcc, 0x34, 0x12]],
  ['DEC', 'zeropage', 'dec $12', [0xc6, 0x12]],
  ['DEC', 'zeropage,X', 'dec $12,x', [0xd6, 0x12]],
  ['DEC', 'absolute', 'dec $1234', [0xce, 0x34, 0x12]],
  ['DEC', 'absolute,X', 'dec $1234,x', [0xde, 0x34, 0x12]],
  ['DEX', 'implied', 'dex', [0xca]],
  ['DEY', 'implied', 'dey', [0x88]],
  ['EOR', 'immediate', 'eor #$12', [0x49, 0x12]],
  ['EOR', 'zeropage', 'eor $12', [0x45, 0x12]],
  ['EOR', 'zeropage,X', 'eor $12,x', [0x55, 0x12]],
  ['EOR', 'absolute', 'eor $1234', [0x4d, 0x34, 0x12]],
  ['EOR', 'absolute,X', 'eor $1234,x', [0x5d, 0x34, 0x12]],
  ['EOR', 'absolute,Y', 'eor $1234,y', [0x59, 0x34, 0x12]],
  ['EOR', '(indirect,X)', 'eor ($12,x)', [0x41, 0x12]],
  ['EOR', '(indirect),Y', 'eor ($12),y', [0x51, 0x12]],
  ['INC', 'zeropage', 'inc $12', [0xe6, 0x12]],
  ['INC', 'zeropage,X', 'inc $12,x', [0xf6, 0x12]],
  ['INC', 'absolute', 'inc $1234', [0xee, 0x34, 0x12]],
  ['INC', 'absolute,X', 'inc $1234,x', [0xfe, 0x34, 0x12]],
  ['INX', 'implied', 'inx', [0xe8]],
  ['INY', 'implied', 'iny', [0xc8]],
  ['JMP', 'absolute', 'jmp $1234', [0x4c, 0x34, 0x12]],
  ['JMP', 'indirect', 'jmp ($1234)', [0x6c, 0x34, 0x12]],
  ['JSR', 'absolute', 'jsr $1234', [0x20, 0x34, 0x12]],
  ['LDA', 'immediate', 'lda #$12', [0xa9, 0x12]],
  ['LDA', 'zeropage', 'lda $12', [0xa5, 0x12]],
  ['LDA', 'zeropage,X', 'lda $12,x', [0xb5, 0x12]],
  ['LDA', 'absolute', 'lda $1234', [0xad, 0x34, 0x12]],
  ['LDA', 'absolute,X', 'lda $1234,x', [0xbd, 0x34, 0x12]],
  ['LDA', 'absolute,Y', 'lda $1234,y', [0xb9, 0x34, 0x12]],
  ['LDA', '(indirect,X)', 'lda ($12,x)', [0xa1, 0x12]],
  ['LDA', '(indirect),Y', 'lda ($12),y', [0xb1, 0x12]],
  ['LDX', 'immediate', 'ldx #$12', [0xa2, 0x12]],
  ['LDX', 'zeropage', 'ldx $12', [0xa6, 0x12]],
  ['LDX', 'zeropage,Y', 'ldx $12,y', [0xb6, 0x12]],
  ['LDX', 'absolute', 'ldx $1234', [0xae, 0x34, 0x12]],
  ['LDX', 'absolute,Y', 'ldx $1234,y', [0xbe, 0x34, 0x12]],
  ['LDY', 'immediate', 'ldy #$12', [0xa0, 0x12]],
  ['LDY', 'zeropage', 'ldy $12', [0xa4, 0x12]],
  ['LDY', 'zeropage,X', 'ldy $12,x', [0xb4, 0x12]],
  ['LDY', 'absolute', 'ldy $1234', [0xac, 0x34, 0x12]],
  ['LDY', 'absolute,X', 'ldy $1234,x', [0xbc, 0x34, 0x12]],
  ['LSR', 'accumulator', 'lsr a', [0x4a]],
  ['LSR', 'zeropage', 'lsr $12', [0x46, 0x12]],
  ['LSR', 'zeropage,X', 'lsr $12,x', [0x56, 0x12]],
  ['LSR', 'absolute', 'lsr $1234', [0x4e, 0x34, 0x12]],
  ['LSR', 'absolute,X', 'lsr $1234,x', [0x5e, 0x34, 0x12]],
  ['NOP', 'implied', 'nop', [0xea]],
  ['ORA', 'immediate', 'ora #$12', [0x09, 0x12]],
  ['ORA', 'zeropage', 'ora $12', [0x05, 0x12]],
  ['ORA', 'zeropage,X', 'ora $12,x', [0x15, 0x12]],
  ['ORA', 'absolute', 'ora $1234', [0x0d, 0x34, 0x12]],
  ['ORA', 'absolute,X', 'ora $1234,x', [0x1d, 0x34, 0x12]],
  ['ORA', 'absolute,Y', 'ora $1234,y', [0x19, 0x34, 0x12]],
  ['ORA', '(indirect,X)', 'ora ($12,x)', [0x01, 0x12]],
  ['ORA', '(indirect),Y', 'ora ($12),y', [0x11, 0x12]],
  ['PHA', 'implied', 'pha', [0x48]],
  ['PHP', 'implied', 'php', [0x08]],
  ['PLA', 'implied', 'pla', [0x68]],
  ['PLP', 'implied', 'plp', [0x28]],
  ['ROL', 'accumulator', 'rol a', [0x2a]],
  ['ROL', 'zeropage', 'rol $12', [0x26, 0x12]],
  ['ROL', 'zeropage,X', 'rol $12,x', [0x36, 0x12]],
  ['ROL', 'absolute', 'rol $1234', [0x2e, 0x34, 0x12]],
  ['ROL', 'absolute,X', 'rol $1234,x', [0x3e, 0x34, 0x12]],
  ['ROR', 'accumulator', 'ror a', [0x6a]],
  ['ROR', 'zeropage', 'ror $12', [0x66, 0x12]],
  ['ROR', 'zeropage,X', 'ror $12,x', [0x76, 0x12]],
  ['ROR', 'absolute', 'ror $1234', [0x6e, 0x34, 0x12]],
  ['ROR', 'absolute,X', 'ror $1234,x', [0x7e, 0x34, 0x12]],
  ['RTI', 'implied', 'rti', [0x40]],
  ['RTS', 'implied', 'rts', [0x60]],
  ['SBC', 'immediate', 'sbc #$12', [0xe9, 0x12]],
  ['SBC', 'zeropage', 'sbc $12', [0xe5, 0x12]],
  ['SBC', 'zeropage,X', 'sbc $12,x', [0xf5, 0x12]],
  ['SBC', 'absolute', 'sbc $1234', [0xed, 0x34, 0x12]],
  ['SBC', 'absolute,X', 'sbc $1234,x', [0xfd, 0x34, 0x12]],
  ['SBC', 'absolute,Y', 'sbc $1234,y', [0xf9, 0x34, 0x12]],
  ['SBC', '(indirect,X)', 'sbc ($12,x)', [0xe1, 0x12]],
  ['SBC', '(indirect),Y', 'sbc ($12),y', [0xf1, 0x12]],
  ['SEC', 'implied', 'sec', [0x38]],
  ['SED', 'implied', 'sed', [0xf8]],
  ['SEI', 'implied', 'sei', [0x78]],
  ['STA', 'zeropage', 'sta $12', [0x85, 0x12]],
  ['STA', 'zeropage,X', 'sta $12,x', [0x95, 0x12]],
  ['STA', 'absolute', 'sta $1234', [0x8d, 0x34, 0x12]],
  ['STA', 'absolute,X', 'sta $1234,x', [0x9d, 0x34, 0x12]],
  ['STA', 'absolute,Y', 'sta $1234,y', [0x99, 0x34, 0x12]],
  ['STA', '(indirect,X)', 'sta ($12,x)', [0x81, 0x12]],
  ['STA', '(indirect),Y', 'sta ($12),y', [0x91, 0x12]],
  ['STX', 'zeropage', 'stx $12', [0x86, 0x12]],
  ['STX', 'zeropage,Y', 'stx $12,y', [0x96, 0x12]],
  ['STX', 'absolute', 'stx $1234', [0x8e, 0x34, 0x12]],
  ['STY', 'zeropage', 'sty $12', [0x84, 0x12]],
  ['STY', 'zeropage,X', 'sty $12,x', [0x94, 0x12]],
  ['STY', 'absolute', 'sty $1234', [0x8c, 0x34, 0x12]],
  ['TAX', 'implied', 'tax', [0xaa]],
  ['TAY', 'implied', 'tay', [0xa8]],
  ['TSX', 'implied', 'tsx', [0xba]],
  ['TXA', 'implied', 'txa', [0x8a]],
  ['TXS', 'implied', 'txs', [0x9a]],
  ['TYA', 'implied', 'tya', [0x98]],
];

function bytesOf(line: string): number[] {
  const r = assemble({ 't.asm': `        * = $1000\n        ${line}\n` }, 't.asm');
  expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  return Array.from(r.segments[0]?.bytes ?? []);
}

describe('opcode table', () => {
  test('covers all 56 official mnemonics and 151 opcodes', () => {
    expect(CASES).toHaveLength(151);
    expect(new Set(CASES.map((c) => c[0])).size).toBe(56);
    expect(MNEMONICS).toHaveLength(56);
    const codes = Object.values(OPCODES).flatMap((m) => Object.values(m));
    expect(codes).toHaveLength(151);
    expect(new Set(codes).size).toBe(151);
  });

  test.each(CASES)('%s %s: %s', (_m, _mode, line, bytes) => {
    expect(bytesOf(line)).toEqual(bytes);
  });

  test('upper-case mnemonics and registers assemble the same', () => {
    expect(bytesOf('LDA ($12),Y')).toEqual([0xb1, 0x12]);
    expect(bytesOf('STA $1234,X')).toEqual([0x9d, 0x34, 0x12]);
  });

  test('shift and rotate instructions accept both `asl` and `asl a`', () => {
    for (const [mn, code] of [
      ['asl', 0x0a],
      ['lsr', 0x4a],
      ['rol', 0x2a],
      ['ror', 0x6a],
    ] as const) {
      expect(bytesOf(mn)).toEqual([code]);
      expect(bytesOf(`${mn} a`)).toEqual([code]);
      expect(bytesOf(`${mn} A`)).toEqual([code]);
    }
  });
});
