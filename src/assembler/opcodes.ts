// The official NMOS 6502 instruction set: 56 mnemonics, 151 opcodes.
//
// Generated from the per-instruction tables of "6502 Instruction Set" by Norbert Landsteiner,
// https://www.masswerk.at/6502/6502_instruction_set.html (fetched 2026-12-12), and checked
// against the "Standard 6502 opcodes" table of the 64tass v1.60 reference manual,
// https://tass64.sourceforge.net/ (same opcode set for every mnemonic). Do not edit by hand;
// `opcodes.test.ts` holds an independent copy of the expected bytes.

/**
 * Addressing modes. `imp` implied, `acc` accumulator, `imm` immediate (#), `zp` zero page,
 * `zpx`/`zpy` zero page indexed, `abs` absolute, `absx`/`absy` absolute indexed, `ind` indirect
 * (jmp only), `indx` (zp,x), `indy` (zp),y, `rel` relative (branches).
 */
export type Mode =
  | 'imp'
  | 'acc'
  | 'imm'
  | 'zp'
  | 'zpx'
  | 'zpy'
  | 'abs'
  | 'absx'
  | 'absy'
  | 'ind'
  | 'indx'
  | 'indy'
  | 'rel';

export type Mnemonic = keyof typeof OPCODES;

export const OPCODES = {
  adc: {
    imm: 0x69,
    zp: 0x65,
    zpx: 0x75,
    abs: 0x6d,
    absx: 0x7d,
    absy: 0x79,
    indx: 0x61,
    indy: 0x71,
  },
  and: {
    imm: 0x29,
    zp: 0x25,
    zpx: 0x35,
    abs: 0x2d,
    absx: 0x3d,
    absy: 0x39,
    indx: 0x21,
    indy: 0x31,
  },
  asl: { acc: 0x0a, zp: 0x06, zpx: 0x16, abs: 0x0e, absx: 0x1e },
  bcc: { rel: 0x90 },
  bcs: { rel: 0xb0 },
  beq: { rel: 0xf0 },
  bit: { zp: 0x24, abs: 0x2c },
  bmi: { rel: 0x30 },
  bne: { rel: 0xd0 },
  bpl: { rel: 0x10 },
  brk: { imp: 0x00 },
  bvc: { rel: 0x50 },
  bvs: { rel: 0x70 },
  clc: { imp: 0x18 },
  cld: { imp: 0xd8 },
  cli: { imp: 0x58 },
  clv: { imp: 0xb8 },
  cmp: {
    imm: 0xc9,
    zp: 0xc5,
    zpx: 0xd5,
    abs: 0xcd,
    absx: 0xdd,
    absy: 0xd9,
    indx: 0xc1,
    indy: 0xd1,
  },
  cpx: { imm: 0xe0, zp: 0xe4, abs: 0xec },
  cpy: { imm: 0xc0, zp: 0xc4, abs: 0xcc },
  dec: { zp: 0xc6, zpx: 0xd6, abs: 0xce, absx: 0xde },
  dex: { imp: 0xca },
  dey: { imp: 0x88 },
  eor: {
    imm: 0x49,
    zp: 0x45,
    zpx: 0x55,
    abs: 0x4d,
    absx: 0x5d,
    absy: 0x59,
    indx: 0x41,
    indy: 0x51,
  },
  inc: { zp: 0xe6, zpx: 0xf6, abs: 0xee, absx: 0xfe },
  inx: { imp: 0xe8 },
  iny: { imp: 0xc8 },
  jmp: { abs: 0x4c, ind: 0x6c },
  jsr: { abs: 0x20 },
  lda: {
    imm: 0xa9,
    zp: 0xa5,
    zpx: 0xb5,
    abs: 0xad,
    absx: 0xbd,
    absy: 0xb9,
    indx: 0xa1,
    indy: 0xb1,
  },
  ldx: { imm: 0xa2, zp: 0xa6, zpy: 0xb6, abs: 0xae, absy: 0xbe },
  ldy: { imm: 0xa0, zp: 0xa4, zpx: 0xb4, abs: 0xac, absx: 0xbc },
  lsr: { acc: 0x4a, zp: 0x46, zpx: 0x56, abs: 0x4e, absx: 0x5e },
  nop: { imp: 0xea },
  ora: {
    imm: 0x09,
    zp: 0x05,
    zpx: 0x15,
    abs: 0x0d,
    absx: 0x1d,
    absy: 0x19,
    indx: 0x01,
    indy: 0x11,
  },
  pha: { imp: 0x48 },
  php: { imp: 0x08 },
  pla: { imp: 0x68 },
  plp: { imp: 0x28 },
  rol: { acc: 0x2a, zp: 0x26, zpx: 0x36, abs: 0x2e, absx: 0x3e },
  ror: { acc: 0x6a, zp: 0x66, zpx: 0x76, abs: 0x6e, absx: 0x7e },
  rti: { imp: 0x40 },
  rts: { imp: 0x60 },
  sbc: {
    imm: 0xe9,
    zp: 0xe5,
    zpx: 0xf5,
    abs: 0xed,
    absx: 0xfd,
    absy: 0xf9,
    indx: 0xe1,
    indy: 0xf1,
  },
  sec: { imp: 0x38 },
  sed: { imp: 0xf8 },
  sei: { imp: 0x78 },
  sta: { zp: 0x85, zpx: 0x95, abs: 0x8d, absx: 0x9d, absy: 0x99, indx: 0x81, indy: 0x91 },
  stx: { zp: 0x86, zpy: 0x96, abs: 0x8e },
  sty: { zp: 0x84, zpx: 0x94, abs: 0x8c },
  tax: { imp: 0xaa },
  tay: { imp: 0xa8 },
  tsx: { imp: 0xba },
  txa: { imp: 0x8a },
  txs: { imp: 0x9a },
  tya: { imp: 0x98 },
} as const satisfies Record<string, Partial<Record<Mode, number>>>;

/** Instruction length in bytes for each mode. */
export const MODE_SIZE: Record<Mode, number> = {
  imp: 1,
  acc: 1,
  imm: 2,
  zp: 2,
  zpx: 2,
  zpy: 2,
  abs: 3,
  absx: 3,
  absy: 3,
  ind: 3,
  indx: 2,
  indy: 2,
  rel: 2,
};

export const MNEMONICS: readonly string[] = Object.keys(OPCODES);

export function isMnemonic(name: string): name is Mnemonic {
  return Object.prototype.hasOwnProperty.call(OPCODES, name.toLowerCase());
}

export function opcodeFor(mnemonic: Mnemonic, mode: Mode): number | undefined {
  return (OPCODES[mnemonic] as Partial<Record<Mode, number>>)[mode];
}

export function modesOf(mnemonic: Mnemonic): Mode[] {
  return Object.keys(OPCODES[mnemonic]) as Mode[];
}

export const BRANCHES = new Set(['bcc', 'bcs', 'beq', 'bmi', 'bne', 'bpl', 'bvc', 'bvs']);

/** The branch with the opposite condition, for "branch out of range" suggestions. */
export const INVERSE_BRANCH: Record<string, string> = {
  bcc: 'bcs',
  bcs: 'bcc',
  beq: 'bne',
  bne: 'beq',
  bmi: 'bpl',
  bpl: 'bmi',
  bvc: 'bvs',
  bvs: 'bvc',
};
