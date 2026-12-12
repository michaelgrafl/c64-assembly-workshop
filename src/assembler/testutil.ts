// Helpers shared by the assembler tests.
import { expect } from 'vitest';
import { assemble } from './index.js';
import type { AssembleResult, Diagnostic } from './types.js';

/** Assembles one file, `t.asm`. */
export function asm(src: string, extra: Record<string, string> = {}): AssembleResult {
  return assemble({ 't.asm': src, ...extra }, 't.asm');
}

export function errors(r: AssembleResult): Diagnostic[] {
  return r.diagnostics.filter((d) => d.severity === 'error');
}

export function warnings(r: AssembleResult): Diagnostic[] {
  return r.diagnostics.filter((d) => d.severity === 'warning');
}

/** Assembles `lines` after `* = $1000` and returns all output bytes; fails on any error. */
export function bytes(...lines: string[]): number[] {
  const r = asm(['* = $1000', ...lines].join('\n'));
  expect(errors(r)).toEqual([]);
  return Array.from(r.prg?.slice(2) ?? []);
}

/** The value of a single `.word` expression. */
export function wordValue(expr: string, before = ''): number {
  const b = bytes(...(before ? before.split('\n') : []), `.word ${expr}`);
  const lo = b[b.length - 2] as number;
  const hi = b[b.length - 1] as number;
  return lo | (hi << 8);
}

/** The single diagnostic of `r` (fails if there is not exactly one). */
export function only(r: AssembleResult): Diagnostic {
  expect(r.diagnostics).toHaveLength(1);
  return r.diagnostics[0] as Diagnostic;
}
