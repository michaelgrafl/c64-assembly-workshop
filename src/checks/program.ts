// Assembling a lesson program: the learner's files plus a BASIC stub, so `RUN` starts it.
import { assemble, basicStub, type AssembleResult } from '../assembler';

/** Name of the generated entry file that holds the BASIC stub and includes the learner's file. */
export const STUB_FILE = '(basic stub)';

/**
 * Assemble `main` (one of `files`) behind a BASIC stub `10 SYS <entry>`. The stub lives in its own
 * generated file that `.include`s `main`, so diagnostics and the listing keep the learner's own file
 * names and line numbers. `main` must place its code at `entry` (lessons use `* = $0810`).
 */
export function assembleProgram(
  files: Record<string, string>,
  main: string,
  entry: number,
): AssembleResult {
  if (files[STUB_FILE] !== undefined) throw new Error(`"${STUB_FILE}" is a reserved file name`);
  const stub = `${basicStub(entry)}\n        .include "${main}"\n`;
  return assemble({ ...files, [STUB_FILE]: stub }, STUB_FILE);
}

/** True if the program emits a byte at `addr`. */
export function emitsAt(program: AssembleResult, addr: number): boolean {
  return program.segments.some((s) => addr >= s.start && addr < s.start + s.bytes.length);
}
