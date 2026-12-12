import type { DiagnosticCode } from '../assembler';

/**
 * Every assembler diagnostic code, so lesson files can be validated when a hint is keyed to one.
 * The assembler exports the codes only as a type; the check below fails to compile when it gains a
 * code that is missing here. (Better: the assembler exports this list itself, see T-004's log.)
 */
export const DIAGNOSTIC_CODES = [
  'file-not-found',
  'include-cycle',
  'include-repeated',
  'unexpected-character',
  'unterminated-string',
  'syntax',
  'unknown-instruction',
  'unknown-directive',
  'unsupported-directive',
  'unsupported-syntax',
  'space-in-index',
  'undefined-symbol',
  'symbol-case',
  'duplicate-symbol',
  'reserved-name',
  'division-by-zero',
  'negative-value',
  'value-out-of-range',
  'number-too-large',
  'bad-string',
  'unencodable-character',
  'bad-addressing-mode',
  'needs-zero-page',
  'branch-out-of-range',
  'no-origin',
  'address-overflow',
  'overlap',
  'unstable',
  'missing-hash',
  'uppercase-text',
  'jmp-indirect-bug',
] as const satisfies readonly DiagnosticCode[];

type Missing = Exclude<DiagnosticCode, (typeof DIAGNOSTIC_CODES)[number]>;
const allListed: [Missing] extends [never] ? true : Missing = true;
void allListed;
