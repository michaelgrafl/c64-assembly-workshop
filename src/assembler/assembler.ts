// The assembler: parse every line once (following `.include`s), then run layout passes until
// all label values are stable, then emit bytes, listing and source map from the stable pass.

import { encodeChar, hasUppercase, ENCODINGS, type Encoding } from './encoding.js';
import {
  evaluate,
  isValueLike,
  parseExpr,
  SourceError,
  TokenStream,
  type EvalContext,
  type Expr,
} from './expr.js';
import { lexLine, type Token } from './lexer.js';
import {
  BRANCHES,
  INVERSE_BRANCH,
  MNEMONICS,
  MODE_SIZE,
  isMnemonic,
  modesOf,
  opcodeFor,
  type Mnemonic,
  type Mode,
} from './opcodes.js';
import { nearest } from './suggest.js';
import type {
  AssembleResult,
  Diagnostic,
  DiagnosticCode,
  ListingLine,
  Segment,
  Severity,
  SourceLocation,
} from './types.js';

// ---------------------------------------------------------------------------------------------
// Parsed form

type Operand =
  | { k: 'none' }
  | { k: 'acc'; col: number; end: number }
  | { k: 'imm' | 'dir' | 'x' | 'y' | 'ind' | 'indx' | 'indy'; e: Expr; col: number; end: number };

interface TextItem {
  text: string;
  col: number;
  end: number;
}

type Stmt =
  | { k: 'org'; e: Expr; col: number }
  | { k: 'const'; name: string; e: Expr; nameCol: number; nameEnd: number }
  | { k: 'ins'; mn: Mnemonic; col: number; end: number; op: Operand }
  | { k: 'byte' | 'word'; items: Expr[] }
  | { k: 'text'; items: TextItem[]; col: number; end: number }
  | { k: 'fill'; count: Expr; value: Expr | null }
  | { k: 'include'; target: string | null }
  | { k: 'enc' };

interface LabelDef {
  name: string;
  col: number;
  end: number;
  local: boolean;
}

interface Line {
  index: number;
  file: string;
  line: number;
  text: string;
  encoding: Encoding;
  /** Scope for local (`_name`) symbols defined or used on this line. */
  scope: string;
  label: LabelDef | null;
  stmt: Stmt | null;
}

interface SymbolDef {
  key: string;
  /** Name as written in the definition. */
  name: string;
  kind: 'label' | 'const';
  line: Line;
  col: number;
  end: number;
}

interface RawDiagnostic {
  severity: Severity;
  code: DiagnosticCode;
  message: string;
  hint?: string;
  line: Line | null;
  file: string;
  lineNo: number;
  col: number;
  end: number;
}

// ---------------------------------------------------------------------------------------------
// Directives

const SUPPORTED_DIRECTIVES = ['.byte', '.word', '.text', '.fill', '.include', '.enc'];

/** 64tass directives we deliberately do not support, with what to use instead. */
const UNSUPPORTED_DIRECTIVES: Record<string, string> = {
  '.binary': 'Including binary files is not supported. Put the bytes in the source with `.byte`.',
  '.binclude': 'Use `.include`.',
  '.null': 'Write `.text "..."` followed by `.byte 0`.',
  '.ptext': 'Write the length with `.byte`, then the text with `.text`.',
  '.shift': 'Use `.text` and `.byte`.',
  '.shiftl': 'Use `.text` and `.byte`.',
  '.char': 'Use `.byte` with values 0-255.',
  '.addr': 'Use `.word`.',
  '.rta': 'Use `.word label-1`.',
  '.sint': 'Use `.word` with values 0-65535.',
  '.long': 'Only 8-bit (`.byte`) and 16-bit (`.word`) values are supported.',
  '.lint': 'Only 8-bit (`.byte`) and 16-bit (`.word`) values are supported.',
  '.dword': 'Only 8-bit (`.byte`) and 16-bit (`.word`) values are supported.',
  '.dint': 'Only 8-bit (`.byte`) and 16-bit (`.word`) values are supported.',
  '.var': 'Use a constant: `NAME = value`.',
  '.encode': 'Use `.enc "screen"` and `.enc "none"`.',
  '.endencode': 'Use `.enc "screen"` and `.enc "none"`.',
  '.cdef': 'Only the built-in encodings "none" and "screen" are supported.',
  '.edef': 'Only the built-in encodings "none" and "screen" are supported.',
};
const OTHER_64TASS_DIRECTIVES = [
  '.align',
  '.as',
  '.al',
  '.assert',
  '.autsiz',
  '.bend',
  '.block',
  '.break',
  '.breakpoint',
  '.case',
  '.cerror',
  '.check',
  '.comment',
  '.continue',
  '.cpu',
  '.cwarn',
  '.databank',
  '.default',
  '.dpage',
  '.dsection',
  '.dstruct',
  '.dunion',
  '.else',
  '.elsif',
  '.end',
  '.endblock',
  '.endc',
  '.endf',
  '.endfunction',
  '.endif',
  '.endlogical',
  '.endm',
  '.endmacro',
  '.endn',
  '.endnamespace',
  '.endp',
  '.endpage',
  '.endproc',
  '.endrept',
  '.ends',
  '.endsection',
  '.endsegment',
  '.endstruct',
  '.endswitch',
  '.endu',
  '.endunion',
  '.endv',
  '.endvirtual',
  '.endweak',
  '.endwhile',
  '.endwith',
  '.eor',
  '.error',
  '.fi',
  '.for',
  '.function',
  '.goto',
  '.here',
  '.hidemac',
  '.if',
  '.ifeq',
  '.ifmi',
  '.ifne',
  '.ifpl',
  '.lbl',
  '.logical',
  '.macro',
  '.mansiz',
  '.namespace',
  '.next',
  '.offs',
  '.option',
  '.page',
  '.pend',
  '.proc',
  '.rept',
  '.section',
  '.seed',
  '.segment',
  '.send',
  '.showmac',
  '.struct',
  '.switch',
  '.tdef',
  '.union',
  '.virtual',
  '.warn',
  '.weak',
  '.while',
  '.with',
  '.xl',
  '.xs',
  '.bfor',
  '.bwhile',
  '.brept',
  '.sfunction',
  '.from',
];

const REGISTER_NAMES = new Set(['a', 'x', 'y']);

const MODE_EXAMPLE: Record<Mode, (m: string) => string> = {
  imp: (m) => m,
  acc: (m) => `${m} a`,
  imm: (m) => `${m} #$12`,
  zp: (m) => `${m} $12`,
  zpx: (m) => `${m} $12,x`,
  zpy: (m) => `${m} $12,y`,
  abs: (m) => `${m} $1234`,
  absx: (m) => `${m} $1234,x`,
  absy: (m) => `${m} $1234,y`,
  ind: (m) => `${m} ($1234)`,
  indx: (m) => `${m} ($12,x)`,
  indy: (m) => `${m} ($12),y`,
  rel: (m) => `${m} label`,
};

function formsOf(mn: Mnemonic): string {
  return modesOf(mn)
    .map((md) => `\`${MODE_EXAMPLE[md](mn)}\``)
    .join(', ');
}

const hex2 = (v: number): string => '$' + v.toString(16).padStart(2, '0');
const hex4 = (v: number): string => '$' + v.toString(16).padStart(4, '0');

