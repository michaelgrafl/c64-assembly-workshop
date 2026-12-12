// Decoding instructions from bytes, for the debugger's notes and the trace. Built from the
// assembler's opcode table (src/assembler/opcodes.ts), so the two can never disagree.
import { MODE_SIZE, OPCODES, type Mnemonic, type Mode } from '../../assembler';
import { hex2, hex4 } from '../machine/format';

export interface Decoded {
  pc: number;
  opcode: number;
  /** Lower case; '???' for an opcode outside the official 151. */
  mnemonic: Mnemonic | '???';
  mode: Mode;
  length: number;
  /** The operand: a byte, a 16-bit address, or for branches the target address. */
  operand: number | null;
}

const TABLE = new Map<number, { mnemonic: Mnemonic; mode: Mode }>();
for (const [mnemonic, modes] of Object.entries(OPCODES)) {
  for (const [mode, op] of Object.entries(modes as Partial<Record<Mode, number>>)) {
    TABLE.set(op, { mnemonic: mnemonic as Mnemonic, mode: mode as Mode });
  }
}

/** Decode the instruction at `pc` from its bytes (at least 3 available, or fewer at the end). */
export function decode(pc: number, bytes: ArrayLike<number>): Decoded {
  const opcode = bytes[0] ?? 0;
  const entry = TABLE.get(opcode);
  if (!entry) return { pc, opcode, mnemonic: '???', mode: 'imp', length: 1, operand: null };
  const { mnemonic, mode } = entry;
  const length = MODE_SIZE[mode];
  const lo = bytes[1] ?? 0;
  const hi = bytes[2] ?? 0;
  let operand: number | null = null;
  if (mode === 'rel') operand = (pc + 2 + ((lo << 24) >> 24)) & 0xffff;
  else if (length === 2) operand = lo;
  else if (length === 3) operand = lo | (hi << 8);
  return { pc, opcode, mnemonic, mode, length, operand };
}

export type LabelOf = (addr: number) => string | null;

/** Reverse label lookup from an assembly's labels: the first name per address, locals last. */
export function labelLookup(labels: Record<string, number>): LabelOf {
  const byAddr = new Map<number, string>();
  const names = Object.keys(labels).sort(
    (a, b) => Number(a.includes('.')) - Number(b.includes('.')),
  );
  for (const name of names) {
    const v = labels[name]!;
    if (!byAddr.has(v)) byAddr.set(v, name);
  }
  return (addr) => byAddr.get(addr) ?? null;
}

/** "lda $0400,x", "bne colour", "jsr $ffd2". Labels only replace 16-bit addresses. */
export function formatInstruction(d: Decoded, labelOf: LabelOf = () => null): string {
  const m = d.mnemonic;
  if (d.operand === null) return d.mode === 'acc' ? `${m} a` : m;
  const addr16 = () => labelOf(d.operand!) ?? '$' + hex4(d.operand!);
  const zp = '$' + hex2(d.operand & 0xff);
  switch (d.mode) {
    case 'imm':
      return `${m} #$${hex2(d.operand)}`;
    case 'zp':
      return `${m} ${zp}`;
    case 'zpx':
      return `${m} ${zp},x`;
    case 'zpy':
      return `${m} ${zp},y`;
    case 'abs':
    case 'rel':
      return `${m} ${addr16()}`;
    case 'absx':
      return `${m} ${addr16()},x`;
    case 'absy':
      return `${m} ${addr16()},y`;
    case 'ind':
      return `${m} (${addr16()})`;
    case 'indx':
      return `${m} (${zp},x)`;
    case 'indy':
      return `${m} (${zp}),y`;
    default:
      return m;
  }
}
