---
id: T-022
title: Make clear that the paused C64 picture is mid-frame
status: done
depends: [T-006]
decisions: []
---
## Goal
A learner who pauses or steps understands why the screen does not yet show what their program
wrote.

## Scope
- Seen in T-006 (`docs/progress/T-006-debugger.png`): paused in lesson 2.4 after the first loop,
  `$0400-$0427` holds the balls but the canvas does not show them. The picture is the framebuffer as
  the VIC-II has drawn it so far: lines above the current raster line are from this frame, the rest
  from the previous one (to be verified in the emulator before writing it in the UI).
- Options: mark the current raster line on the canvas while paused (needs `raster()` in the status),
  and/or a one-line caption under the screen with "Frame finishes the picture".

## Acceptance
- Paused mid-frame, the C64 pane shows where the VIC-II is and says what that means; checked in the
  browser smoke test.

## Log

### 2026-12-12 (small-fixes agent)

**Verified first:** paused at the first stop on `bne colour` in lesson 2.4 the beam is at raster
line 248, `$0400-$0427` holds the 40 balls, and the VIC-II's picture does not show them: the loop
stored them after the beam had drawn row 0 in this frame (checked in the browser smoke test).

**Decision:** while paused, the screen shows the picture drawn from the machine's state *now*,
and says where the beam is; a toggle shows the beam's real progress.
- `Machine.framebufferNow()` (new export `c64w_held_framebuffer` in `tools/emulator/c64wasm.c`,
  wasm rebuilt): runs the whole machine for one frame with the CPU held off the bus (RDY low, so
  the 6510 stops at its opcode fetch and executes nothing), copies the picture, then copies every
  byte of the machine back (backup in the existing `snap` scratch; the SID's audio callback is off
  meanwhile). It never touches the wrapper state, write tracking or the audio ring, so the paused
  machine, its cycle count and the step-back history are exactly as before. Rejected: running a
  throwaway snapshot to the end of the frame with the CPU running (shows stores the program has
  not made yet, so the picture would disagree with the memory view), and only marking the beam
  (honest, but the beginner still sees nothing appear).
- Host: paused, the `frame` message carries `rgba` = framebufferNow and `beam` = the real
  framebuffer; every status has `raster`. Running is unchanged.
- C64 pane: a line under the screen, e.g. "Paused with the beam at line 248 of 312. The picture
  shows memory as it is now; the C64 draws what changed when its beam gets there.", and a
  "Show the beam" button: the real picture with a marker at the beam's line and "What the C64 has
  drawn so far: above the line this frame, below it still the last one."
- Registers and memory views are unchanged: they still show exactly the machine's state.
- Cost: about 4.3 ms per paused status (one frame of emulation) against 0.3 ms for the plain
  picture, measured under Node on the i5-3210M; paid once per step or pause, not while running.

**Tests:** `src/emulator/picture.test.ts` (a store the beam has not reached shows only in
framebufferNow; with `INC $D020` in a loop the held picture has one border colour while the running
one is striped, i.e. no instruction ran; snapshot, CPU, raster, write tracking and audio are
unchanged and running on gives the same states), `host.test.ts` (paused frame has `beam`, status
has `raster`, machine unchanged), `pausedPictureText` in `MemoryView.test.tsx`, and the browser
smoke test (caption, the 40 balls on the canvas, not yet in the beam picture, the marker at the
beam's line). Screenshot: `docs/progress/T-022-paused-picture.png`. Docs: runtime.md ("The paused
picture"), debugger.md, architecture.md.

**Open:** a learner's raster split (later modules) shows with the current register values on
the whole screen in the default view; the beam view shows the real thing. Lesson text could
mention the toggle when raster effects are taught.


### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 994 tests pass with none skipped, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
