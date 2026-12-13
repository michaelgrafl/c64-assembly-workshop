---
id: T-077
title: Sound on, and a SID view
status: done
depends: [T-079]
decisions: []
---

## Goal

The learner hears the SID and sees what their program wrote to it.

## Scope

- Audio output in the browser (after a user gesture), a mute button and volume, off by default
  until switched on. The handoff says samples arrive at the right rate but nobody listened:
  check the audio path with a test tone of known frequency (analyse the samples: pitch within
  1 %), and for crackle from buffer underruns while running at 100 % speed.
- SID view: per voice the frequency (as Hz and nearest note), waveform, pulse width, gate, ADSR
  values with the envelope drawn, plus filter and volume. SID registers are write-only: track
  the writes.

## Acceptance

- Tests: frequency register to Hz for PAL against a cited formula; the sample analysis above.
- Browser test: the view shows a voice's settings after a program plays a note.

## Log

- 2026-12-13: Implemented. Sound with an on/off switch and a volume control, plus the **SID** tab in the C64 pane.
  - **What existed:** the core already made samples (chips' m6581 into a 16 K ring, `audio()`); the
    worker sent `audio` messages at 100% speed while running, always on; the UI scheduled each block as an
    `AudioBufferSourceNode` and created the context on the first click. Nobody had checked the rate:
    chips counts the sample period in whole 1/16 cycles, so 44100 asked gives **44 156.6 samples
    per emulated second** (`coreSampleRate`, measured), 0.13% more than the context played.
  - **The core changed** (`tools/emulator/c64wasm.c`; **rebuilt `src/emulator/c64.wasm`** with
    `sh tools/emulator/build.sh`, after checking that an unchanged rebuild is byte-identical):
    `c64w_sid_state` rebuilds the 25 registers from chips' chip state, plus each voice's envelope
    level and phase. The registers are write-only for the CPU. chips keeps every written value
    except bits 4-7 of the pulse-width high bytes and bit 3 of `$D417`, which read back as 0. That
    costs nothing and is always available, including on the check machine. The opt-in **SID write
    log** (`c64w_sid_log_*`, ring of 2048, all that fits the fixed 4 MB of wasm memory) logs every
    CPU store to `$D400-$D7FF` with cycles, frame, beam line/cycle and the instruction. It is not in
    snapshots: restore drops later stores (or empties the log if the ring overwrote earlier ones),
    and cold start clears it. Machine: `sid()`, `recordSid(on)`, `sidWriteCount()`,
    `sidWrites(since)`, `coreSampleRate()`. Protocol: `recordSid { on }`, `sid { last? }`, status
    `sidSerial` (null while off), both in `KEEPS_HISTORY`.
  - **Sound** (`src/ui/machine/audio.ts`, `sidWorklet.ts`, `audioRing.ts`, `SoundControl.tsx`): off
    until switched on in the Sound panel of the C64 header (on/off checkbox, volume slider). Both
    are remembered in `workbench.sound`. With sound remembered as on, the first click or key press
    starts it. The worker sends audio only while sound is on and the context runs. The AudioWorklet
    buffers 60 ms before it plays and resamples 44 156.6 → context rate. It follows clock drift
    (at most ±0.5%), drops beyond 250 ms (background tab), fades in over 5 ms, and fades to exact
    0 within about 10 ms when samples stop. A 10 Hz high-pass removes chips' DC offset. If there is
    no AudioWorklet (plain http from another host) it falls back to the old buffer scheduling.
  - Decided: the Sound control **took the place of the "PAL · 50 Hz" pill** (the Speed button's
    title now says it). With both, the header wrapped to two rows and Memory dropped to 265 px
    (smoke-tools failed). Without the pill every tool keeps ≥ 280 px (Memory 291 paused) at 1440
    and 1280 px. Revert if the pill matters more.
  - **SID view** (`src/ui/tools/sid/SidTool.tsx` + `SidTool.css`; meanings in `src/emulator/sid.ts`,
    placed in the core so checks can use it):
    - Per voice: the frequency as `$hex`, Hz and the nearest note with cents; waveform chips;
      sync/ring/test with the partner voice; pulse width and duty.
    - Per voice, the envelope: gate, phase (attack/decay/sustain/release/silent), A/D/S/R with
      times, and the envelope drawn with the live level.
    - Per voice, the last control write ("gate on 135 frames ago, $082B"), for "why is my sound
      still on".
    - Then filter, resonance, routing, mode, voice 3 off and volume, and the newest 64 writes
      (age, raster line, PC, address, register, value, meaning). The log is on only while the tab
      is open.
  - References, cited in `sid.ts`: the 6581 data sheet (Programmer's Reference Guide, App. O).
    - `Fout = Fn × Fclk / 16777216` with Fclk = 985 248 Hz: $1D45 = 440.03 Hz.
    - `PWout = PWn/40.95 %`.
    - Table 2 envelope rates, × 1 MHz/Ø2 for PAL.
    - "Mapping the Commodore 64" 54272-54296 for the bits. The nearest note uses A4 = 440 Hz.
  - **Verified (tests):**
    - `sid-model.test.ts`: formula, inverse, note names, table, decoding.
    - `sid.test.ts` on the emulator, registers: all 25 read back as written; the CPU reads 0.
    - `sid.test.ts`, write log: register, value, PC and line exact (a store after waiting for line
      100 is logged on line 100); `$D7F8` mirrors `$D418`; restore truncates.
    - `sid.test.ts`, envelope: attack 0/2/5/8/10 reach full level within 5% of the data sheet time
      (attack 0: 2.34 ms against a listed 2 ms, tolerance 0.35 ms); release 4 is within 20%.
    - `sid.test.ts`, samples: the core's rate is measured; **the pitch of the samples is within 1%**
      for A4 triangle, C3 triangle and E6 sawtooth; the output is silent after the gate is
      released and the release time has passed.
    - `host-audio.test.ts` (fake clock, ticks 2-9 ms apart): 3 s at 100% equals a second machine's
      stream **sample for sample** (no gap, no repeated block) at the core's rate. Nothing is sent
      paused, stepping, frame by frame, at 50/200/400%, or with audio off. Back at 100% only fresh
      samples come.
    - `audioRing.test.ts` (simulated clocks): 5 s steady and 30 s at ±0.3% drift give 0 underruns,
      0 drops, every period within 0.5 samples, and pitch within 0.1%. A pause is exact 0 within
      300 ms, with no sample-to-sample jump above 0.01 at start or stop.
    - `SidTool.test.tsx` and `SoundControl.test.tsx` in jsdom.
  - **Browser** (`scripts/smoke-sid.mjs`, one call in `smoke-browser.mjs`):
    - Sound is off by default; no AudioContext before it is switched on.
    - After switching on, the context is `running` and the worklet loaded.
    - While A4 plays, the worklet receives samples and its output peaks at 0.216, with 0 underruns.
    - After gate off plus the release, the peak is about 2e-12.
    - The view shows `$1D45 440.0 Hz A4`, triangle, sustain, A0 D0 S15 R2, and the writes. It fits
      without scrolling (496 x 341).
    - Closing the tab gives `sidSerial` null. The choice survives a reload.
    - The old workbench audio check now turns `setAudio` on itself (sound is off by default); it
      gets 44 160 samples in 1 s.
    - `smoke-tools.mjs` and `ToolTabs.test.tsx` expect the SID tab.
    - Screenshot: `docs/progress/T-077-sid-view.png`.
  - Cost with the log off: one test per cycle in the core. 100 frames in Node, log off/on (min of
    15): READY idle 2070/1636 ms, `inc $d400` loop 914/1010 ms. The load average was about 7, so
    these are noise; no difference is measurable.
  - **Cannot be verified without listening** (new ticket T-138): whether it sounds right
    (crackle, clicks at start, stop or pause, the 5 ms fade); whether the volume is sensible
    (`MAX_GAIN`); real output-device latency; Firefox/Safari; headless Chromium's audio sink is a
    null device. The tests prove the samples, timing and silence, not the sound.
  - **For T-087 (SID checks):** use `Machine.sid()` for the registers at the end of a check run and
    `Machine.recordSid(true)` before the launch for the writes. Add a hook in
    `src/checks/runner.ts` (e.g. `RunHooks.sid`) that switches the log on and drains
    `sidWrites(since)` in `sample` every frame (2048 per frame is plenty). Then add the check kind in
    `src/checks/spec.ts`/`evaluate.ts` and document it in `docs/lesson-format.md`. Register meanings
    and `freqValue`/`freqHz` for a PAL note table are in `src/emulator/sid.ts`.
  - Open: the filter cutoff is shown as the register value only (6581 curves vary); EXT IN
    (`$D417` bit 3) is not kept by chips; at speeds other than 100% there is no sound (by design).
  - Final run on this branch (one complete run, then `npm run test:browser` again after fixing the
    old workbench audio check):
    - `npm test`: **1476 passed** in 73 files, none skipped.
    - `npm run build`, `lint`, `typecheck`, `format:check`: pass.
    - `npm run test:browser`: passed, 441 checks ok.
    - `node scripts/walk-lessons.mjs`: 24 lessons, 0 notes.
- 2026-12-13 (orchestrator): merged into `main`. Rebuilt `c64.wasm` with `tools/emulator/build.sh`:
  byte-identical. Full check run on `main`: `npm test` 1589 passed in 77 files, none skipped;
  lint, typecheck, format:check, build pass; browser smoke passed; 28 lessons walked, 0 notes.
  (One run under load had a single timeout in `facts-module-5.test.ts`; it passes alone and in a
  full rerun on a quiet machine.) The sound itself has not been listened to (T-138). Done.