// ---------------------------------------------------------------------------------------------
// Paths

function dirname(path: string): string {
  const i = path.lastIndexOf('/');
  return i < 0 ? '' : path.slice(0, i + 1);
}

function normalizePath(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

// ---------------------------------------------------------------------------------------------
// Parsing

class Parser {
  lines: Line[] = [];
  diags: RawDiagnostic[] = [];
  encoding: Encoding = 'none';
  scope = '';
  private included = new Set<string>();
  /** Files being parsed right now, outermost first. */
  private includeStack: string[] = [];

  constructor(private files: Record<string, string>) {}

  error(
    line: Line,
    code: DiagnosticCode,
    message: string,
    col: number,
    end: number,
    hint?: string,
  ): void {
    this.diags.push({
      severity: 'error',
      code,
      message,
      hint,
      line,
      file: line.file,
      lineNo: line.line,
      col,
      end,
    });
  }

  parseFile(name: string): void {
    this.included.add(name);
    this.includeStack.push(name);
    const src = this.files[name] ?? '';
    const texts = src.split('\n').map((t) => (t.endsWith('\r') ? t.slice(0, -1) : t));
    if (texts.length > 1 && texts[texts.length - 1] === '') texts.pop();
    for (let i = 0; i < texts.length; i++) {
      const line: Line = {
        index: this.lines.length,
        file: name,
        line: i + 1,
        text: texts[i] as string,
        encoding: this.encoding,
        scope: this.scope,
        label: null,
        stmt: null,
      };
      this.lines.push(line);
      this.parseLine(line);
      if (line.stmt?.k === 'include' && line.stmt.target !== null) this.parseFile(line.stmt.target);
    }
    this.includeStack.pop();
  }

  parseLine(line: Line): void {
    const lexed = lexLine(line.text);
    if (lexed.error) {
      const e = lexed.error;
      this.error(line, e.code, e.message, e.col, e.end, e.hint);
      return;
    }
    const tokens = lexed.tokens;
    if (tokens.length === 0) return;
    const ts = new TokenStream(tokens, line.text.length + 1);
    try {
      this.parseStatement(line, ts);
    } catch (err) {
      if (!(err instanceof SourceError)) throw err;
      this.error(line, err.code, err.message, err.col, err.end, err.hint);
      // A line with an error after its label still defines the label, to avoid follow-up errors.
    }
    // Local-label scope: a plain code label (alone, or followed by an instruction) opens a new
    // scope, as in 64tass ("Local symbols" in its manual).
    if (line.label && !line.label.local && (line.stmt === null || line.stmt.k === 'ins')) {
      this.scope = line.label.name;
      line.scope = this.scope;
    }
  }

  private parseStatement(line: Line, ts: TokenStream): void {
    const t0 = ts.peek() as Token;

    if (t0.kind === 'op' && t0.text === '*') {
      ts.next();
      if (!ts.isOp('=')) {
        throw new SourceError(
          'syntax',
          'A line starting with `*` must set the address: `* = $0810`.',
          t0.col,
          t0.end,
        );
      }
      ts.next();
      const e = this.expr(ts);
      this.expectEnd(ts);
      line.stmt = { k: 'org', e, col: t0.col };
      return;
    }

    if (t0.kind === 'op' && (t0.text === '+' || t0.text === '-')) {
      throw new SourceError(
        'unsupported-syntax',
        `Anonymous labels (\`${t0.text}\`) are not supported.`,
        t0.col,
        t0.end,
        'Give the label a name, e.g. `skip:`, and branch to that name.',
      );
    }

    if (t0.kind === 'directive') {
      this.parseDirective(line, ts);
      return;
    }

    if (t0.kind !== 'ident') {
      throw new SourceError(
        'syntax',
        `A line can't start with \`${t0.text}\`.`,
        t0.col,
        t0.end,
        'A line holds an optional label, then an instruction or a directive, then an optional `; comment`.',
      );
    }

    const t1 = ts.peek(1);
    // NAME = value
    if (t1 && t1.kind === 'op' && t1.text === '=') {
      ts.pos = 2;
      if (ts.isOp('='))
        throw new SourceError(
          'syntax',
          '`==` compares values; use a single `=` to define a constant.',
          t1.col,
          t1.end + 1,
        );
      this.checkName(t0, 'constant');
      const e = this.expr(ts);
      this.expectEnd(ts);
      line.stmt = { k: 'const', name: t0.text, e, nameCol: t0.col, nameEnd: t0.end };
      return;
    }

    const t2 = ts.peek(2);
    if (
      t1 &&
      t1.kind === 'op' &&
      t1.text === ':' &&
      t2 &&
      t2.kind === 'op' &&
      t2.text === '=' &&
      !t2.spaceBefore
    ) {
      throw new SourceError(
        'unsupported-syntax',
        'Variables (`:=`) are not supported.',
        t1.col,
        t2.end,
        `Define a constant with \`${t0.text} = value\`.`,
      );
    }
    const hasColon = !!t1 && t1.kind === 'op' && t1.text === ':' && !t1.spaceBefore;

    if (!hasColon && isMnemonic(t0.text)) {
      this.parseInstruction(line, ts);
      return;
    }

    if (!hasColon && t0.col !== 1) {
      throw this.unknownInstruction(t0, true);
    }

    // A label.
    this.checkName(t0, 'label');
    line.label = { name: t0.text, col: t0.col, end: t0.end, local: t0.text.startsWith('_') };
    ts.pos = hasColon ? 2 : 1;
    if (ts.atEnd()) return;
    const t = ts.peek() as Token;
    if (t.kind === 'ident') {
      if (isMnemonic(t.text)) {
        this.parseInstruction(line, ts);
        return;
      }
      throw this.unknownInstruction(t, false);
    }
    if (t.kind === 'directive') {
      this.parseDirective(line, ts);
      return;
    }
    if (!hasColon) {
      const guess = nearest(t0.text, MNEMONICS);
      if (guess) throw this.unknownInstruction(t0, false);
    }
    if (t.kind === 'op' && t.text === '=') {
      throw new SourceError(
        'syntax',
        'To define a constant, write `NAME = value` without a colon.',
        t.col,
        t.end,
      );
    }
    throw new SourceError(
      'syntax',
      `Expected an instruction after the label \`${t0.text}\`, but found \`${t.text}\`.`,
      t.col,
      t.end,
    );
  }

  private unknownInstruction(t: Token, indented: boolean): SourceError {
    const guess = nearest(t.text, MNEMONICS);
    const hint = guess
      ? `Did you mean \`${guess}\`?`
      : indented
        ? 'If this is a label, start it in the first column or end it with a colon (`name:`).'
        : 'The 6502 has 56 instructions, such as `lda`, `sta`, `jmp` and `rts`.';
    const extra =
      guess && indented ? ' (If it is a label, start it in the first column or add a colon.)' : '';
    return new SourceError(
      'unknown-instruction',
      `\`${t.text}\` is not a 6502 instruction.`,
      t.col,
      t.end,
      hint + extra,
    );
  }

  private checkName(t: Token, what: 'label' | 'constant'): void {
    const lower = t.text.toLowerCase();
    if (isMnemonic(lower)) {
      throw new SourceError(
        'reserved-name',
        `\`${t.text}\` is an instruction name, so it can't be used as a ${what} name.`,
        t.col,
        t.end,
        `Pick another name, e.g. \`${lower}_1\` or something that says what it is for.`,
      );
    }
    if (REGISTER_NAMES.has(lower)) {
      throw new SourceError(
        'reserved-name',
        `\`${t.text}\` is a register name, so it can't be used as a ${what} name.`,
        t.col,
        t.end,
        'Pick a longer name.',
      );
    }
    if (t.text.startsWith('__')) {
      throw new SourceError(
        'reserved-name',
        'Names starting with two underscores are reserved by 64tass.',
        t.col,
        t.end,
      );
    }
  }

  private expr(ts: TokenStream): Expr {
    if (ts.atEnd()) {
      const c = ts.endCol();
      throw new SourceError(
        'syntax',
        'A value is missing.',
        c,
        c + 1,
        'Add a number or a label, e.g. `$0810`.',
      );
    }
    return parseExpr(ts);
  }

  private expectEnd(ts: TokenStream): void {
    const t = ts.peek();
    if (!t) return;
    if (t.kind === 'op' && t.text === ',') {
      throw new SourceError(
        'syntax',
        'Unexpected comma.',
        t.col,
        t.end,
        'Only `.byte`, `.word` and `.text` take a list of values.',
      );
    }
    throw new SourceError(
      'syntax',
      `Unexpected \`${t.text}\` here.`,
      t.col,
      t.end,
      t.kind === 'ident' || t.kind === 'number'
        ? 'Is an operator such as `+` missing? Comments start with `;`.'
        : undefined,
    );
  }

  // ----- instructions

  private parseInstruction(line: Line, ts: TokenStream): void {
    const mt = ts.next() as Token;
    const mn = mt.text.toLowerCase() as Mnemonic;
    const op = this.parseOperand(ts);
    line.stmt = { k: 'ins', mn, col: mt.col, end: mt.end, op };
  }

  private parseOperand(ts: TokenStream): Operand {
    if (ts.atEnd()) return { k: 'none' };
    const first = ts.peek() as Token;
    const lastTok = ts.tokens[ts.tokens.length - 1] as Token;
    const col = first.col;
    const end = lastTok.end;
    this.checkDoubleBrackets(ts);

    if (
      first.kind === 'ident' &&
      REGISTER_NAMES.has(first.text.toLowerCase()) &&
      ts.tokens.length - ts.pos === 1
    ) {
      if (first.text.toLowerCase() === 'a') return { k: 'acc', col, end };
      throw new SourceError(
        'bad-addressing-mode',
        `\`${first.text}\` is a register, not an address.`,
        first.col,
        first.end,
        'To copy between registers use the transfer instructions, e.g. `txa` or `tay`.',
      );
    }

    if (first.kind === 'op' && first.text === '#') {
      ts.next();
      const e = this.expr(ts);
      this.expectEnd(ts);
      return { k: 'imm', e, col, end };
    }

    if (first.kind === 'op' && first.text === '(') {
      // Find the matching ')'.
      let depth = 0;
      let close = -1;
      for (let i = ts.pos; i < ts.tokens.length; i++) {
        const t = ts.tokens[i] as Token;
        if (t.kind !== 'op') continue;
        if (t.text === '(') depth++;
        else if (t.text === ')' && --depth === 0) {
          close = i;
          break;
        }
      }
      if (close < 0)
        throw new SourceError(
          'syntax',
          'A `(` has no matching `)`.',
          first.col,
          end,
          'Add the missing `)`.',
        );
      const before = ts.tokens[close - 1];
      const comma = ts.tokens[close - 2];
      // (expr,x)
      if (
        before &&
        comma &&
        before.kind === 'ident' &&
        before.text.toLowerCase() === 'x' &&
        comma.kind === 'op' &&
        comma.text === ','
      ) {
        const inner = new TokenStream(ts.tokens.slice(ts.pos + 1, close - 2), comma.col);
        const e = this.wholeExpr(inner);
        ts.pos = close + 1;
        this.expectEnd(ts);
        return { k: 'indx', e, col, end };
      }
      const inner = new TokenStream(
        ts.tokens.slice(ts.pos + 1, close),
        (ts.tokens[close] as Token).col,
      );
      const rest = ts.tokens.slice(close + 1);
      if (rest.length === 0) {
        const e = this.wholeExpr(inner);
        return { k: 'ind', e, col, end };
      }
      const [c, r] = rest;
      if (c && c.kind === 'op' && c.text === ',' && r && r.kind === 'ident' && rest.length === 2) {
        const reg = r.text.toLowerCase();
        if (reg === 'y') {
          const e = this.wholeExpr(inner);
          return { k: 'indy', e, col, end };
        }
        if (reg === 'x') {
          throw new SourceError(
            'bad-addressing-mode',
            '`(address),x` does not exist on the 6502.',
            col,
            end,
            'Indirect with X is written `(address,x)`; indirect with Y is written `(address),y`.',
          );
        }
      }
      throw new SourceError(
        'unsupported-syntax',
        'An operand that starts with `(` means indirect addressing here.',
        first.col,
        end,
        "64tass would read this as a plain address, which is easy to mistake for indirect addressing. To calculate an address, don't start with a bracket: write `2*(a+b)`, not `(a+b)*2`.",
      );
    }

    const e = this.expr(ts);
    if (ts.atEnd()) return { k: 'dir', e, col, end };
    const c = ts.peek() as Token;
    if (c.kind === 'op' && c.text === ',') {
      const r = ts.peek(1);
      if (
        r &&
        r.kind === 'ident' &&
        (r.text.toLowerCase() === 'x' || r.text.toLowerCase() === 'y') &&
        ts.tokens.length - ts.pos === 2
      ) {
        return { k: r.text.toLowerCase() === 'x' ? 'x' : 'y', e, col, end };
      }
      throw new SourceError(
        'syntax',
        'After a comma, an instruction expects the index register `x` or `y`.',
        c.col,
        (r ?? c).end,
        'For example `lda table,x`.',
      );
    }
    this.expectEnd(ts);
    return { k: 'dir', e, col, end };
  }

  /**
   * Rejects `((...))` anywhere in an instruction's operand. In an operand, 64tass reads the inner
   * brackets of a doubled pair as indirect addressing: `jmp ((v))` and `lda #((2))` are errors
   * there and `lda 1+((2))` fails with "add of int and address not possible" (checked with
   * 64tass 1.60.3243, see docs/assembler.md). In data (`.byte ((2))`) the brackets are harmless.
   */
  private checkDoubleBrackets(ts: TokenStream): void {
    const toks = ts.tokens;
    const isOp = (t: Token | undefined, text: string): boolean =>
      !!t && t.kind === 'op' && t.text === text;
    const match = (open: number): number => {
      let depth = 0;
      for (let i = open; i < toks.length; i++) {
        const t = toks[i] as Token;
        if (isOp(t, '(')) depth++;
        else if (isOp(t, ')') && --depth === 0) return i;
      }
      return -1;
    };
    for (let i = ts.pos; i < toks.length - 1; i++) {
      if (!isOp(toks[i], '(') || !isOp(toks[i + 1], '(')) continue;
      const inner = match(i + 1);
      if (inner < 0 || !isOp(toks[inner + 1], ')') || match(i) !== inner + 1) continue;
      const open = toks[i] as Token;
      const close = toks[inner + 1] as Token;
      throw new SourceError(
        'unsupported-syntax',
        'Double brackets `((...))` are not allowed in an instruction.',
        open.col,
        close.end,
        '64tass reads the inner pair as indirect addressing here. Remove one pair of brackets.',
      );
    }
  }

  private wholeExpr(ts: TokenStream): Expr {
    const e = this.expr(ts);
    this.expectEnd(ts);
    return e;
  }

  // ----- directives

  private parseDirective(line: Line, ts: TokenStream): void {
    const d = ts.next() as Token;
    const name = d.text.toLowerCase();
    switch (name) {
      case '.byte':
      case '.word': {
        const items = this.list(ts, d);
        line.stmt = { k: name === '.byte' ? 'byte' : 'word', items };
        return;
      }
      case '.text': {
        const items: TextItem[] = [];
        if (ts.atEnd())
          throw new SourceError(
            'syntax',
            '`.text` needs some text in quotes.',
            d.col,
            d.end,
            'For example `.text "hello"`.',
          );
        for (;;) {
          const t = ts.next() as Token;
          if (t.kind !== 'string') {
            throw new SourceError(
              'syntax',
              '`.text` takes text in quotes.',
              t.col,
              t.end,
              t.kind === 'number' || t.kind === 'ident'
                ? 'Use `.byte` for numbers, e.g. `.byte 0`.'
                : 'For example `.text "hello"`.',
            );
          }
          if (t.text.length === 0)
            throw new SourceError('bad-string', 'This text is empty.', t.col, t.end);
          items.push({ text: t.text, col: t.col, end: t.end });
          if (ts.atEnd()) break;
          const c = ts.next() as Token;
          if (c.kind !== 'op' || c.text !== ',')
            throw new SourceError(
              'syntax',
              `Unexpected \`${c.text}\`; separate items with commas.`,
              c.col,
              c.end,
            );
          if (ts.atEnd())
            throw new SourceError(
              'syntax',
              'Something is missing after the last comma.',
              c.col,
              c.end,
            );
        }
        const last = items[items.length - 1] as TextItem;
        line.stmt = { k: 'text', items, col: (items[0] as TextItem).col, end: last.end };
        return;
      }
      case '.fill': {
        const items = this.list(ts, d);
        if (items.length > 2) {
          const third = items[2] as Expr;
          throw new SourceError(
            'syntax',
            '`.fill` takes a count and an optional byte value.',
            third.col,
            third.end,
            'For example `.fill 40, $20`.',
          );
        }
        line.stmt = { k: 'fill', count: items[0] as Expr, value: items[1] ?? null };
        return;
      }
      case '.enc': {
        const t = ts.next();
        if (!t || t.kind !== 'string') {
          throw new SourceError(
            'syntax',
            '`.enc` needs an encoding name in quotes.',
            (t ?? d).col,
            (t ?? d).end,
            'Use `.enc "screen"` for screen codes or `.enc "none"` for PETSCII.',
          );
        }
        this.expectEnd(ts);
        if (!(ENCODINGS as readonly string[]).includes(t.text)) {
          throw new SourceError(
            'unsupported-directive',
            `Unknown encoding "${t.text}".`,
            t.col,
            t.end,
            'Use `.enc "screen"` for screen codes or `.enc "none"` for PETSCII.',
          );
        }
        this.encoding = t.text as Encoding;
        line.stmt = { k: 'enc' };
        return;
      }
      case '.include': {
        const t = ts.next();
        if (!t || t.kind !== 'string') {
          throw new SourceError(
            'syntax',
            '`.include` needs a file name in quotes.',
            (t ?? d).col,
            (t ?? d).end,
            'For example `.include "sprites.asm"`.',
          );
        }
        this.expectEnd(ts);
        line.stmt = { k: 'include', target: null };
        const target = normalizePath(dirname(line.file) + t.text);
        if (!Object.prototype.hasOwnProperty.call(this.files, target)) {
          const guess = nearest(target, Object.keys(this.files));
          throw new SourceError(
            'file-not-found',
            `There is no file called "${target}".`,
            t.col,
            t.end,
            guess
              ? `Did you mean "${guess}"?`
              : `Files you can include: ${Object.keys(this.files)
                  .map((f) => `"${f}"`)
                  .join(', ')}.`,
          );
        }
        if (this.includeStack.includes(target)) {
          throw new SourceError(
            'include-cycle',
            `"${target}" is already being included, so including it here would never end.`,
            t.col,
            t.end,
            'Remove this `.include`.',
          );
        }
        if (this.included.has(target)) {
          throw new SourceError(
            'include-repeated',
            `"${target}" is included twice.`,
            t.col,
            t.end,
            'Include each file only once; its labels would otherwise be defined twice.',
          );
        }
        line.stmt = { k: 'include', target };
        return;
      }
      default:
        break;
    }
    if (UNSUPPORTED_DIRECTIVES[name] !== undefined || OTHER_64TASS_DIRECTIVES.includes(name)) {
      throw new SourceError(
        'unsupported-directive',
        `\`${d.text}\` is a 64tass directive that this assembler does not support.`,
        d.col,
        d.end,
        UNSUPPORTED_DIRECTIVES[name] ??
          `Supported directives: ${SUPPORTED_DIRECTIVES.map((s) => `\`${s}\``).join(', ')}.`,
      );
    }
    const guess = nearest(name, SUPPORTED_DIRECTIVES);
    throw new SourceError(
      'unknown-directive',
      `\`${d.text}\` is not a directive.`,
      d.col,
      d.end,
      guess
        ? `Did you mean \`${guess}\`?`
        : `Supported directives: ${SUPPORTED_DIRECTIVES.map((s) => `\`${s}\``).join(', ')}.`,
    );
  }

  private list(ts: TokenStream, d: Token): Expr[] {
    const items: Expr[] = [];
    if (ts.atEnd()) {
      throw new SourceError(
        'syntax',
        `\`${d.text}\` needs at least one value.`,
        d.col,
        d.end,
        d.text.toLowerCase() === '.fill'
          ? 'For example `.fill 40, $20`.'
          : `For example \`${d.text} 1, 2, 3\`.`,
      );
    }
    for (;;) {
      items.push(parseExpr(ts));
      if (ts.atEnd()) return items;
      const c = ts.next() as Token;
      if (c.kind !== 'op' || c.text !== ',') {
        throw new SourceError(
          'syntax',
          `Unexpected \`${c.text}\`; separate values with commas.`,
          c.col,
          c.end,
        );
      }
      if (ts.atEnd())
        throw new SourceError('syntax', 'A value is missing after the last comma.', c.col, c.end);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Layout passes

interface LineResult {
  address: number | null;
  bytes: Uint8Array;
  /** Bytes reserved by `.fill n` without a value: they take space but emit nothing. */
  reserved?: number;
  value?: number;
  mode?: Mode;
}

interface PassResult {
  values: Map<string, number | null>;
  results: LineResult[];
  diags: RawDiagnostic[];
}

// 64tass gives up after 20 passes as well (MAX_PASS in its 64tass.h, v1.60.3243).
const MAX_PASSES = 20;

class Assembler {
  readonly defs = new Map<string, SymbolDef>();
  /** Lower-case key -> canonical key, to catch case mismatches. */
  readonly lowerKeys = new Map<string, string>();
  readonly diags: RawDiagnostic[] = [];
  private prevValues = new Map<string, number | null>();
  private passNo = 0;

  constructor(readonly lines: Line[]) {}

  static keyOf(name: string, scope: string): string {
    return name.startsWith('_') ? `${scope}.${name}` : name;
  }

  collectDefinitions(): void {
    for (const line of this.lines) {
      let name: string | null = null;
      let kind: 'label' | 'const' = 'label';
      let col = 0;
      let end = 0;
      if (line.label) {
        ({ name, col, end } = line.label);
      } else if (line.stmt?.k === 'const') {
        ({ name, nameCol: col, nameEnd: end } = line.stmt);
        kind = 'const';
      }
      if (name === null) continue;
      const key = Assembler.keyOf(name, line.scope);
      const lower = key.toLowerCase();
      const existingKey = this.lowerKeys.get(lower);
      if (existingKey !== undefined) {
        const prev = this.defs.get(existingKey) as SymbolDef;
        const where =
          prev.line.file === line.file
            ? `line ${prev.line.line}`
            : `line ${prev.line.line} of "${prev.line.file}"`;
        const sameCase = existingKey === key;
        this.diags.push({
          severity: 'error',
          code: 'duplicate-symbol',
          message: sameCase
            ? `\`${name}\` is already defined on ${where}.`
            : `\`${name}\` differs from \`${prev.name}\` (${where}) only in upper/lower case.`,
          hint: sameCase
            ? 'Each name can only be defined once. Rename one of them.'
            : '64tass treats these as the same name by default. Rename one of them.',
          line,
          file: line.file,
          lineNo: line.line,
          col,
          end,
        });
        continue;
      }
      this.lowerKeys.set(lower, key);
      this.defs.set(key, { key, name, kind, line, col, end });
    }
  }

  /** Runs passes until stable; returns the stable pass. */
  run(): PassResult {
    let result: PassResult | null = null;
    let before = this.prevValues;
    for (this.passNo = 1; this.passNo <= MAX_PASSES; this.passNo++) {
      result = this.pass();
      const stable = this.passNo > 1 && sameValues(result.values, this.prevValues);
      before = this.prevValues;
      this.prevValues = result.values;
      if (stable) return result;
    }
    const r = result as PassResult;
    // Report at the definition of the first symbol that still moved in the last pass.
    let at: SymbolDef | undefined;
    for (const [key, v] of r.values) {
      if (before.get(key) !== v) {
        at = this.defs.get(key);
        break;
      }
    }
    const line = at?.line ?? this.lines[0];
    r.diags.push({
      severity: 'error',
      code: 'unstable',
      line: line ?? null,
      file: line?.file ?? '',
      lineNo: line?.line ?? 1,
      col: at?.col ?? 1,
      end: at?.end ?? 2,
      message:
        'The addresses of the labels keep changing between passes, so the program could not be laid out.',
      hint: 'Some value depends on itself through the label addresses, for example a `.fill` whose size depends on a label after it, or an address that is zero page only when the instruction using it is 3 bytes long.',
    });
    return r;
  }

  private pass(): PassResult {
    const values = new Map<string, number | null>();
    const results: LineResult[] = [];
    const diags: RawDiagnostic[] = [];
    let pc: number | null = null;
    let reportedNoOrigin = false;

    for (const line of this.lines) {
      const startPc: number | null = pc;
      const res: LineResult = { address: null, bytes: new Uint8Array(0) };
      results.push(res);

      const report = (
        severity: Severity,
        code: DiagnosticCode,
        message: string,
        col: number,
        end: number,
        hint?: string,
      ): void => {
        diags.push({
          severity,
          code,
          message,
          hint,
          line,
          file: line.file,
          lineNo: line.line,
          col,
          end,
        });
      };
      const ctx: EvalContext = {
        pc: startPc,
        lookup: (name, node) => this.lookup(name, line, node, values, report),
        encode: (ch, node) => {
          const v = encodeChar(ch, line.encoding);
          if (v === null) {
            report(
              'error',
              'unencodable-character',
              unencodableMessage(ch, line.encoding),
              node.col,
              node.end,
              unencodableHint(ch),
            );
            return null;
          }
          if (hasUppercase(ch))
            report(
              'warning',
              'uppercase-text',
              uppercaseMessage(line.encoding),
              node.col,
              node.end,
              uppercaseHint(ch),
            );
          return v;
        },
        error: (code, message, node, hint) =>
          report('error', code, message, node.col, node.end, hint),
      };
      const needPc = (col: number, end: number): number => {
        if (pc === null) {
          if (!reportedNoOrigin) {
            report(
              'error',
              'no-origin',
              'The start address has not been set.',
              col,
              end,
              'Add a line like `* = $0810` before the first instruction, label or data.',
            );
            reportedNoOrigin = true;
          }
          pc = 0;
        }
        return pc;
      };

      if (line.label) {
        const key = Assembler.keyOf(line.label.name, line.scope);
        const addr = needPc(line.label.col, line.label.end);
        if (this.defs.get(key)?.line === line) values.set(key, addr);
        res.address = addr;
      }

      const s = line.stmt;
      if (!s) continue;
      switch (s.k) {
        case 'include':
        case 'enc':
          break;
        case 'org': {
          const v = evaluate(s.e, ctx);
          if (v !== null) {
            if (v < 0 || v > 0xffff) {
              report(
                'error',
                'value-out-of-range',
                `The start address ${v < 0 ? v : hex4(v)} is outside memory ($0000-$ffff).`,
                s.e.col,
                s.e.end,
              );
            } else {
              pc = v;
            }
          } else if (pc === null) {
            pc = 0;
            reportedNoOrigin = true;
          }
          break;
        }
        case 'const': {
          const v = evaluate(s.e, ctx);
          const key = Assembler.keyOf(s.name, line.scope);
          if (this.defs.get(key)?.line === line) values.set(key, v);
          if (v !== null) res.value = v;
          break;
        }
        case 'ins': {
          const addr = needPc(s.col, s.end);
          res.address = addr;
          const out = this.encodeInstruction(s, line, addr, ctx, report);
          res.bytes = out.bytes;
          res.mode = out.mode;
          break;
        }
        case 'byte':
        case 'word': {
          const addr = needPc(s.items[0]?.col ?? 1, s.items[0]?.end ?? 2);
          res.address = addr;
          const size = s.k === 'byte' ? 1 : 2;
          const max = s.k === 'byte' ? 0xff : 0xffff;
          const bytes = new Uint8Array(s.items.length * size);
          s.items.forEach((e, i) => {
            const v = evaluate(e, ctx);
            if (v === null) return;
            if (!checkRange(v, max, e, report, s.k === 'byte' ? '`.byte`' : '`.word`')) return;
            bytes[i * size] = v & 0xff;
            if (size === 2) bytes[i * size + 1] = v >> 8;
          });
          res.bytes = bytes;
          break;
        }
        case 'text': {
          const addr = needPc(s.col, s.end);
          res.address = addr;
          const out: number[] = [];
          let warned = false;
          for (const item of s.items) {
            let col = item.col + 1;
            for (const ch of item.text) {
              const v = encodeChar(ch, line.encoding);
              if (v === null) {
                report(
                  'error',
                  'unencodable-character',
                  unencodableMessage(ch, line.encoding),
                  col,
                  col + ch.length,
                  unencodableHint(ch),
                );
                out.push(0);
              } else {
                out.push(v);
              }
              col += ch.length;
            }
            if (!warned && hasUppercase(item.text)) {
              report(
                'warning',
                'uppercase-text',
                uppercaseMessage(line.encoding),
                item.col,
                item.end,
                uppercaseHint(item.text),
              );
              warned = true;
            }
          }
          res.bytes = Uint8Array.from(out);
          break;
        }
        case 'fill': {
          const addr = needPc(s.count.col, s.count.end);
          res.address = addr;
          const n = evaluate(s.count, ctx);
          const fillValue = s.value ? evaluate(s.value, ctx) : null;
          if (n === null) break;
          if (n < 0 || n > 0x10000) {
            report(
              'error',
              'value-out-of-range',
              `\`.fill\` can't reserve ${n} bytes.`,
              s.count.col,
              s.count.end,
              'The count must be between 0 and 65536.',
            );
            break;
          }
          if (s.value) {
            const bytes = new Uint8Array(n);
            if (fillValue !== null && checkRange(fillValue, 0xff, s.value, report, '`.fill`'))
              bytes.fill(fillValue);
            res.bytes = bytes;
          } else {
            res.reserved = n;
          }
          break;
        }
      }

      // Advance the program counter.
      const size = res.bytes.length + (res.reserved ?? 0);
      if (size > 0 && res.address !== null) {
        const next = res.address + size;
        if (next > 0x10000) {
          const col = s.k === 'ins' ? s.col : 1;
          report(
            'error',
            'address-overflow',
            `This goes past the end of memory ($ffff).`,
            col,
            line.text.length + 1,
            'Move the code to a lower address with `* =`.',
          );
          pc = 0x10000;
        } else {
          pc = next;
        }
      }
    }
    return { values, results, diags };
  }

  private lookup(
    name: string,
    line: Line,
    node: Expr,
    values: Map<string, number | null>,
    report: (
      severity: Severity,
      code: DiagnosticCode,
      message: string,
      col: number,
      end: number,
      hint?: string,
    ) => void,
  ): number | null {
    const key = Assembler.keyOf(name, line.scope);
    const def = this.defs.get(key);
    if (def) {
      if (values.has(key)) return values.get(key) as number | null;
      return this.prevValues.get(key) ?? null;
    }
    const caseKey = this.lowerKeys.get(key.toLowerCase());
    if (caseKey !== undefined) {
      const other = this.defs.get(caseKey) as SymbolDef;
      report(
        'error',
        'symbol-case',
        `\`${name}\` is written differently from its definition \`${other.name}\`.`,
        node.col,
        node.end,
        `Write \`${other.name}\` with exactly the same upper and lower case letters everywhere.`,
      );
      return null;
    }
    {
      const candidates: string[] = [];
      for (const d of this.defs.values()) {
        if (name.startsWith('_')) {
          if (d.key.startsWith(`${line.scope}.`)) candidates.push(d.name);
        } else if (!d.name.startsWith('_')) candidates.push(d.name);
      }
      const guess = nearest(name, candidates);
      let hint = guess
        ? `Did you mean \`${guess}\`?`
        : 'Define it as a label (`name:` at the start of a line) or a constant (`name = value`).';
      if (name.startsWith('_') && !guess) {
        const elsewhere = [...this.defs.values()].find((d) => d.name === name);
        if (elsewhere) {
          hint = `\`${name}\` is a local label: it only exists between two plain code labels. The one on line ${elsewhere.line.line} belongs to ${elsewhere.key.startsWith('.') ? 'the start of the program' : `\`${elsewhere.key.split('.')[0]}\``}.`;
        }
      }
      report('error', 'undefined-symbol', `\`${name}\` is not defined.`, node.col, node.end, hint);
    }
    return null;
  }

  private encodeInstruction(
    s: Extract<Stmt, { k: 'ins' }>,
    line: Line,
    pc: number,
    ctx: EvalContext,
    report: (
      severity: Severity,
      code: DiagnosticCode,
      message: string,
      col: number,
      end: number,
      hint?: string,
    ) => void,
  ): { bytes: Uint8Array; mode?: Mode } {
    const mn = s.mn;
    const op = s.op;
    const has = (m: Mode): boolean => opcodeFor(mn, m) !== undefined;
    const emit = (mode: Mode, value = 0): { bytes: Uint8Array; mode: Mode } => {
      const code = opcodeFor(mn, mode) as number;
      const size = MODE_SIZE[mode];
      const bytes = new Uint8Array(size);
      bytes[0] = code;
      if (size >= 2) bytes[1] = value & 0xff;
      if (size === 3) bytes[2] = (value >> 8) & 0xff;
      return { bytes, mode };
    };
    const opEnd = op.k === 'none' ? s.end : op.end;
    const badMode = (message: string, hint?: string): { bytes: Uint8Array } => {
      report(
        'error',
        'bad-addressing-mode',
        message,
        s.col,
        opEnd,
        hint ?? `\`${mn}\` can be written as: ${formsOf(mn)}.`,
      );
      return { bytes: new Uint8Array(0) };
    };
    const written = line.text.slice(s.col - 1, opEnd - 1);

    if (BRANCHES.has(mn)) {
      if (op.k !== 'dir') {
        return badMode(
          `\`${written}\`: a branch takes a label to jump to.`,
          `For example \`${mn} loop\`.`,
        );
      }
      const target = evaluate(op.e, ctx);
      if (target === null) return emit('rel', 0);
      const offset = target - (pc + 2);
      if (offset < -128 || offset > 127) {
        const dist = offset < 0 ? `${-offset} bytes back` : `${offset} bytes forward`;
        const inv = INVERSE_BRANCH[mn] as string;
        const targetText = line.text.slice(op.e.col - 1, op.e.end - 1);
        report(
          'error',
          'branch-out-of-range',
          `\`${mn}\` can't reach ${targetText}: it is ${dist}, but a branch reaches at most 128 bytes back or 127 forward (counted from the next instruction).`,
          s.col,
          opEnd,
          `Branch over a jump instead, which can reach anywhere: \`${inv} skip\`, then \`jmp ${targetText}\`, then \`skip:\` on the next line. Or move the code closer.`,
        );
        return emit('rel', 0);
      }
      return emit('rel', offset & 0xff);
    }

    switch (op.k) {
      case 'none':
        if (has('imp')) return emit('imp');
        if (has('acc')) return emit('acc');
        return badMode(`\`${mn}\` needs an operand.`);
      case 'acc':
        if (has('acc')) return emit('acc');
        if (has('imp')) return badMode(`\`${mn}\` takes no operand.`, `Write just \`${mn}\`.`);
        return badMode(
          `\`${mn} a\` does not exist: \`a\` as an operand only works with \`asl\`, \`lsr\`, \`rol\` and \`ror\`.`,
        );
      case 'imm': {
        if (!has('imm')) {
          if (mn === 'sta' || mn === 'stx' || mn === 'sty') {
            const reg = mn === 'sta' ? 'a' : (mn[2] as string);
            return badMode(
              `\`${written}\`: a store needs an address to write to, not a # value.`,
              `To put a number into memory, load it first: \`ld${reg} ${line.text.slice(op.col - 1, op.end - 1)}\`, then \`${mn} address\`.`,
            );
          }
          if (has('imp')) return badMode(`\`${mn}\` takes no operand.`, `Write just \`${mn}\`.`);
          return badMode(`\`${mn}\` has no immediate (#) mode.`);
        }
        const v = evaluate(op.e, ctx);
        if (v === null) return emit('imm', 0);
        if (v < 0) {
          report(
            'error',
            'negative-value',
            `The value ${v} is negative.`,
            op.e.col,
            op.e.end,
            v >= -128
              ? `A byte holds 0-255. Write the two's-complement byte instead: \`#${hex2(v & 0xff)}\`.`
              : 'A byte holds 0-255.',
          );
          return emit('imm', 0);
        }
        if (v > 0xff) {
          report(
            'error',
            'value-out-of-range',
            `The value ${v} (${'$' + v.toString(16)}) does not fit in a byte (0-255).`,
            op.e.col,
            op.e.end,
            v <= 0xffff
              ? `For the low or high byte of a 16-bit value use \`#<${line.text.slice(op.e.col - 1, op.e.end - 1)}\` or \`#>${line.text.slice(op.e.col - 1, op.e.end - 1)}\`.`
              : undefined,
          );
          return emit('imm', 0);
        }
        return emit('imm', v);
      }
      case 'dir':
      case 'x':
      case 'y': {
        const zpMode: Mode = op.k === 'dir' ? 'zp' : op.k === 'x' ? 'zpx' : 'zpy';
        const absMode: Mode = op.k === 'dir' ? 'abs' : op.k === 'x' ? 'absx' : 'absy';
        if (!has(zpMode) && !has(absMode)) {
          if (op.k === 'dir' && has('imp'))
            return badMode(`\`${mn}\` takes no operand.`, `Write just \`${mn}\`.`);
          if (op.k === 'dir' && mn === 'jmp') return emit('abs', 0); // unreachable: jmp has abs
          return badMode(`\`${mn}\` has no ${op.k === 'dir' ? 'address' : `,${op.k}`} mode.`);
        }
        const v = evaluate(op.e, ctx);
        if (v !== null && !checkAddress(v, op.e, report))
          return emit(has(absMode) ? absMode : zpMode, 0);
        let mode: Mode;
        if (has(zpMode) && v !== null && v <= 0xff) mode = zpMode;
        else if (has(absMode)) mode = absMode;
        else {
          mode = zpMode;
          if (v !== null && v > 0xff) {
            report(
              'error',
              'needs-zero-page',
              `\`${mn} address,${op.k}\` only works with a zero-page address ($00-$ff), but this is ${hex4(v)}.`,
              op.e.col,
              op.e.end,
              `\`${mn}\` can be written as: ${formsOf(mn)}.`,
            );
          }
        }
        if (
          op.k === 'dir' &&
          has('imm') &&
          isValueLike(op.e, (name) => this.valueLike(name, line, 0))
        ) {
          const text = line.text.slice(op.e.col - 1, op.e.end - 1);
          report(
            'warning',
            'missing-hash',
            `\`${mn} ${text}\` uses the byte stored at address ${v ?? text}${v !== null ? ` (${hex2(v)})` : ''}, not the number ${text}.`,
            op.e.col,
            op.e.end,
            `If you meant the number, write \`${mn} #${text}\`. If you meant the address, write it in hex (\`${mn} ${v !== null ? hex2(v) : '$..'}\`) to silence this warning.`,
          );
        }
        return emit(mode, v ?? 0);
      }
      case 'ind': {
        if (!has('ind')) {
          if (has('indy')) {
            return badMode(
              `\`${mn} (address)\` does not exist on the 6502.`,
              `Did you mean \`${mn} ${line.text.slice(op.col - 1, op.end - 1)},y\`? (Set Y to 0 first.)`,
            );
          }
          return badMode(`\`${mn}\` has no indirect mode.`);
        }
        const v = evaluate(op.e, ctx);
        if (v === null) return emit('ind', 0);
        if (!checkAddress(v, op.e, report)) return emit('ind', 0);
        // NMOS 6502 (and the C64's 6510): the high byte of the target is read from the start of the
        // same page, e.g. "JMP ($11FF)" reads $11FF and $1100. Source: footnote *** in
        // https://www.masswerk.at/6502/6502_instruction_set.html. 64tass has the same warning.
        if ((v & 0xff) === 0xff) {
          report(
            'warning',
            'jmp-indirect-bug',
            `\`jmp (${hex4(v)})\` hits a 6502 bug: the high byte of the target is read from ${hex4(v & 0xff00)}, not ${hex4(v + 1)}.`,
            op.col,
            op.end,
            'Move the pointer so that it does not start at the last byte of a page ($xxff).',
          );
        }
        return emit('ind', v);
      }
      case 'indx':
      case 'indy': {
        if (!has(op.k))
          return badMode(
            `\`${mn}\` has no ${op.k === 'indx' ? '(address,x)' : '(address),y'} mode.`,
          );
        const v = evaluate(op.e, ctx);
        if (v === null) return emit(op.k, 0);
        if (!checkAddress(v, op.e, report)) return emit(op.k, 0);
        if (v > 0xff) {
          report(
            'error',
            'needs-zero-page',
            `The pointer for \`${op.k === 'indx' ? '(address,x)' : '(address),y'}\` must be in zero page ($00-$ff), but ${hex4(v)} is not.`,
            op.e.col,
            op.e.end,
            'Keep pointers in zero page, e.g. at $fb/$fc.',
          );
          return emit(op.k, 0);
        }
        return emit(op.k, v);
      }
    }
  }

  /** Whether a symbol's value looks like a plain number (for the missing-# warning). */
  private valueLike(name: string, line: Line, depth: number): boolean {
    if (depth > 16) return false;
    const def = this.defs.get(Assembler.keyOf(name, line.scope));
    if (!def || def.kind !== 'const') return false;
    const s = def.line.stmt;
    if (!s || s.k !== 'const') return false;
    return isValueLike(s.e, (n) => this.valueLike(n, def.line, depth + 1));
  }
}

function sameValues(a: Map<string, number | null>, b: Map<string, number | null>): boolean {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

type Reporter = (
  severity: Severity,
  code: DiagnosticCode,
  message: string,
  col: number,
  end: number,
  hint?: string,
) => void;

function checkRange(v: number, max: number, e: Expr, report: Reporter, what: string): boolean {
  if (v < 0) {
    report(
      'error',
      'negative-value',
      `The value ${v} is negative; ${what} stores values from 0 to ${max}.`,
      e.col,
      e.end,
      max === 0xff && v >= -128
        ? `Write the two's-complement byte instead: \`${hex2(v & 0xff)}\`.`
        : undefined,
    );
    return false;
  }
  if (v > max) {
    report(
      'error',
      'value-out-of-range',
      `The value ${v} (${'$' + v.toString(16)}) is too large; ${what} stores values from 0 to ${max} (${max === 0xff ? '$ff' : '$ffff'}).`,
      e.col,
      e.end,
      max === 0xff && v <= 0xffff
        ? 'Use `.word` for 16-bit values, or `<value` / `>value` for its low / high byte.'
        : undefined,
    );
    return false;
  }
  return true;
}

function checkAddress(v: number, e: Expr, report: Reporter): boolean {
  if (v < 0) {
    report(
      'error',
      'negative-value',
      `The address ${v} is negative.`,
      e.col,
      e.end,
      'Addresses go from $0000 to $ffff.',
    );
    return false;
  }
  if (v > 0xffff) {
    report(
      'error',
      'value-out-of-range',
      `The address ${'$' + v.toString(16)} is outside memory ($0000-$ffff).`,
      e.col,
      e.end,
    );
    return false;
  }
  return true;
}

function unencodableMessage(ch: string, enc: Encoding): string {
  return `The character \`${ch}\` can't be stored in the "${enc}" encoding.`;
}
function unencodableHint(ch: string): string {
  if (ch === '{' || ch === '}')
    return 'Escape sequences such as `{clr}` are not supported. Store control codes with `.byte`, e.g. `.byte 147`.';
  return 'Letters, digits, space and most punctuation work. For other characters use `.byte` with the code.';
}
function uppercaseMessage(enc: Encoding): string {
  return enc === 'screen'
    ? 'Capital letters become graphics symbols in screen code (e.g. "A" is $41, the ♠ symbol, in the default character set).'
    : 'Capital letters become shifted PETSCII codes (e.g. "A" is $c1, the ♠ symbol, in the default character set).';
}
function uppercaseHint(text: string): string {
  return `Write lower case to get the normal capital letters on screen: \`${text.toLowerCase()}\`.`;
}

// ---------------------------------------------------------------------------------------------
// Entry point

/**
 * Assembles a program. `files` maps file names (e.g. `main.asm`, `lib/math.asm`) to their text;
 * `entry` names the file to start from. `.include` paths are relative to the including file.
 */
export function assemble(files: Record<string, string>, entry: string): AssembleResult {
  const parser = new Parser(files);
  const raw: RawDiagnostic[] = [];
  if (!Object.prototype.hasOwnProperty.call(files, entry)) {
    raw.push({
      severity: 'error',
      code: 'file-not-found',
      message: `There is no file called "${entry}".`,
      line: null,
      file: entry,
      lineNo: 1,
      col: 1,
      end: 1,
    });
    return finish(raw, [], null, new Map());
  }
  parser.parseFile(entry);
  raw.push(...parser.diags);

  const asm = new Assembler(parser.lines);
  asm.collectDefinitions();
  raw.push(...asm.diags);
  const pass = asm.run();
  raw.push(...pass.diags);

  const labels = new Map<string, number>();
  for (const [key, v] of pass.values)
    if (v !== null) labels.set(key.startsWith('.') ? key.slice(1) : key, v);
  return finish(raw, parser.lines, pass, labels);
}

function finish(
  raw: RawDiagnostic[],
  lines: Line[],
  pass: PassResult | null,
  labels: Map<string, number>,
): AssembleResult {
  const diagnostics: Diagnostic[] = raw
    .map((d, i) => ({ d, i }))
    .sort(
      (a, b) => (a.d.line?.index ?? -1) - (b.d.line?.index ?? -1) || a.d.col - b.d.col || a.i - b.i,
    )
    .map(({ d }) => {
      const out: Diagnostic = {
        severity: d.severity,
        code: d.code,
        message: d.message,
        file: d.file,
        line: d.lineNo,
        column: d.col,
        endColumn: Math.max(d.end, d.col + 1),
      };
      if (d.hint !== undefined) out.hint = d.hint;
      return out;
    });
  // Drop exact duplicates (the same problem reported twice for one spot).
  const seen = new Set<string>();
  const unique = diagnostics.filter((d) => {
    const k = `${d.file}:${d.line}:${d.column}:${d.code}:${d.message}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const listing: ListingLine[] = [];
  const addressToLine = new Map<number, SourceLocation>();
  const owner = new Map<number, Line>();
  const chunks: { start: number; bytes: Uint8Array }[] = [];
  const overlapDiags: Diagnostic[] = [];
  if (pass) {
    lines.forEach((line, i) => {
      const r = pass.results[i] as LineResult;
      const entry: ListingLine = {
        file: line.file,
        line: line.line,
        address: r.address,
        bytes: r.bytes,
      };
      if (r.value !== undefined) entry.value = r.value;
      if (line.stmt?.k === 'ins') entry.mnemonic = line.stmt.mn;
      listing.push(entry);
      if (r.address === null || r.bytes.length === 0) return;
      let reported = false;
      for (let k = 0; k < r.bytes.length; k++) {
        const a = r.address + k;
        const prev = owner.get(a);
        if (prev && !reported) {
          reported = true;
          overlapDiags.push({
            severity: 'error',
            code: 'overlap',
            file: line.file,
            line: line.line,
            column: 1,
            endColumn: line.text.length + 1,
            message: `This writes to ${hex4(a)}, which ${prev.file === line.file ? `line ${prev.line}` : `line ${prev.line} of "${prev.file}"`} already filled.`,
            hint: 'Two parts of the program overlap in memory. Check the `* =` addresses.',
          });
        }
        owner.set(a, line);
        addressToLine.set(a, { file: line.file, line: line.line });
      }
      chunks.push({ start: r.address, bytes: r.bytes });
    });
  }
  const all = [...unique, ...overlapDiags];
  const ok = !all.some((d) => d.severity === 'error');

  let segments: Segment[] = [];
  let prg: Uint8Array | null = null;
  if (ok && chunks.length > 0) {
    chunks.sort((a, b) => a.start - b.start);
    // Group touching chunks into runs, then copy each run once.
    const runs: { start: number; end: number; parts: typeof chunks }[] = [];
    for (const c of chunks) {
      const last = runs[runs.length - 1];
      if (last && last.end === c.start) {
        last.parts.push(c);
        last.end += c.bytes.length;
      } else {
        runs.push({ start: c.start, end: c.start + c.bytes.length, parts: [c] });
      }
    }
    segments = runs.map((run) => {
      const out = new Uint8Array(run.end - run.start);
      for (const p of run.parts) out.set(p.bytes, p.start - run.start);
      return { start: run.start, bytes: out };
    });
    const lo = (segments[0] as Segment).start;
    const lastSeg = segments[segments.length - 1] as Segment;
    const hi = lastSeg.start + lastSeg.bytes.length;
    prg = new Uint8Array(2 + hi - lo);
    prg[0] = lo & 0xff;
    prg[1] = lo >> 8;
    for (const sg of segments) prg.set(sg.bytes, 2 + sg.start - lo);
  } else if (!ok) {
    segments = [];
  }

  const labelsObj: Record<string, number> = {};
  for (const [k, v] of labels) labelsObj[k] = v;
  return { ok, diagnostics: all, segments, prg, listing, labels: labelsObj, addressToLine };
}
