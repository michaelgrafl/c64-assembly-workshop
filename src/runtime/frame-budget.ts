// The frame budget and raster view (T-076): which addresses are the learner's code and in which
// part, which loops only wait, and what a recorded frame (Machine.recordFrames) adds up to.
// Pure TS: built in the UI from the launched program, summed in the UI from the worker's record.
// docs/raster.md explains the rules.

import type { AssembleResult } from '../assembler';
import {
  MAP_COUNT,
  MAP_PART,
  MAP_WAIT,
  MAX_PARTS,
  TAG_CALL,
  TAG_CLASS,
  TAG_IN_IRQ,
  TAG_IRQ,
  TAG_PART,
  TAG_SPRITE,
  TAG_STOLEN,
  TAG_WAIT,
  type FrameRecord,
} from '../emulator';

/** A part of the program: the code from one code label to the next. */
export interface Part {
  /** 1-based, as in the map and the tags (TAG_PART + id - 1). */
  id: number;
  /** The label, or START_PART for code before the first label. */
  name: string;
  file: string;
  /** Its first instruction. */
  start: number;
}

/** The name of the part for instructions before the program's first code label. */
export const START_PART = '(start)';
/** When a program has more code labels than MAX_PARTS, the last part takes the rest. */
export const MORE_PARTS = '(more labels)';

export interface ProgramMap {
  /** 64 KB, MAP_* bits per address, for Machine.recordFrames. */
  map: Uint8Array;
  parts: Part[];
  /** Idle-wait loops: first and last instruction address. */
  waits: { start: number; end: number; file: string; line: number }[];
  /** Code labels whose executions are counted, by address. */
  labels: Map<number, string>;
}

// Opcodes an idle-wait loop may consist of: loads, compares, BIT, AND/ORA/EOR (any mode), NOP,
// branches and JMP absolute. None of them stores, calls or changes anything a later pass would
// see differently: such a loop can only end when memory changes under it (the raster register, a
// flag an interrupt sets). masswerk, 6502 instruction set.
const LOADS = [0xa9, 0xa5, 0xb5, 0xad, 0xbd, 0xb9, 0xa1, 0xb1]; // lda
const WAIT_OPCODES = new Set([
  ...LOADS,
  ...[0xa2, 0xa6, 0xb6, 0xae, 0xbe], // ldx
  ...[0xa0, 0xa4, 0xb4, 0xac, 0xbc], // ldy
  ...[0xc9, 0xc5, 0xd5, 0xcd, 0xdd, 0xd9, 0xc1, 0xd1], // cmp
  ...[0xe0, 0xe4, 0xec, 0xc0, 0xc4, 0xcc], // cpx, cpy
  ...[0x24, 0x2c], // bit
  ...[0x29, 0x25, 0x35, 0x2d, 0x3d, 0x39, 0x21, 0x31], // and
  ...[0x09, 0x05, 0x15, 0x0d, 0x1d, 0x19, 0x01, 0x11], // ora
  ...[0x49, 0x45, 0x55, 0x4d, 0x5d, 0x59, 0x41, 0x51], // eor
  0xea, // nop
  ...[0x10, 0x30, 0x50, 0x70, 0x90, 0xb0, 0xd0, 0xf0], // branches
  0x4c, // jmp absolute
]);
const BRANCHES = new Set([0x10, 0x30, 0x50, 0x70, 0x90, 0xb0, 0xd0, 0xf0]);
/** The longest loop counted as a wait, in instructions. */
const WAIT_MAX = 8;

interface Insn {
  address: number;
  bytes: Uint8Array;
  file: string;
  line: number;
}

/** Where a backward branch or jmp at `i` goes, if it goes back (or to itself). */
function backTarget(i: Insn): number | null {
  const op = i.bytes[0]!;
  if (BRANCHES.has(op) && i.bytes.length === 2) {
    const off = i.bytes[1]! < 0x80 ? i.bytes[1]! : i.bytes[1]! - 0x100;
    const t = (i.address + 2 + off) & 0xffff;
    return t <= i.address ? t : null;
  }
  if (op === 0x4c && i.bytes.length === 3) {
    const t = i.bytes[1]! | (i.bytes[2]! << 8);
    return t <= i.address ? t : null;
  }
  return null;
}

/**
 * The program's map for the recording: each instruction with a source line gets its part (the
 * code label it follows), idle-wait loops are marked, and code labels are counted.
 */
