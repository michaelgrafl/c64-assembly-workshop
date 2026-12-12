// CPU cycles per instruction (NMOS 6502), for the numbers at the end of each editor line.
//
// The rules below are the standard timing table (MOS "MCS6500 Microcomputer Family Programming
// Manual", 1976, appendix of instruction times; the same values as the per-instruction tables of
// https://www.masswerk.at/6502/6502_instruction_set.html). cycles.test.ts measures every one of
// the 151 opcodes in the emulator, with and without a page crossing and with branches taken and
// not taken, and checks it against this table, so the numbers shown are the machine's.
//
// The VIC-II can steal extra cycles from the CPU (on "bad lines" and for sprites); these counts
// do not include that, while the trace (measured) does.
import { BRANCHES } from '../../assembler/opcodes';
import type { Mnemonic, Mode } from '../../assembler';
import type { Decoded } from './disasm';

export interface Timing {
  /** Cycles when no page is crossed and a branch is not taken. */
  base: number;
  /** One more cycle when the indexed address is in another page than the base address. */
  pageCross: boolean;
  /** A branch: one more cycle when taken, another when the target is in another page. */
  branch: boolean;
}

const STORES = new Set<string>(['sta', 'stx', 'sty']);
const READ_MODIFY_WRITE = new Set<string>(['asl', 'lsr', 'rol', 'ror', 'inc', 'dec']);
const IMPLIED: Record<string, number> = {
  brk: 7,
  rti: 6,
  rts: 6,
  pha: 3,
  php: 3,
  pla: 4,
  plp: 4,
};

export function timing(mnemonic: Mnemonic, mode: Mode): Timing {
  const t = (base: number, pageCross = false): Timing => ({ base, pageCross, branch: false });
  if (BRANCHES.has(mnemonic)) return { base: 2, pageCross: false, branch: true };
  const rmw = READ_MODIFY_WRITE.has(mnemonic);
  const store = STORES.has(mnemonic);
  switch (mode) {
    case 'imp':
      return t(IMPLIED[mnemonic] ?? 2);
    case 'acc':
    case 'imm':
      return t(2);
    case 'zp':
      return t(rmw ? 5 : 3);
    case 'zpx':
    case 'zpy':
      return t(rmw ? 6 : 4);
    case 'abs':
      return t(mnemonic === 'jmp' ? 3 : mnemonic === 'jsr' ? 6 : rmw ? 6 : 4);
    case 'absx':
    case 'absy':
      return rmw ? t(7) : store ? t(5) : t(4, true);
    case 'ind':
      return t(5);
    case 'indx':
      return t(6);
    case 'indy':
      return store ? t(6) : t(5, true);
    case 'rel':
      return t(2);
  }
}

const page = (a: number) => a >> 8;

/** Cycles a branch at `pc` to `target` takes when taken: 3, or 4 into another page. */
export function branchTakenCycles(pc: number, target: number): number {
  return page((pc + 2) & 0xffff) === page(target) ? 3 : 4;
}

/** The short text for the editor ("2", "4+", "3/2") and a sentence explaining it. */
export function cycleLabel(d: Decoded): { text: string; title: string } | null {
  if (d.mnemonic === '???') return null;
  const t = timing(d.mnemonic, d.mode);
  if (t.branch) {
    const taken = branchTakenCycles(d.pc, d.operand!);
    return {
      text: `${taken}/2`,
      title:
        `${taken} cycles if the branch is taken` +
        (taken === 4 ? ' (its target is in another page)' : '') +
        ', 2 if not',
    };
  }
  if (t.pageCross) {
    return {
      text: `${t.base}+`,
      title: `${t.base} cycles, ${t.base + 1} if adding the index crosses into another page`,
    };
  }
  return { text: String(t.base), title: `${t.base} cycles` };
}
