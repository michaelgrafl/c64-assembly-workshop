// Splits one source line into tokens. Columns are 1-based; `end` is exclusive.

export type TokenKind = 'ident' | 'directive' | 'number' | 'string' | 'op';

export interface Token {
  kind: TokenKind;
  /** Source text of the token (for strings: the decoded contents, without quotes). */
  text: string;
  col: number;
  end: number;
  /** True when whitespace comes directly before this token. */
  spaceBefore: boolean;
  /** For numbers: the value and how it was written. */
  value?: number;
  base?: 'dec' | 'hex' | 'bin';
  /** For strings: the quote character used. */
  quote?: string;
}

export interface LexError {
  code:
    | 'unexpected-character'
    | 'unterminated-string'
    | 'syntax'
    | 'number-too-large'
    | 'unsupported-syntax';
  message: string;
  hint?: string;
  col: number;
  end: number;
}

export interface LexedLine {
  tokens: Token[];
  /** Column where a `;` comment starts, if any. */
  commentCol: number | null;
  error: LexError | null;
}

const OPS = new Set(['+', '-', '*', '/', '<', '>', '(', ')', ',', '#', '=', ':']);
const MAX_NUMBER = 0xffffffff;

function isIdentStart(c: string): boolean {
  return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_';
}
function isIdentChar(c: string): boolean {
  return isIdentStart(c) || (c >= '0' && c <= '9');
}
function isHex(c: string): boolean {
  return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
}

export function lexLine(src: string): LexedLine {
  const tokens: Token[] = [];
  let i = 0;
  const n = src.length;
  const fail = (e: LexError): LexedLine => ({ tokens, commentCol: null, error: e });

  while (i < n) {
    const start = i;
    while (i < n && (src[i] === ' ' || src[i] === '\t')) i++;
    const spaceBefore = i > start;
    if (i >= n) break;
    const c = src[i] as string;
    const col = i + 1;

    if (c === ';') return { tokens, commentCol: col, error: null };

    if (isIdentStart(c)) {
      let j = i + 1;
      while (j < n && isIdentChar(src[j] as string)) j++;
      tokens.push({ kind: 'ident', text: src.slice(i, j), col, end: j + 1, spaceBefore });
      i = j;
      continue;
    }

    if (c === '.' && i + 1 < n && isIdentStart(src[i + 1] as string)) {
      let j = i + 1;
      while (j < n && isIdentChar(src[j] as string)) j++;
      tokens.push({ kind: 'directive', text: src.slice(i, j), col, end: j + 1, spaceBefore });
      i = j;
      continue;
    }

    if (c === '$' || c === '%' || (c >= '0' && c <= '9')) {
      let j = i;
      let digits: string;
      let base: 'dec' | 'hex' | 'bin';
      if (c === '$') {
        j++;
        while (j < n && isHex(src[j] as string)) j++;
        digits = src.slice(i + 1, j);
        base = 'hex';
        if (digits === '') {
          return fail({
            code: 'syntax',
            message: 'A `$` must be followed by hex digits (0-9, a-f).',
            hint: 'For example `$d020`.',
            col,
            end: col + 1,
          });
        }
      } else if (c === '%') {
        j++;
        while (j < n && (src[j] === '0' || src[j] === '1')) j++;
        digits = src.slice(i + 1, j);
        base = 'bin';
        if (digits === '') {
          return fail({
            code: 'syntax',
            message: 'A `%` must be followed by binary digits (0 and 1).',
            hint: 'For example `%00010000`.',
            col,
            end: col + 1,
          });
        }
      } else {
        while (j < n && src[j]! >= '0' && src[j]! <= '9') j++;
        digits = src.slice(i, j);
        base = 'dec';
      }
      // A number must not run straight into letters or digits of another base: `0x10`, `10h`, `$1g`.
      if (j < n && (isIdentChar(src[j] as string) || src[j] === '.')) {
        let k = j;
        while (k < n && (isIdentChar(src[k] as string) || src[k] === '.')) k++;
        const word = src.slice(i, k);
        const hint = /^0x[0-9a-f]+$/i.test(word)
          ? `Write hex numbers with a dollar sign: \`$${word.slice(2)}\`.`
          : base === 'bin'
            ? 'Binary numbers contain only 0 and 1.'
            : base === 'dec'
              ? 'Hex numbers start with `$`, binary numbers with `%`. Labels must start with a letter.'
              : 'Hex digits are 0-9 and a-f.';
        return fail({
          code: 'syntax',
          message: `\`${word}\` is not a number this assembler understands.`,
          hint,
          col,
          end: k + 1,
        });
      }
      const value =
        base === 'hex'
          ? parseInt(digits, 16)
          : base === 'bin'
            ? parseInt(digits, 2)
            : parseInt(digits, 10);
      if (!(value <= MAX_NUMBER)) {
        return fail({
          code: 'number-too-large',
          message: `The number \`${src.slice(i, j)}\` is too large.`,
          hint: 'The 6502 works with bytes ($00-$ff) and 16-bit addresses ($0000-$ffff).',
          col,
          end: j + 1,
        });
      }
      tokens.push({
        kind: 'number',
        text: src.slice(i, j),
        value,
        base,
        col,
        end: j + 1,
        spaceBefore,
      });
      i = j;
      continue;
    }

    if (c === '"' || c === "'") {
      let j = i + 1;
      let text = '';
      let closed = false;
      while (j < n) {
        const d = src[j] as string;
        if (d === c) {
          if (src[j + 1] === c) {
            text += c;
            j += 2;
            continue;
          }
          closed = true;
          j++;
          break;
        }
        text += d;
        j++;
      }
      if (!closed) {
        return fail({
          code: 'unterminated-string',
          message: `This text has no closing ${c}.`,
          hint: `Add a ${c} at the end of the text.`,
          col,
          end: n + 1,
        });
      }
      tokens.push({ kind: 'string', text, quote: c, col, end: j + 1, spaceBefore });
      i = j;
      continue;
    }

    if (OPS.has(c)) {
      tokens.push({ kind: 'op', text: c, col, end: col + 1, spaceBefore });
      i++;
      continue;
    }

    if (c === '@' && /^@[bwl]/i.test(src.slice(i, i + 2))) {
      return fail({
        code: 'unsupported-syntax',
        message: `Address size forcing (\`${src.slice(i, i + 2)}\`) is not supported here.`,
        hint: 'The assembler picks zero page or absolute addressing from the value.',
        col,
        end: col + 2,
      });
    }

    const shown = c === '\t' ? 'tab' : c;
    return fail({
      code: 'unexpected-character',
      message: `Unexpected character \`${shown}\`.`,
      hint:
        c === '[' || c === ']'
          ? 'Use round brackets `( )` for grouping and for indirect addressing.'
          : '&|^~!'.includes(c)
            ? 'Only the operators + - * / < > and brackets are supported.'
            : 'Comments start with `;`.',
      col,
      end: col + 1,
    });
  }
  return { tokens, commentCol: null, error: null };
}
