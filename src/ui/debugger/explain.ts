// What the instruction the CPU is paused on will do, worked out from the registers and memory the
// status carries, and said in a sentence for a beginner ("the 'paused here' note").
//
// `predict` is checked against the emulator in explain.test.ts: for every instruction of a test
// program it must agree with what the machine then does (next PC, registers, flags, writes).
import type { CpuState } from '../../emulator';
import { hex2, hex4 } from '../machine/format';
import { formatInstruction, type Decoded, type LabelOf } from './disasm';

/** A byte of memory as the status shows it, or null if the status does not include it. */
export type Peek = (addr: number) => number | null;

export type Flag = 'N' | 'V' | 'B' | 'D' | 'I' | 'Z' | 'C';
const FLAG_BIT: Record<Flag, number> = { N: 7, V: 6, B: 4, D: 3, I: 2, Z: 1, C: 0 };
export const flag = (p: number, f: Flag): 0 | 1 => ((p >> FLAG_BIT[f]) & 1) as 0 | 1;

export interface Prediction {
  /** The address the instruction reads or writes, and how it is formed ("$0400 + X"). */
  ea?: { addr: number; how: string };
  /** The value it reads (the immediate, or the byte at `ea`), if known. */
  value?: number;
  /** PC after the instruction, if known. */
  next?: number;
  /** Branches: whether it is taken. */
  taken?: boolean;
  regs?: Partial<Record<'a' | 'x' | 'y' | 'sp', number>>;
  flags?: Partial<Record<Flag, 0 | 1>>;
  write?: { addr: number; value: number };
}

const $2 = (n: number) => '$' + hex2(n);
const $4 = (n: number) => '$' + hex4(n);
const REG = { a: 'A', x: 'X', y: 'Y' } as const;
const BRANCH_FLAG: Record<string, [Flag, 0 | 1]> = {
  bpl: ['N', 0],
  bmi: ['N', 1],
  bvc: ['V', 0],
  bvs: ['V', 1],
  bcc: ['C', 0],
  bcs: ['C', 1],
  bne: ['Z', 0],
  beq: ['Z', 1],
};
const nz = (v: number) => ({ N: ((v >> 7) & 1) as 0 | 1, Z: (v === 0 ? 1 : 0) as 0 | 1 });

/** The effective address of a memory operand, or null if it needs memory the status lacks. */
export function effectiveAddress(
  d: Decoded,
  cpu: CpuState,
  peek: Peek,
): { addr: number; how: string } | null {
  const op = d.operand ?? 0;
  const word = (lo: number | null, hi: number | null) =>
    lo === null || hi === null ? null : lo | (hi << 8);
  switch (d.mode) {
    case 'zp':
    case 'abs':
      return { addr: op, how: '' };
    case 'zpx':
      return { addr: (op + cpu.x) & 0xff, how: `${$2(op)} + X (wraps in page 0)` };
    case 'zpy':
      return { addr: (op + cpu.y) & 0xff, how: `${$2(op)} + Y (wraps in page 0)` };
    case 'absx':
      return { addr: (op + cpu.x) & 0xffff, how: `${$4(op)} + X` };
    case 'absy':
      return { addr: (op + cpu.y) & 0xffff, how: `${$4(op)} + Y` };
    case 'indx': {
      const ptr = (op + cpu.x) & 0xff;
      const a = word(peek(ptr), peek((ptr + 1) & 0xff));
      return a === null
        ? null
        : { addr: a, how: `the address stored at ${$2(ptr)} (${$2(op)} + X)` };
    }
    case 'indy': {
      const base = word(peek(op), peek((op + 1) & 0xff));
      return base === null
        ? null
        : { addr: (base + cpu.y) & 0xffff, how: `the address at ${$2(op)} (${$4(base)}) + Y` };
    }
    case 'ind': {
      // The NMOS 6502 does not carry into the high byte: jmp ($xxFF) reads $xxFF and $xx00.
      const a = word(peek(op), peek((op & 0xff00) | ((op + 1) & 0xff)));
      return a === null ? null : { addr: a, how: `the address stored at ${$4(op)}` };
    }
    default:
      return null;
  }
}

