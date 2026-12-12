// Expressions: parsing tokens into a tree, and evaluating the tree.
//
// Grammar (a subset of 64tass expressions):
//   expr    := ('<' | '>') expr          only at the start of an operand or right after '('
//            | sum
//   sum     := product (('+' | '-') product)*
//   product := unary (('*' | '/') unary)*
//   unary   := '-' unary | primary
//   primary := number | 'c' | symbol | '*' | '(' expr ')'
//
// 64tass applies `<` and `>` to the whole expression to their right (`<label+1` is
// `<(label+1)`); see the manual's "Bit string extraction operators". We only allow them where
// that reading is the obvious one and ask for parentheses elsewhere. `/` is floor division as in
// 64tass ("Integer division is a floor division").

import type { Token } from './lexer.js';
import type { DiagnosticCode } from './types.js';

export type Expr =
  | { k: 'num'; value: number; base: 'dec' | 'hex' | 'bin'; col: number; end: number }
  | { k: 'char'; ch: string; col: number; end: number }
  | { k: 'sym'; name: string; col: number; end: number }
  | { k: 'pc'; col: number; end: number }
  | { k: 'neg'; e: Expr; col: number; end: number }
  | { k: 'lo' | 'hi'; e: Expr; col: number; end: number }
  | { k: 'bin'; op: '+' | '-' | '*' | '/'; l: Expr; r: Expr; col: number; end: number };

export class SourceError extends Error {
  constructor(
    readonly code: DiagnosticCode,
    message: string,
    readonly col: number,
    readonly end: number,
    readonly hint?: string,
  ) {
    super(message);
  }
}

/** A cursor over a line's tokens. */
export class TokenStream {
  pos = 0;
  constructor(
    readonly tokens: Token[],
    readonly lineEnd: number,
  ) {}
  peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset];
  }
  next(): Token | undefined {
    return this.tokens[this.pos++];
  }
  atEnd(): boolean {
    return this.pos >= this.tokens.length;
  }
  isOp(text: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t !== undefined && t.kind === 'op' && t.text === text;
  }
  /** Column just after the last token, for "missing something here" errors. */
  endCol(): number {
    const last = this.tokens[this.tokens.length - 1];
    return last ? last.end : this.lineEnd;
  }
}

/** Parses an expression. `stopAtComma` is always true in practice: commas end an operand. */
export function parseExpr(ts: TokenStream): Expr {
  return parseTop(ts);
}

function parseTop(ts: TokenStream): Expr {
  const t = ts.peek();
  if (t && t.kind === 'op' && (t.text === '<' || t.text === '>')) {
    ts.next();
    const e = parseTop(ts);
    return { k: t.text === '<' ? 'lo' : 'hi', e, col: t.col, end: e.end };
  }
  return parseSum(ts);
}

function parseSum(ts: TokenStream): Expr {
  let l = parseProduct(ts);
  for (;;) {
    const t = ts.peek();
    if (!t || t.kind !== 'op' || (t.text !== '+' && t.text !== '-')) return l;
    ts.next();
    const r = parseProduct(ts);
    l = { k: 'bin', op: t.text, l, r, col: l.col, end: r.end };
  }
}

function parseProduct(ts: TokenStream): Expr {
  let l = parseUnary(ts);
  for (;;) {
    const t = ts.peek();
    if (!t || t.kind !== 'op' || (t.text !== '*' && t.text !== '/')) return l;
    ts.next();
    const r = parseUnary(ts);
    l = { k: 'bin', op: t.text, l, r, col: l.col, end: r.end };
  }
}

function parseUnary(ts: TokenStream): Expr {
  const t = ts.peek();
  if (t && t.kind === 'op' && t.text === '-') {
    ts.next();
    const e = parseUnary(ts);
    return { k: 'neg', e, col: t.col, end: e.end };
  }
  if (t && t.kind === 'op' && t.text === '+') {
    throw new SourceError(
      'unsupported-syntax',
      'A leading `+` is not supported here.',
      t.col,
      t.end,
      'Remove the `+`. (Anonymous `+` labels are not supported either: give the label a name.)',
    );
  }
  return parsePrimary(ts);
}

