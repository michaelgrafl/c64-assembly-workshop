// Node-only (tests): one ProgramRunner per process, booted once. Not for browser code.
import { createMachine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { ProgramRunner } from './runner';

let shared: Promise<ProgramRunner> | null = null;

/** A runner on a real emulator with the ROMs from roms/, booted to READY. once per process. */
export function nodeRunner(): Promise<ProgramRunner> {
  shared ??= (async () => new ProgramRunner(await createMachine(await loadRoms())))();
  return shared;
}