export function predict(d: Decoded, cpu: CpuState, peek: Peek): Prediction {
  const m = d.mnemonic;
  const p: Prediction = {};
  const after = (d.pc + d.length) & 0xffff;
  const ea = effectiveAddress(d, cpu, peek);
  if (ea) p.ea = ea;
  const memValue = ea ? peek(ea.addr) : null;
  const value = d.mode === 'imm' ? d.operand! : memValue;
  if (value !== null && value !== undefined && (d.mode === 'imm' || ea)) p.value = value;
  const C = flag(cpu.flags, 'C');
  const stackTop = (i: number) => peek(0x100 + ((cpu.sp + i) & 0xff));
  p.next = after;

  switch (m) {
    case 'lda':
    case 'ldx':
    case 'ldy':
      if (p.value !== undefined) {
        p.regs = { [m[2]!]: p.value };
        p.flags = nz(p.value);
      }
      break;
    case 'sta':
    case 'stx':
    case 'sty':
      if (ea) p.write = { addr: ea.addr, value: cpu[m[2] as 'a' | 'x' | 'y'] };
      break;
    case 'tax':
    case 'tay':
    case 'txa':
    case 'tya': {
      const v = cpu[m[1] as 'a' | 'x' | 'y'];
      p.regs = { [m[2]!]: v };
      p.flags = nz(v);
      break;
    }
    case 'tsx':
      p.regs = { x: cpu.sp };
      p.flags = nz(cpu.sp);
      break;
    case 'txs':
      p.regs = { sp: cpu.x };
      break;
    case 'inx':
    case 'iny':
    case 'dex':
    case 'dey': {
      const r = m[2] as 'x' | 'y';
      const v = (cpu[r] + (m[0] === 'i' ? 1 : -1)) & 0xff;
      p.regs = { [r]: v };
      p.flags = nz(v);
      break;
    }
    case 'inc':
    case 'dec':
      if (ea && memValue !== null) {
        const v = (memValue + (m === 'inc' ? 1 : -1)) & 0xff;
        p.write = { addr: ea.addr, value: v };
        p.flags = nz(v);
      }
      break;
    case 'cmp':
    case 'cpx':
    case 'cpy':
      if (p.value !== undefined) {
        const r = cpu[m === 'cmp' ? 'a' : (m[2] as 'x' | 'y')];
        const diff = (r - p.value) & 0xff;
        p.flags = { ...nz(diff), C: r >= p.value ? 1 : 0 };
      }
      break;
    case 'and':
    case 'ora':
    case 'eor':
      if (p.value !== undefined) {
        const v = m === 'and' ? cpu.a & p.value : m === 'ora' ? cpu.a | p.value : cpu.a ^ p.value;
        p.regs = { a: v };
        p.flags = nz(v);
      }
      break;
    case 'adc':
    case 'sbc':
      if (p.value !== undefined && !flag(cpu.flags, 'D')) {
        const operand = m === 'adc' ? p.value : p.value ^ 0xff;
        const sum = cpu.a + operand + C;
        const v = sum & 0xff;
        p.regs = { a: v };
        p.flags = {
          ...nz(v),
          C: sum > 0xff ? 1 : 0,
          V: (~(cpu.a ^ operand) & (cpu.a ^ v) & 0x80 ? 1 : 0) as 0 | 1,
        };
      }
      break;
    case 'asl':
    case 'lsr':
    case 'rol':
    case 'ror': {
      const v0 = d.mode === 'acc' ? cpu.a : memValue;
      if (v0 === null) break;
      const left = m === 'asl' || m === 'rol';
      const carryIn = m === 'rol' || m === 'ror' ? C : 0;
      const v = left ? ((v0 << 1) | carryIn) & 0xff : (v0 >> 1) | (carryIn << 7);
      p.flags = { ...nz(v), C: (left ? v0 >> 7 : v0 & 1) as 0 | 1 };
      if (d.mode === 'acc') p.regs = { a: v };
      else if (ea) p.write = { addr: ea.addr, value: v };
      break;
    }
    case 'bit':
      if (p.value !== undefined) {
        p.flags = {
          Z: cpu.a & p.value ? 0 : 1,
          N: ((p.value >> 7) & 1) as 0 | 1,
          V: ((p.value >> 6) & 1) as 0 | 1,
        };
      }
      break;
    case 'clc':
    case 'cld':
    case 'cli':
    case 'clv':
      p.flags = { [m[2]!.toUpperCase()]: 0 };
      break;
    case 'sec':
    case 'sed':
    case 'sei':
      p.flags = { [m[2]!.toUpperCase()]: 1 };
      break;
    case 'pha':
    case 'php':
      p.write = {
        addr: 0x100 + cpu.sp,
        // PHP pushes P with B (bit 4) and bit 5 set.
        value: m === 'pha' ? cpu.a : cpu.flags | 0x30,
      };
      p.regs = { sp: (cpu.sp - 1) & 0xff };
      break;
    case 'pla': {
      const v = stackTop(1);
      p.regs = { sp: (cpu.sp + 1) & 0xff, ...(v !== null ? { a: v } : {}) };
      if (v !== null) p.flags = nz(v);
      break;
    }
    case 'plp':
      p.regs = { sp: (cpu.sp + 1) & 0xff };
      break;
    case 'jmp':
      if (d.mode === 'abs') p.next = d.operand!;
      else if (ea) p.next = ea.addr;
      else delete p.next;
      delete p.ea;
      if (d.mode === 'ind' && ea) p.ea = ea;
      break;
    case 'jsr':
      p.next = d.operand!;
      p.regs = { sp: (cpu.sp - 2) & 0xff };
      delete p.ea;
      break;
    case 'rts': {
      const lo = stackTop(1);
      const hi = stackTop(2);
      if (lo !== null && hi !== null) p.next = ((lo | (hi << 8)) + 1) & 0xffff;
      else delete p.next;
      p.regs = { sp: (cpu.sp + 2) & 0xff };
      break;
    }
    case 'rti': {
      const lo = stackTop(2);
      const hi = stackTop(3);
      if (lo !== null && hi !== null) p.next = lo | (hi << 8);
      else delete p.next;
      p.regs = { sp: (cpu.sp + 3) & 0xff };
      break;
    }
    case 'brk':
      delete p.next;
      break;
    case 'bpl':
    case 'bmi':
    case 'bvc':
    case 'bvs':
    case 'bcc':
    case 'bcs':
    case 'bne':
    case 'beq': {
      const [f, when] = BRANCH_FLAG[m]!;
      p.taken = flag(cpu.flags, f) === when;
      p.next = p.taken ? d.operand! : after;
      break;
    }
    case '???':
      delete p.next;
      break;
  }
  return p;
}