function parsePrimary(ts: TokenStream): Expr {
  const t = ts.next();
  if (!t) {
    const c = ts.endCol();
    throw new SourceError(
      'syntax',
      'A value is missing at the end of the line.',
      c,
      c + 1,
      'Add a number or a label, e.g. `$d020` or `loop`.',
    );
  }
  switch (t.kind) {
    case 'number':
      return {
        k: 'num',
        value: t.value as number,
        base: t.base as 'dec' | 'hex' | 'bin',
        col: t.col,
        end: t.end,
      };
    case 'ident':
      return { k: 'sym', name: t.text, col: t.col, end: t.end };
    case 'string': {
      if (t.text.length === 0) {
        throw new SourceError(
          'bad-string',
          'An empty character constant has no value.',
          t.col,
          t.end,
          "Put one character between the quotes, e.g. 'a'.",
        );
      }
      if ([...t.text].length !== 1) {
        throw new SourceError(
          'bad-string',
          `\`${t.quote}${t.text}${t.quote}\` is more than one character, so it is not a single value.`,
          t.col,
          t.end,
          'Use `.text` to store a string of characters.',
        );
      }
      return { k: 'char', ch: t.text, col: t.col, end: t.end };
    }
    case 'directive':
      throw new SourceError('syntax', `Unexpected \`${t.text}\` in a value.`, t.col, t.end);
    case 'op':
      break;
  }
  if (t.text === '*') return { k: 'pc', col: t.col, end: t.end };
  if (t.text === '(') {
    const e = parseTop(ts);
    const close = ts.next();
    if (!close || close.kind !== 'op' || close.text !== ')') {
      const c = close ? close.col : ts.endCol();
      throw new SourceError(
        'syntax',
        'A `(` has no matching `)`.',
        t.col,
        c,
        'Add the missing `)`.',
      );
    }
    return { ...e, col: t.col, end: close.end } as Expr;
  }
  if (t.text === '<' || t.text === '>') {
    throw new SourceError(
      'unsupported-syntax',
      `\`${t.text}\` (${t.text === '<' ? 'low' : 'high'} byte) must start the value or follow \`(\`.`,
      t.col,
      t.end,
      `In 64tass \`${t.text}\` applies to everything to its right. Use parentheses to say what you mean, e.g. \`(${t.text}label)+1\` or \`${t.text}(label+1)\`.`,
    );
  }
  if (t.text === ')')
    throw new SourceError('syntax', 'This `)` has no matching `(`.', t.col, t.end);
  if (t.text === ',')
    throw new SourceError('syntax', 'A value is missing before this comma.', t.col, t.end);
  if (t.text === '#') {
    throw new SourceError(
      'syntax',
      '`#` (immediate value) can only come directly after the instruction name.',
      t.col,
      t.end,
    );
  }
  throw new SourceError(
    'syntax',
    `Expected a value but found \`${t.text}\`.`,
    t.col,
    t.end,
    'A value is a number ($hex, %binary or decimal), a label, a character in quotes, or `*`.',
  );
}

export interface EvalContext {
  /** The program counter at the start of the current line, or null if not set. */
  pc: number | null;
  /** Returns a symbol's value, null when not known (yet). May report a diagnostic. */
  lookup(name: string, node: Expr): number | null;
  /** Encodes a character constant, or reports and returns null. */
  encode(ch: string, node: Expr): number | null;
  error(code: DiagnosticCode, message: string, node: Expr, hint?: string): void;
}

/** Evaluates `e`. Returns null when some part is not known yet or an error was reported. */
export function evaluate(e: Expr, ctx: EvalContext): number | null {
  switch (e.k) {
    case 'num':
      return e.value;
    case 'char':
      return ctx.encode(e.ch, e);
    case 'sym':
      return ctx.lookup(e.name, e);
    case 'pc':
      if (ctx.pc === null) {
        ctx.error(
          'no-origin',
          '`*` (the current address) has no value yet.',
          e,
          'Set the start address first, e.g. `* = $0810`.',
        );
      }
      return ctx.pc;
    case 'neg': {
      const v = evaluate(e.e, ctx);
      return v === null ? null : -v;
    }
    case 'lo':
    case 'hi': {
      const v = evaluate(e.e, ctx);
      if (v === null) return null;
      if (v < 0) {
        ctx.error(
          'negative-value',
          `The value is negative (${v}), so it has no ${e.k === 'lo' ? 'low' : 'high'} byte here.`,
          e,
        );
        return null;
      }
      return e.k === 'lo' ? v & 0xff : Math.floor(v / 256) & 0xff;
    }
    case 'bin': {
      const l = evaluate(e.l, ctx);
      const r = evaluate(e.r, ctx);
      if (l === null || r === null) return null;
      switch (e.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          if (r === 0) {
            ctx.error('division-by-zero', 'Division by zero.', e.r);
            return null;
          }
          return Math.floor(l / r);
      }
    }
  }
}

/** Symbols an expression refers to. */
export function symbolsIn(e: Expr, out: Expr[] = []): Expr[] {
  switch (e.k) {
    case 'sym':
      out.push(e);
      break;
    case 'neg':
    case 'lo':
    case 'hi':
      symbolsIn(e.e, out);
      break;
    case 'bin':
      symbolsIn(e.l, out);
      symbolsIn(e.r, out);
      break;
    default:
      break;
  }
  return out;
}

/**
 * True when the expression is built only from decimal numbers, character constants and symbols
 * for which `valueLikeSymbol` says yes. Used for the "missing #" warning: `lda 40` is far more
 * likely meant as `lda #40` than as "read address 40".
 */
export function isValueLike(e: Expr, valueLikeSymbol: (name: string) => boolean): boolean {
  switch (e.k) {
    case 'num':
      return e.base === 'dec';
    case 'char':
      return true;
    case 'sym':
      return valueLikeSymbol(e.name);
    case 'pc':
      return false;
    case 'neg':
    case 'lo':
    case 'hi':
      return isValueLike(e.e, valueLikeSymbol);
    case 'bin':
      return isValueLike(e.l, valueLikeSymbol) && isValueLike(e.r, valueLikeSymbol);
  }
}
