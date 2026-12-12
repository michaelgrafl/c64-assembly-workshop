// Export the assembled program as a `.prg` file (T-072): what the learner downloads to run on a
// real C64 or in another emulator. Pure TS apart from `downloadPrg`, which needs a document.
//
// The file is exactly `AssembleResult.prg`, the bytes "Assemble & run" launches: a two-byte load
// address, low byte first, then the program's bytes. That is the CBM PRG format (C64-Wiki "PRG",
// https://www.c64-wiki.com/wiki/PRG) and what 64tass writes by default (cross-checked in
// prg.test.ts). A lesson program starts at $0801, the start of BASIC memory, with the BASIC line
// `10 SYS <entry>` (src/assembler/basicStub.ts), so after LOAD"NAME",8,1 the command RUN starts it.
import type { AssembleResult } from '../../assembler';
import type { Lesson } from '../../course';

export type PrgExport =
  | { ok: true; name: string; bytes: Uint8Array<ArrayBuffer> }
  | { ok: false; name: string; reason: string };

/**
 * The file name for a lesson's program: its slug without the lesson number, e.g.
 * "2.4-counting-down" gives "counting-down.prg" and a capstone lesson "10.4-breakout" gives
 * "breakout.prg". Lower case letters, digits and dashes only, so it is a safe name everywhere.
 */
export function prgFileName(lesson: Pick<Lesson, 'slug' | 'id'>): string {
  const base = lesson.slug
    .replace(/^\d+(\.\d+)*(-|$)/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base || `lesson-${lesson.id.replace(/[^0-9]+/g, '-')}`}.prg`;
}

/** What the Export control offers for an assembly result: the bytes, or why there are none. */
export function prgExport(
  result: Pick<AssembleResult, 'ok' | 'prg' | 'diagnostics'>,
  name: string,
): PrgExport {
  if (!result.ok) {
    const errors = result.diagnostics.filter((d) => d.severity === 'error').length;
    const what = errors === 1 ? 'an error' : `${errors} errors`;
    return {
      ok: false,
      name,
      reason: `The program does not assemble (${what}). Fix it to export.`,
    };
  }
  if (!result.prg || result.prg.length < 3) {
    return { ok: false, name, reason: 'Nothing to export: the program has no bytes.' };
  }
  return { ok: true, name, bytes: result.prg.slice() };
}

/** Download the bytes as a file: a Blob and a temporary link, no server (ADR-0002). */
export function downloadPrg(
  bytes: Uint8Array<ArrayBuffer>,
  name: string,
  doc: Document = document,
): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  a.hidden = true;
  doc.body.append(a);
  a.click();
  a.remove();
  // The click starts the download synchronously; revoke later anyway, as some browsers read late.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
