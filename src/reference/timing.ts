// Cycles and flags of the 56 official NMOS 6502 instructions, for the Reference tab (T-078).
//
// Generated from the per-instruction tables of "6502 Instruction Set" by Norbert Landsteiner,
// https://www.masswerk.at/6502/6502_instruction_set.html (fetched 2026-12-12): the "flags" table
// (N Z C I D V) and the "cycles" column with its footnotes (* add 1 if a page boundary is
// crossed; ** add 1 if the branch is taken to the same page, 2 if to a different page). Opcodes,
// modes and sizes are not repeated here: they come from the assembler (`src/assembler/opcodes.ts`).
// `timing.test.ts` measures every entry in the emulator. Do not edit by hand.
import type { Mnemonic, Mode } from '../assembler';

/**
 * How an instruction leaves one flag. `result`: set or cleared by the result (masswerk "+");
 * `set`/`clear`: always 1 or 0; `bit7`/`bit6`: copied from bit 7 or 6 of the byte read (bit).
 * A flag that is not listed stays as it was.
 */
export type FlagEffect = 'result' | 'set' | 'clear' | 'bit7' | 'bit6';
export type FlagName = 'n' | 'z' | 'c' | 'i' | 'd' | 'v';
/** `stack`: every flag is pulled from the stack (plp, rti). */
export type Flags = Partial<Record<FlagName, FlagEffect>> | 'stack';
/** `page`: +1 when the indexed address is on another page; `branch`: +1 taken, +2 taken to another page. */
export type Extra = 'page' | 'branch';
export type Cycles = readonly [base: number, extra?: Extra];

export interface Timing {
  flags: Flags;
  cycles: Partial<Record<Mode, Cycles>>;
}

// prettier-ignore
export const TIMING: Record<Mnemonic, Timing> = {
  adc: { flags: { n: 'result', z: 'result', c: 'result', v: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  and: { flags: { n: 'result', z: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  asl: { flags: { n: 'result', z: 'result', c: 'result' }, cycles: { acc: [2], zp: [5], zpx: [6], abs: [6], absx: [7] } },
  bcc: { flags: {}, cycles: { rel: [2, 'branch'] } },
  bcs: { flags: {}, cycles: { rel: [2, 'branch'] } },
  beq: { flags: {}, cycles: { rel: [2, 'branch'] } },
  bit: { flags: { n: 'bit7', z: 'result', v: 'bit6' }, cycles: { zp: [3], abs: [4] } },
  bmi: { flags: {}, cycles: { rel: [2, 'branch'] } },
  bne: { flags: {}, cycles: { rel: [2, 'branch'] } },
  bpl: { flags: {}, cycles: { rel: [2, 'branch'] } },
  brk: { flags: { i: 'set' }, cycles: { imp: [7] } },
  bvc: { flags: {}, cycles: { rel: [2, 'branch'] } },
  bvs: { flags: {}, cycles: { rel: [2, 'branch'] } },
  clc: { flags: { c: 'clear' }, cycles: { imp: [2] } },
  cld: { flags: { d: 'clear' }, cycles: { imp: [2] } },
  cli: { flags: { i: 'clear' }, cycles: { imp: [2] } },
  clv: { flags: { v: 'clear' }, cycles: { imp: [2] } },
  cmp: { flags: { n: 'result', z: 'result', c: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  cpx: { flags: { n: 'result', z: 'result', c: 'result' }, cycles: { imm: [2], zp: [3], abs: [4] } },
  cpy: { flags: { n: 'result', z: 'result', c: 'result' }, cycles: { imm: [2], zp: [3], abs: [4] } },
  dec: { flags: { n: 'result', z: 'result' }, cycles: { zp: [5], zpx: [6], abs: [6], absx: [7] } },
  dex: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  dey: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  eor: { flags: { n: 'result', z: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  inc: { flags: { n: 'result', z: 'result' }, cycles: { zp: [5], zpx: [6], abs: [6], absx: [7] } },
  inx: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  iny: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  jmp: { flags: {}, cycles: { abs: [3], ind: [5] } },
  jsr: { flags: {}, cycles: { abs: [6] } },
  lda: { flags: { n: 'result', z: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  ldx: { flags: { n: 'result', z: 'result' }, cycles: { imm: [2], zp: [3], zpy: [4], abs: [4], absy: [4, 'page'] } },
  ldy: { flags: { n: 'result', z: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'] } },
  lsr: { flags: { n: 'clear', z: 'result', c: 'result' }, cycles: { acc: [2], zp: [5], zpx: [6], abs: [6], absx: [7] } },
  nop: { flags: {}, cycles: { imp: [2] } },
  ora: { flags: { n: 'result', z: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  pha: { flags: {}, cycles: { imp: [3] } },
  php: { flags: {}, cycles: { imp: [3] } },
  pla: { flags: { n: 'result', z: 'result' }, cycles: { imp: [4] } },
  plp: { flags: 'stack', cycles: { imp: [4] } },
  rol: { flags: { n: 'result', z: 'result', c: 'result' }, cycles: { acc: [2], zp: [5], zpx: [6], abs: [6], absx: [7] } },
  ror: { flags: { n: 'result', z: 'result', c: 'result' }, cycles: { acc: [2], zp: [5], zpx: [6], abs: [6], absx: [7] } },
  rti: { flags: 'stack', cycles: { imp: [6] } },
  rts: { flags: {}, cycles: { imp: [6] } },
  sbc: { flags: { n: 'result', z: 'result', c: 'result', v: 'result' }, cycles: { imm: [2], zp: [3], zpx: [4], abs: [4], absx: [4, 'page'], absy: [4, 'page'], indx: [6], indy: [5, 'page'] } },
  sec: { flags: { c: 'set' }, cycles: { imp: [2] } },
  sed: { flags: { d: 'set' }, cycles: { imp: [2] } },
  sei: { flags: { i: 'set' }, cycles: { imp: [2] } },
  sta: { flags: {}, cycles: { zp: [3], zpx: [4], abs: [4], absx: [5], absy: [5], indx: [6], indy: [6] } },
  stx: { flags: {}, cycles: { zp: [3], zpy: [4], abs: [4] } },
  sty: { flags: {}, cycles: { zp: [3], zpx: [4], abs: [4] } },
  tax: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  tay: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  tsx: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  txa: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
  txs: { flags: {}, cycles: { imp: [2] } },
  tya: { flags: { n: 'result', z: 'result' }, cycles: { imp: [2] } },
};