const name = (addr: number, labelOf: LabelOf) => {
  const l = labelOf(addr);
  return l ? `${l} (${$4(addr)})` : $4(addr);
};

/** One or two sentences about what the instruction at the PC is about to do. */
export function explain(d: Decoded, cpu: CpuState, peek: Peek, labelOf: LabelOf): string {
  const m = d.mnemonic;
  const p = predict(d, cpu, peek);
  // Without the memory it needs (a pointer the status does not include), name the operand.
  const where = p.ea
    ? name(p.ea.addr, labelOf) + (p.ea.how ? ` (${p.ea.how})` : '')
    : formatInstruction(d, labelOf).slice(m.length + 1);
  const holds = p.value !== undefined && d.mode !== 'imm' ? `, which holds ${$2(p.value)}` : '';
  const flags = (f: Prediction['flags']) =>
    f
      ? Object.entries(f)
          .map(([k, v]) => `${k} = ${v}`)
          .join(', ')
      : '';
  switch (m) {
    case 'lda':
    case 'ldx':
    case 'ldy': {
      const r = REG[m[2] as 'a' | 'x' | 'y'];
      return d.mode === 'imm'
        ? `${formatInstruction(d)} puts ${$2(p.value!)} into ${r} (${flags(p.flags)}).`
        : `${m} loads ${r} from ${where}${holds}.`;
    }
    case 'sta':
    case 'stx':
    case 'sty': {
      const r = m[2] as 'a' | 'x' | 'y';
      return p.ea
        ? `${m} writes ${REG[r]} (${$2(cpu[r])}) to ${where}.`
        : `${m} writes ${REG[r]} (${$2(cpu[r])}) to memory.`;
    }
    case 'cmp':
    case 'cpx':
    case 'cpy': {
      const r = m === 'cmp' ? 'a' : (m[2] as 'x' | 'y');
      if (p.value === undefined) return `${m} compares ${REG[r]} with ${where || 'memory'}.`;
      const rel = cpu[r] === p.value ? 'equal' : cpu[r] > p.value ? 'greater' : 'smaller';
      return (
        `${m} compares ${REG[r]} (${$2(cpu[r])}) with ${$2(p.value)}${d.mode === 'imm' ? '' : ` at ${where}`}: ` +
        `${REG[r]} is ${rel}, so ${flags(p.flags)}.`
      );
    }
    case 'bpl':
    case 'bmi':
    case 'bvc':
    case 'bvs':
    case 'bcc':
    case 'bcs':
    case 'bne':
    case 'beq': {
      const [f] = BRANCH_FLAG[m]!;
      return p.taken
        ? `${f} = ${flag(cpu.flags, f)} → the branch is taken: the CPU goes to ${name(p.next!, labelOf)}.`
        : `${f} = ${flag(cpu.flags, f)} → the branch is not taken: the CPU goes on at ${name(p.next!, labelOf)}.`;
    }
    case 'inx':
    case 'iny':
    case 'dex':
    case 'dey': {
      const r = m[2] as 'x' | 'y';
      return `${m} changes ${REG[r]} from ${$2(cpu[r])} to ${$2(p.regs![r]!)} (${flags(p.flags)}).`;
    }
    case 'inc':
    case 'dec':
      return p.write
        ? `${m} changes ${where} from ${$2(p.value!)} to ${$2(p.write.value)}.`
        : `${m} ${m === 'inc' ? 'adds 1 to' : 'subtracts 1 from'} ${where || 'memory'}.`;
    case 'tax':
    case 'tay':
    case 'txa':
    case 'tya':
    case 'tsx':
    case 'txs': {
      const from = m[1] === 's' ? 'SP' : REG[m[1] as 'a' | 'x' | 'y'];
      const to = m[2] === 's' ? 'SP' : REG[m[2] as 'a' | 'x' | 'y'];
      const v = m[1] === 's' ? cpu.sp : cpu[m[1] as 'a' | 'x' | 'y'];
      return `${m} copies ${from} (${$2(v)}) into ${to}.`;
    }
    case 'and':
    case 'ora':
    case 'eor':
    case 'adc':
    case 'sbc': {
      const op = { and: 'AND', ora: 'OR', eor: 'EOR', adc: '+', sbc: '−' }[m];
      const extra =
        m === 'adc'
          ? ` + C (${flag(cpu.flags, 'C')})`
          : m === 'sbc'
            ? ` − (1 − C) (C = ${flag(cpu.flags, 'C')})`
            : '';
      if (p.value === undefined) return `${m} combines A with ${where || 'memory'}.`;
      const result = p.regs ? ` = ${$2(p.regs.a!)} (${flags(p.flags)})` : ' (decimal mode)';
      return `${m}: A (${$2(cpu.a)}) ${op} ${$2(p.value)}${extra}${result}${holds && d.mode !== 'imm' ? ` — ${$2(p.value)} is at ${where}` : ''}.`;
    }
    case 'asl':
    case 'lsr':
    case 'rol':
    case 'ror': {
      const dir = m === 'asl' || m === 'rol' ? 'left' : 'right';
      const target = d.mode === 'acc' ? 'A' : where;
      const res = p.flags ? ` (${flags(p.flags)})` : '';
      return `${m} shifts ${target} one bit ${dir}${m[0] === 'r' ? ' through the carry' : ''}${res}.`;
    }
    case 'bit':
      return p.value === undefined
        ? `bit tests A against ${where}.`
        : `bit tests A (${$2(cpu.a)}) against ${$2(p.value)} at ${where}: ${flags(p.flags)}.`;
    case 'clc':
    case 'sec':
    case 'cld':
    case 'sed':
    case 'clv':
      return `${m} sets ${flags(p.flags)}.`;
    case 'cli':
      return 'cli sets I = 0: interrupts (IRQ) can happen again.';
    case 'sei':
      return 'sei sets I = 1: interrupt requests (IRQ) wait until I is 0 again.';
    case 'pha':
      return `pha pushes A (${$2(cpu.a)}) onto the stack at ${$4(0x100 + cpu.sp)}.`;
    case 'php':
      return `php pushes the flags onto the stack at ${$4(0x100 + cpu.sp)}.`;
    case 'pla':
      return p.regs?.a !== undefined
        ? `pla pulls ${$2(p.regs.a)} from the stack into A.`
        : 'pla pulls a byte from the stack into A.';
    case 'plp':
      return 'plp pulls the flags from the stack.';
    case 'jmp':
      return d.mode === 'abs'
        ? `jmp continues at ${name(p.next!, labelOf)}.`
        : `jmp continues at the address stored at ${$4(d.operand!)}${p.next !== undefined ? `: ${name(p.next, labelOf)}` : ''}.`;
    case 'jsr':
      return `jsr calls the subroutine at ${name(d.operand!, labelOf)}. Step goes into it; Over runs all of it and stops after it.`;
    case 'rts':
      return p.next !== undefined
        ? `rts returns to ${name(p.next, labelOf)} (the address on the stack + 1).`
        : 'rts returns to the address on the stack + 1.';
    case 'rti':
      return p.next !== undefined
        ? `rti ends the interrupt: it pulls the flags and returns to ${name(p.next, labelOf)}.`
        : 'rti ends the interrupt: it pulls the flags and the return address.';
    case 'brk':
      return 'brk stops the program: the CPU saves PC and the flags and jumps through the vector at $FFFE; the KERNAL then jumps through $0316.';
    case 'nop':
      return 'nop does nothing for 2 cycles.';
    case '???':
      return `${$2(d.opcode)} is not one of the 6502's 151 official instructions: is the CPU running into data?`;
  }
}

