// Breakpoint conditions (T-040, ADR-0017): "stop at a breakpoint only when X = $27".
// One register, one comparison, one number. Pure, so the worker (host.ts, debug.ts) checks it
// and the UI parses what the learner typed.

import type { CpuState } from '../emulator';

export type ConditionRegister = 'a' | 'x' | 'y';
export type ConditionOp = '=' | '<>' | '<' | '>' | '<=' | '>=';

/** A breakpoint stops only when `register op value` holds (unsigned bytes). */
export interface BreakCondition {
  register: ConditionRegister;
  op: ConditionOp;
  value: number;
}

const OPS: Record<string, ConditionOp> = {
  '=': '=',
  '==': '=',
  '<>': '<>',
  '!=': '<>',
  '<': '<',
  '>': '>',
  '<=': '<=',
  '>=': '>=',
};

/** `$27`, `39` or `%00100111`; null if it is not a number. */
function parseNumber(s: string): number | null {
  if (/^\$[0-9a-f]+$/i.test(s)) return parseInt(s.slice(1), 16);
  if (/^%[01]+$/.test(s)) return parseInt(s.slice(1), 2);
  if (/^[0-9]+$/.test(s)) return parseInt(s, 10);
  return null;
}

export type ParsedCondition =
  { ok: true; condition: BreakCondition | null } | { ok: false; error: string };

/**
 * Parse what the learner typed: `x = $27`, `A <> 0`, `y>=%101`. Empty text means no condition.
 * The number must fit in a byte, since the registers are bytes.
 */
export function parseCondition(text: string): ParsedCondition {
  const t = text.trim();
  if (t === '') return { ok: true, condition: null };
  const m = /^([axy])\s*(==|=|<>|!=|<=|>=|<|>)\s*(\S+)$/i.exec(t);
  if (!m) {
    return {
      ok: false,
      error: 'Write a register (A, X or Y), a comparison and a number, like x = $27.',
    };
  }
  const value = parseNumber(m[3]!);
  if (value === null) {
    return { ok: false, error: `${m[3]} is not a number. Write $27 (hex) or 39 (decimal).` };
  }
  if (value > 0xff) {
    return { ok: false, error: `A register holds a byte ($00 to $FF), so it is never ${m[3]}.` };
  }
  return {
    ok: true,
    condition: {
      register: m[1]!.toLowerCase() as ConditionRegister,
      op: OPS[m[2]!]!,
      value,
    },
  };
}

/** Does the condition hold for these registers? No condition always holds. */
export function conditionHolds(
  c: BreakCondition | null | undefined,
  cpu: Pick<CpuState, 'a' | 'x' | 'y'>,
): boolean {
  if (!c) return true;
  const r = cpu[c.register];
  switch (c.op) {
    case '=':
      return r === c.value;
    case '<>':
      return r !== c.value;
    case '<':
      return r < c.value;
    case '>':
      return r > c.value;
    case '<=':
      return r <= c.value;
    case '>=':
      return r >= c.value;
  }
}

/** `X = $27`, as the paused note and the field's title show it. */
export function formatCondition(c: BreakCondition): string {
  return `${c.register.toUpperCase()} ${c.op} $${c.value.toString(16).toUpperCase().padStart(2, '0')}`;
}
