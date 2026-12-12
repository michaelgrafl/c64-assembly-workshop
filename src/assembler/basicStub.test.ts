import { describe, expect, test } from 'vitest';
import { assemble, basicStub, basicStubEnd, BASIC_START } from './index.js';

describe('basicStub', () => {
  test('assembles to the BASIC line "10 SYS 2064" at $0801', () => {
    const r = assemble(
      { 'm.asm': basicStub(0x0810) + '        * = $0810\n        rts\n' },
      'm.asm',
    );
    expect(r.diagnostics).toEqual([]);
    // Layout per C64-Wiki "BASIC token": next-line pointer, line number, SYS token $9e, the
    // digits "2064" in PETSCII, a zero byte, then a zero pointer ending the program.
    expect(Array.from(r.prg ?? [])).toEqual([
      0x01,
      0x08, // load address $0801
      0x0b,
      0x08,
      0x0a,
      0x00,
      0x9e,
      0x32,
      0x30,
      0x36,
      0x34,
      0x00, // 10 SYS 2064
      0x00,
      0x00, // end of program at $080b
      0x00,
      0x00,
      0x00, // gap up to $0810
      0x60,
    ]);
  });

  test('works for other addresses and line numbers', () => {
    const r = assemble({ 'm.asm': basicStub(49152, 2026) }, 'm.asm');
    expect(r.ok).toBe(true);
    expect(Array.from(r.segments[0]?.bytes ?? [])).toEqual([
      0x0c, 0x08, 0xea, 0x07, 0x9e, 0x34, 0x39, 0x31, 0x35, 0x32, 0x00, 0x00, 0x00,
    ]);
    expect(basicStubEnd(49152)).toBe(BASIC_START + 13);
  });

  test('rejects addresses inside the stub and bad line numbers', () => {
    expect(() => basicStub(0x0805)).toThrow(RangeError);
    expect(() => basicStub(0x10000)).toThrow(RangeError);
    expect(() => basicStub(0x0810, 64000)).toThrow(RangeError);
    expect(basicStub(basicStubEnd(2061))).toContain('SYS 2061');
  });
});
