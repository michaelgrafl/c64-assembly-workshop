// Public types of the assembler, and the list of diagnostic codes. See docs/architecture.md and
// docs/assembler.md.

export type Severity = 'error' | 'warning';

/**
 * One problem found in the source. Positions are 1-based; `endColumn` is exclusive, so the
 * marked text is `[column, endColumn)` on `line`. Messages are written for a beginner: `message`
 * says what is wrong, `hint` (when present) says what to try.
 */
export interface Diagnostic {
  severity: Severity;
  /** Stable identifier, e.g. `branch-out-of-range`. Lessons may key hints on it. */
  code: DiagnosticCode;
  message: string;
  hint?: string;
  file: string;
  line: number;
  column: number;
  endColumn: number;
}

/**
 * Every diagnostic code, at runtime too: lesson files are validated against this list when a hint
 * is keyed to a code (`src/course/parse.ts`).
 */
export const DIAGNOSTIC_CODES = [
  // files
  'file-not-found',
  'include-cycle',
  'include-repeated',
  // lexical and syntax
  'unexpected-character',
  'unterminated-string',
  'syntax',
  'unknown-instruction',
  'unknown-directive',
  'unsupported-directive',
  'unsupported-syntax',
  // symbols
  'undefined-symbol',
  'symbol-case',
  'duplicate-symbol',
  'reserved-name',
  // values and expressions
  'division-by-zero',
  'negative-value',
  'value-out-of-range',
  'number-too-large',
  'bad-string',
  'unencodable-character',
  // instructions
  'bad-addressing-mode',
  'needs-zero-page',
  'branch-out-of-range',
  // layout
  'no-origin',
  'address-overflow',
  'overlap',
  'unstable',
  // warnings
  'missing-hash',
  'uppercase-text',
  'jmp-indirect-bug',
] as const;

/** Stable identifier of a diagnostic, e.g. `branch-out-of-range`. */
export type DiagnosticCode = (typeof DIAGNOSTIC_CODES)[number];

/** A contiguous run of output bytes starting at `start`. */
export interface Segment {
  start: number;
  bytes: Uint8Array;
}

/**
 * One entry per source line, in assembly order (an included file's lines appear where the
 * `.include` is). The editor filters by `file` to fill its gutter.
 */
export interface ListingLine {
  file: string;
  /** 1-based line number in `file`. */
  line: number;
  /** Address of the first byte this line emits, or of the label it defines; null otherwise. */
  address: number | null;
  /** Bytes this line emits (empty for labels, comments, `* =`, constants, reserved `.fill`). */
  bytes: Uint8Array;
  /** For `NAME = expr` lines: the constant's value. */
  value?: number;
  /** For instruction lines: the mnemonic in lower case, e.g. `lda`. */
  mnemonic?: string;
}

export interface SourceLocation {
  file: string;
  line: number;
}

export interface AssembleResult {
  /** True when there are no errors (warnings are allowed). */
  ok: boolean;
  /** Errors and warnings, sorted by assembly order of the line they belong to. */
  diagnostics: Diagnostic[];
  /** Output, merged into contiguous runs and sorted by address. Empty when `ok` is false. */
  segments: Segment[];
  /**
   * A C64 `.prg`: 2-byte little-endian load address, then every byte from the lowest to the
   * highest emitted address, gaps filled with zero (as 64tass's default CBM output does).
   * Null when `ok` is false or nothing was emitted.
   */
  prg: Uint8Array | null;
  /** Best effort even when `ok` is false: lines that assembled show their bytes. */
  listing: ListingLine[];
  /**
   * Every label and constant with its value. Local labels (`_name`) appear as `scope._name`,
   * where `scope` is the code label that owns them (just `_name` before the first one).
   * Best effort when `ok` is false.
   */
  labels: Record<string, number>;
  /** Maps every emitted byte's address to the source line that emitted it. */
  addressToLine: Map<number, SourceLocation>;
}