/** Registers and flags that differ between two CPU states, as "X = $00, Z = 1". */
export function changes(cpu: CpuState, base: CpuState | null): string[] {
  if (!base) return [];
  const out: string[] = [];
  for (const r of ['a', 'x', 'y'] as const) {
    if (cpu[r] !== base[r]) out.push(`${REG[r]} = ${$2(cpu[r])}`);
  }
  if (cpu.sp !== base.sp) out.push(`SP = ${$2(cpu.sp)}`);
  for (const f of ['N', 'V', 'D', 'I', 'Z', 'C'] as Flag[]) {
    if (flag(cpu.flags, f) !== flag(base.flags, f)) out.push(`${f} = ${flag(cpu.flags, f)}`);
  }
  return out;
}

/**
 * Where an address is when it has no source line. Banking from the processor port at $01:
 * BASIC ROM at $A000-$BFFF needs LORAM and HIRAM (bits 0 and 1), the KERNAL ROM at $E000-$FFFF
 * HIRAM ("Commodore 64 Programmer's Reference Guide", memory management; checked in
 * explain.test.ts).
 */
export function whereIs(pc: number, port01: number | null): string {
  const p = port01 ?? 0x37;
  if (pc >= 0xe000 && p & 2) return 'the KERNAL ROM';
  if (pc >= 0xa000 && pc < 0xc000 && (p & 3) === 3) return 'the BASIC ROM';
  if (pc >= 0xd000 && pc < 0xe000) return 'the I/O area';
  if (pc < 0x0100) return 'zero page RAM';
  if (pc < 0x0200) return 'the stack page';
  return 'RAM outside your program';
}

/** Well-known entry points, so "paused at $FFD2" can say what it is. Checked in explain.test.ts. */
export const KNOWN_ROUTINES: Record<number, string> = {
  0xffd2: 'CHROUT, prints the character in A',
  0xff48: "the KERNAL's interrupt entry",
  0xea31: "the KERNAL's standard IRQ handler (keyboard, cursor, clock)",
};
