// Booting the C64 and starting a program on it. Pure TS: runs in the web worker and under Node.
//
// "Assemble & run" (docs/runtime.md):
//   1. restore the post-boot snapshot (the READY. prompt, taken once by bootToReady),
//   2. copy the PRG into RAM with loadPrg (like LOAD"…",8,1),
//   3. put RUN or SYS <address> plus RETURN into the KERNAL keyboard buffer,
//   4. let the machine run: BASIC reads the line from the buffer within a frame, echoes it and
//      executes it, exactly as if it had been typed.

import { BASIC_START, type AssembleResult } from '../assembler';
import type { Machine } from '../emulator';

/** Keyboard buffer: 10 bytes of PETSCII at $0277-$0280 (KEYD), count in $C6 (NDX).
 *  "Mapping the Commodore 64" (S. Leemon, 1984), locations 198 and 631-640; 649 (XMAX) is the
 *  maximum length, 10 after the KERNAL's power-on initialisation. Verified in launch.test.ts. */
export const KEYD = 0x0277;
export const NDX = 0x00c6;
export const KEY_BUFFER_SIZE = 10;

/** Screen codes of "READY." (R=18 E=5 A=1 D=4 Y=25 .=46). */
const READY = [18, 5, 1, 4, 25, 46];
const SCREEN = 0x0400;
const MAX_BOOT_FRAMES = 600;
/** Frames run after READY. appears, so the KERNAL is waiting in its input loop. */
const SETTLE_FRAMES = 5;

export function screenHasReady(m: Machine): boolean {
  const screen = m.readRam(SCREEN, 1000);
  outer: for (let i = 0; i <= screen.length - READY.length; i++) {
    for (let j = 0; j < READY.length; j++) if (screen[i + j] !== READY[j]) continue outer;
    return true;
  }
  return false;
}

/** Cold start and run until BASIC shows READY. Returns the frames it took. */
export function bootToReady(m: Machine): number {
  m.reset();
  for (let frame = 1; frame <= MAX_BOOT_FRAMES; frame++) {
    m.runFrames(1);
    if (screenHasReady(m)) {
      m.runFrames(SETTLE_FRAMES);
      return frame + SETTLE_FRAMES;
    }
  }
  throw new Error(`the C64 did not reach READY. within ${MAX_BOOT_FRAMES} frames`);
}

/** PETSCII for the characters a launch command uses (upper case, digits, space, RETURN). */
function petscii(text: string): Uint8Array {
  return Uint8Array.from(text, (ch) => {
    if (ch === '\r') return 13;
    if (!/^[A-Z0-9 ]$/.test(ch)) throw new Error(`cannot put ${JSON.stringify(ch)} in the buffer`);
    return ch.charCodeAt(0); // PETSCII equals ASCII for these
  });
}

/** Put a short command (at most 10 characters including RETURN) into the keyboard buffer. */
export function queueCommand(m: Machine, command: string): void {
  const bytes = petscii(command);
  if (bytes.length > KEY_BUFFER_SIZE) {
    throw new Error(`"${command.trim()}" does not fit the ${KEY_BUFFER_SIZE}-key buffer`);
  }
  m.write(KEYD, bytes);
  m.write(NDX, Uint8Array.of(bytes.length));
}

export interface LaunchPlan {
  /** The line BASIC executes, e.g. `SYS 2064` or `RUN`. */
  command: string;
  /** Where the program's code starts (the SYS address, or $0801 for RUN). */
  entry: number;
}

/**
 * How to start an assembled program:
 * - a program loaded at $0801 (it starts with a BASIC line, e.g. from basicStub) is started with RUN;
 * - otherwise SYS to the label `start` if the program defines one, else to its load address.
 */
export function launchPlan(result: Pick<AssembleResult, 'prg' | 'labels'>): LaunchPlan | null {
  const prg = result.prg;
  if (!prg || prg.length < 3) return null;
  const load = prg[0]! | (prg[1]! << 8);
  if (load === BASIC_START) return { command: 'RUN', entry: BASIC_START };
  const start = result.labels['start'];
  const entry = start !== undefined && start >= 0 && start <= 0xffff ? start : load;
  return { command: `SYS ${entry}`, entry };
}

/** Load the PRG into the machine (which should be at READY.) and queue the command that starts it. */
export function launch(
  m: Machine,
  prg: Uint8Array,
  plan: LaunchPlan,
): { start: number; end: number } {
  const range = m.loadPrg(prg);
  queueCommand(m, plan.command + '\r');
  return range;
}