export function programMap(result: AssembleResult | null): ProgramMap {
  const map = new Uint8Array(0x10000);
  const empty: ProgramMap = { map, parts: [], waits: [], labels: new Map() };
  if (!result) return empty;
  const insns: Insn[] = result.listing
    .filter((l) => l.mnemonic && l.address !== null && l.bytes.length > 0)
    .map((l) => ({ address: l.address!, bytes: l.bytes, file: l.file, line: l.line }))
    .sort((a, b) => a.address - b.address);
  if (insns.length === 0) return empty;
  const at = new Map(insns.map((i, k) => [i.address, k]));

  // Code labels: labels at the address of an instruction; all are counted. Parts start at the
  // first instruction and at each top-level code label that no branch goes to: a label a branch
  // goes to is a loop or a condition inside a routine (branches reach only 128 bytes), not a
  // routine of its own. The first name defined for an address wins.
  const labels = new Map<number, string>();
  const tops = new Map<number, string>();
  for (const [name, addr] of Object.entries(result.labels)) {
    if (!at.has(addr)) continue;
    if (!labels.has(addr)) labels.set(addr, name);
    if (!name.includes('.') && !tops.has(addr)) tops.set(addr, name);
  }
  const branchTargets = new Set<number>();
  for (const i of insns) {
    const op = i.bytes[0]!;
    if (BRANCHES.has(op) && i.bytes.length === 2) {
      const off = i.bytes[1]! < 0x80 ? i.bytes[1]! : i.bytes[1]! - 0x100;
      branchTargets.add((i.address + 2 + off) & 0xffff);
    }
  }
  const first = insns[0]!;
  const parts: Part[] = [
    { id: 1, name: tops.get(first.address) ?? START_PART, file: first.file, start: first.address },
  ];
  const starts = [...tops.entries()]
    .filter(([addr]) => addr !== first.address && !branchTargets.has(addr))
    .sort((a, b) => a[0] - b[0]);
  for (const [addr, name] of starts) {
    if (parts.length === MAX_PARTS) {
      parts[MAX_PARTS - 1]!.name = MORE_PARTS;
      break;
    }
    const file = insns[at.get(addr)!]!.file;
    parts.push({ id: parts.length + 1, name, file, start: addr });
  }
  let p = 0;
  for (const i of insns) {
    while (p + 1 < parts.length && parts[p + 1]!.start <= i.address) p++;
    map[i.address] = parts[p]!.id & MAP_PART;
  }

  // Idle-wait loops: a backward branch or jmp whose loop is only wait opcodes.
  const waits: ProgramMap['waits'] = [];
  insns.forEach((i, k) => {
    const t = backTarget(i);
    if (t === null) return;
    const from = at.get(t);
    if (from === undefined || k - from + 1 > WAIT_MAX) return;
    const body = insns.slice(from, k + 1);
    for (let j = 1; j < body.length; j++) {
      const prev = body[j - 1]!;
      if (prev.address + prev.bytes.length !== body[j]!.address) return; // data in between
    }
    if (!body.every((b) => WAIT_OPCODES.has(b.bytes[0]!))) return;
    for (const b of body) map[b.address]! |= MAP_WAIT;
    waits.push({ start: t, end: i.address, file: body[0]!.file, line: body[0]!.line });
  });

  let n = 0;
  for (const addr of [...labels.keys()].sort((a, b) => a - b)) {
    if (n++ >= 256) break;
    map[addr]! |= MAP_COUNT;
  }
  return { map, parts, waits, labels };
}

/** What a recorded frame's cycles were spent on. All counts are cycles; they add up to `total`. */
export interface Budget {
  total: number;
  /** The program's own instructions, by part id (cycles the VIC-II stole are not in them). */
  parts: Map<number, number>;
  /** Their sum. */
  own: number;
  /** In subroutines outside the program that it called with jsr (the KERNAL's CHROUT, say). */
  calls: number;
  /** "Your code": own + calls. */
  used: number;
  /** In the program's idle-wait loops. */
  wait: number;
  /** Serving interrupts outside the program's code (the KERNAL's handler). */
  irq: number;
  /** Of `own`, in an interrupt (the program's own handler). */
  handler: number;
  /** Stolen by the VIC-II for bad lines, whoever was running. */
  stolen: number;
  /** Stolen by the VIC-II to fetch sprite data (T-124). */
  sprites: number;
  /** Everything else: BASIC, the KERNAL's own loops, before the program started. */
  other: number;
}

export function frameBudget(record: Pick<FrameRecord, 'tags'>): Budget {
  const counts = new Uint32Array(256);
  for (const t of record.tags) counts[t]!++;
  const b: Budget = {
    total: record.tags.length,
    parts: new Map(),
    own: 0,
    calls: 0,
    used: 0,
    wait: 0,
    irq: 0,
    handler: 0,
    stolen: 0,
    sprites: 0,
    other: 0,
  };
  counts.forEach((n, tag) => {
    if (!n) return;
    const c = tag & TAG_CLASS;
    if (c >= TAG_PART) {
      const id = c - TAG_PART + 1;
      b.parts.set(id, (b.parts.get(id) ?? 0) + n);
      b.own += n;
      if (tag & TAG_IN_IRQ) b.handler += n;
    } else if (c === TAG_CALL) b.calls += n;
    else if (c === TAG_WAIT) b.wait += n;
    else if (c === TAG_IRQ) b.irq += n;
    else if (c === TAG_STOLEN) b.stolen += n;
    else if (c === TAG_SPRITE) b.sprites += n;
    else b.other += n; // TAG_OTHER
  });
  b.used = b.own + b.calls;
  return b;
}

/** The raster IRQ lines in force during the frame: at its start and after each write. */
export interface IrqLine {
  line: number;
  /** Raster line where this compare value was set (-1: before the frame). */
  from: number;
  enabled: boolean;
}

export function irqLines(record: Pick<FrameRecord, 'irqLine' | 'irqMask' | 'events'>): IrqLine[] {
  const out: IrqLine[] = [];
  let enabled = (record.irqMask & 1) !== 0;
  let line = record.irqLine;
  out.push({ line, from: -1, enabled });
  for (const e of record.events) {
    if (e.kind !== 'write') continue;
    if (e.reg === 0x1a) enabled = (e.value & 1) !== 0;
    if (e.reg === 0x1a || e.reg === 0x11 || e.reg === 0x12) {
      const last = out.at(-1)!;
      if (e.irqLine !== last.line || enabled !== last.enabled) {
        line = e.irqLine;
        out.push({ line, from: e.line, enabled });
      }
    }
  }
  return out;
}
