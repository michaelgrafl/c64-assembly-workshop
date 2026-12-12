---
id: T-005
title: Build the workbench: editor, assemble and run, live machine view
status: done
depends: [T-001, T-002, T-003]
decisions: [ADR-0005]
---
## Goal
The editor and C64 panes work: type assembly, press Assemble & run, see it on the emulator.

## Scope
- CodeMirror 6 editor with 6502 syntax highlighting, inline diagnostics, and a gutter showing
  address and bytes from the listing. Multiple files as tabs.
- The emulator in a web worker, drawn to a canvas at 50 Hz with sound; keyboard and joystick input.
- Transport: run, pause, reset, step, step frame, speed.
- Registers and flags (changed values highlighted), memory view with highlighted writes, watch list,
  stack view.

## Acceptance
- The lesson 2.3 program from `design/mockups/1-lesson.html` assembles, runs and fills the top row.
- Pausing shows registers and memory consistent with the machine.
- Component tests for the editor gutter and the memory view; a browser smoke test of assemble-and-run.

## Log

### 2026-12-12 (T-005 agent)
Did:
- `src/runtime/` (new module, `docs/runtime.md`, ADR-0009 proposed): the C64 runs in one web worker
  behind a general request/response protocol (init, boot, reset, launch, loadPrg, run, pause, step,
  stepFrame, runFrames, setSpeed, cpu, read/readRam/readColorRam/write, snapshot/restore,
  setBreakpoints, typeText, setJoystick, watch, setAudio, refresh). `MachineHost` paces it at
  50.12 frames/s with a speed setting and sends frame + status (+ audio) per tick; every status
  holds the CPU state and the watched memory read in the same instant, with "changed since the
  last run/step began" for highlighting.
- Assemble & run: boot to READY. once and keep a snapshot; restore it, `loadPrg`, put `SYS <start>`
  (or `RUN` for a program at $0801) into the KERNAL keyboard buffer ($0277/$C6, cited).
- ROMs in the browser: `vite-plugin-roms.ts` serves `roms/` in dev and preview and copies it into
  `dist/roms/` at build (never committed; a build with ROMs is for own use only).
- Editor: CodeMirror 6 with a 6502 stream language, a listing gutter (address + bytes, hidden on
  error lines), lint squiggles plus the first diagnostics under the editor, live assembly 250 ms
  after typing, Ctrl+Enter, files as tabs (+ to add, × to remove; first file is the entry),
  persisted in localStorage, "Reset to starter" (asks first). Starter = lesson 2.3 program.
- C64 pane: canvas screen at 50 Hz, sound (AudioContext created on the first gesture, only at
  100%), keyboard typing via `typeText` and joystick 2 (arrows + Space/Ctrl), Run / Pause / Step /
  Step frame / Reset / Speed (25-400%), status line with fps, registers and flags with changed
  values highlighted (when paused), memory view (address or label, presets, changed bytes
  highlighted), watch list (persisted), stack view.
- Tests: `src/runtime/launch.test.ts`, `host.test.ts`, `client.test.ts` (whole protocol over a
  MessageChannel with the real machine), component tests `src/ui/editor/listingGutter.test.tsx`
  and `src/ui/machine/MemoryView.test.tsx` (memory view, registers, stack, helpers).
  Browser smoke test `scripts/smoke-browser.mjs` (`npm run test:browser`, Playwright + project-local
  headless Chromium, ADR-0010 proposed).

Verified:
- `npm test` (356 passed, 1 skipped = the 64tass cross-check), `npm run lint`, `typecheck`,
  `format:check`, `build` all pass. One full run failed on the existing emulator test "restore()
  then running the same cycles…" by timeout (7.2 s against Vitest's 5 s default) under the extra
  parallel load; I set `testTimeout: 20000` in `vite.config.ts` and shortened my host tests. It
  took 4.7-7.0 s in the next runs, all passing.
- In headless Chromium against `vite preview` and against `vite` dev (StrictMode): the C64 boots in
  the worker; Assemble & run of lesson 2.3 prints `SYS 2064`, fills $0400-$0427 with $51 and
  returns to READY.; after Pause the registers and the 256 bytes of the memory view equal what the
  worker's machine reports; Step moves the PC; audio arrives at ~44.1 kHz; pacing measured at
  50.0-50.2 fps; typing PRINT 6*7 prints 42; joystick up clears $DC00 bit 0; no page errors.
  Screenshot: `docs/progress/T-005-workbench.png`.
- Emulator speed: 500 frames in 2.7-3.6 s in the browser worker, the same as under Node
  (~3-3.7x real time on the i5-3210M dev machine).

Open:
- Live keyboard has no key down/up, so DEL, cursor keys, F-keys, RUN/STOP don't work and a held key
  is not held: T-014 (needs a core change).
- The memory view highlights changed values, not stores of an equal value: T-015.
- No "I/O map", Raster, Sprites, SID tabs (later tickets); breakpoints from the gutter are T-006.
- 400% speed is above what the dev machine reaches; the status line shows the real fps.
- Sound was verified as samples reaching the page; I could not listen to it.
- The main JS chunk is 609 kB (CodeMirror + React); Vite warns, the build passes.

### 2026-12-12 orchestrator
Merged to main after T-013. On main: `npm test` 609 passed, none skipped; lint, typecheck, format check pass. Looked at `docs/progress/T-005-workbench.png`: program assembled, top row filled, registers and memory shown. I did not re-run the Playwright smoke test on main (needs `npm run browser:install`, about 300 MB). ADR-0009 and ADR-0010 accepted. Done.
