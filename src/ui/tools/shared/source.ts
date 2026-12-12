// Bytes in and out of the drawing tools (T-074, T-075): number formats, labels the learner's names
// become, and reading pasted text through our own assembler. Pure TS, no DOM.
import { MNEMONICS, assemble } from '../../../assembler';

export type ByteFormat = 'binary' | 'hex';

export const formatByte = (b: number, f: ByteFormat): string =>
  f === 'binary' ? '%' + b.toString(2).padStart(8, '0') : '$' + b.toString(16).padStart(2, '0');

/** The indent of generated `.byte` lines. */
export const INDENT = '        ';

/**
 * A name the learner gave turned into a 64tass label: letters, digits and _, not starting with a
 * digit, and not a register or a mnemonic. `kind` stands in for an empty name and is added where
 * the name alone cannot be a label.
 */
export function labelFor(name: string, kind: string): string {
  const s = name
    .trim()
    .replace(/[^A-Za-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!s) return kind;
  if (/^[0-9]/.test(s)) return `${kind}_${s}`;
  const lower = s.toLowerCase();
  if (['a', 'x', 'y'].includes(lower) || MNEMONICS.includes(lower)) return `${s}_${kind}`;
  return s;
}

/** Where pasted text is assembled: labels in it count from here. */
export const PASTE_ORIGIN = 0x2000;

export type Assembled = { bytes: number[]; labels: Record<string, number> } | { error: string };

/**
 * Text the learner pasted, assembled at PASTE_ORIGIN: 64tass source (`.byte` lines with labels
 * and comments, in any number format the assembler reads) or plain numbers separated by commas,
 * spaces or lines. Line numbers in an error are the learner's.
 */
export function assemblePasted(text: string): Assembled {
  const trimmed = text.trim();
  const hasDirective = /(^|\s)\.byte\b/i.test(trimmed);
  const source = hasDirective
    ? trimmed
    : trimmed
        .split('\n')
        .map((l) => l.replace(/;.*$/, '').trim())
        .filter((l) => l)
        .map((l) => `.byte ${l.split(/[\s,]+/).join(', ')}`)
        .join('\n');
  const r = assemble(
    { 'paste.asm': `* = $${PASTE_ORIGIN.toString(16)}\n${source}\n` },
    'paste.asm',
  );
  const error = r.diagnostics.find((d) => d.severity === 'error');
  if (error || !r.prg) {
    return { error: `Line ${(error?.line ?? 2) - 1}: ${error?.message ?? 'no bytes'}` };
  }
  return { bytes: Array.from(r.prg.slice(2)), labels: r.labels };
}
