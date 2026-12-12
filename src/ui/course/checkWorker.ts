// Web worker entry of the check machine (ADR-0012): a second C64 that only runs checks, so a check
// run (which restores the boot snapshot) never disturbs the C64 the learner is watching.
import { ProgramRunner } from '../../checks';
import { runCheckRequest, loadCourse } from '../../course';
import { loadFixtures } from '../../course/fixtures';
import { createMachine } from '../../emulator';
import { fetchRoms } from '../../runtime/roms';
import type { CheckerReply, CheckerRequest } from './checker';

let runner: Promise<ProgramRunner> | null = null;

const reply = (msg: CheckerReply, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(msg, transfer);

self.addEventListener('message', (event: MessageEvent<CheckerRequest>) => {
  const { id } = event.data;
  const fail = (e: unknown) =>
    reply({ id, ok: false, error: e instanceof Error ? e.message : String(e) });
  if (event.data.type === 'init') {
    const t0 = performance.now();
    runner ??= fetchRoms(event.data.romBase)
      .then((roms) => createMachine(roms))
      .then((m) => new ProgramRunner(m));
    runner.then(() => reply({ id, ok: true, value: { bootMs: performance.now() - t0 } }), fail);
    return;
  }
  if (!runner) return fail(new Error('the check machine was not started (init first)'));
  const request = event.data.request;
  runner
    .then((r) => {
      // the fixture lessons (T-070) are only ever asked for when the page shows them (?fixtures)
      const res = runCheckRequest(r, [...loadCourse(), ...loadFixtures()], request);
      reply({ id, ok: true, value: res }, res.prg ? [res.prg.buffer as ArrayBuffer] : []);
    })
    .catch(fail);
});
