# The runtime: the C64 in a web worker

`src/runtime/` runs programs on a `Machine` (docs/architecture.md). In the browser the machine lives
in one web worker; the UI drives it through `MachineClient`. Checks run on a second machine in a
second worker (ADR-0012, `src/ui/course/checker.ts`) that boots and launches with the same
`bootToReady` and `launch` from `launch.ts`. Every file
except `client.ts`'s `createWorkerClient` and `worker.ts` is plain TypeScript that also runs under
Node, so the whole protocol is tested there with a real machine (`client.test.ts`).

| File | What it does |
|---|---|
| `launch.ts` | `bootToReady`, `launchPlan`, `launch`: how a program is started (below). |
| `host.ts` | `MachineHost`: owns the `Machine`, executes commands, paces it at 50 Hz, emits frames, status and audio. |
| `protocol.ts` | Command and message types. |
| `serve.ts` | Worker side: answers requests arriving on a port with a `MachineHost`. |
| `worker.ts` | The worker entry (fetches the ROMs, calls `serve`). |
| `client.ts` | `MachineClient` (promise per request, listeners for status, frames, audio) and `createWorkerClient()`. |
| `roms.ts` | `fetchRoms(base)`: the ROMs over HTTP. |

## Assemble & run

1. **Boot once.** At `init` the worker cold-starts the C64 and runs it until BASIC has printed
   `READY.` (114 frames, run at full speed: under a second on a 2012 laptop), then saves a
   snapshot of that state: the *boot snapshot*.
2. **Restore** the boot snapshot. Every run starts from the same machine state, so runs are
   repeatable and nothing a previous program did survives.
3. **Load** the PRG with `Machine.loadPrg` (like `LOAD"…",8,1`).
4. **Start** it the way a C64 user would: put `SYS <address>` (or `RUN`) and RETURN into the
   KERNAL keyboard buffer (10 bytes at `$0277`, count in `$C6`; "Mapping the Commodore 64",
   S. Leemon, locations 198 and 631-640). BASIC picks the line up within a frame, echoes it on the
   screen, and executes it. Programs that end with `rts` return to `READY.`, as on a real C64.

In a lesson, "Assemble & run" assembles the learner's file behind its `10 SYS <entry>` BASIC stub
(`assembleExercise`, the same program the checks run), so the command is `RUN`.

Which command (`launchPlan`): a program loaded at `$0801` starts with a BASIC line (for example
from `basicStub`) and is started with `RUN`; any other program with `SYS` to its `start` label if it
has one, otherwise to its load address. Commands are at most 10 characters including RETURN, which
`SYS 65535` fits.

This path is verified in `launch.test.ts` (lesson 2.3 fills the top row, `SYS 2064` and two
`READY.` appear, two runs give identical CPU states) and in the browser smoke test.

### Following the program, and Assemble & step (T-041)

`launch` takes an optional `start: { entry, pause }`: the address of the program's first
instruction (the SYS address: `$0810` for a lesson, not the `$0801` that `RUN` starts at) and
whether to pause there. The Workbench always passes it. The host then follows the program, the way
the check machine does (`checks/runner.ts`):

- Until the CPU reaches `entry`, the Machine has a breakpoint there besides the learner's. When it
  gets there the host reads the return address SYS pushed (`$E146`: SYS's code is in the KERNAL ROM
  chip, so the final `rts` goes on at `$E147`, measured in `launch-step.test.ts`) and the stack
  pointer, and swaps that breakpoint for one at the return address, until the CPU is there with the
  stack pointer back above SYS's two bytes: the program has returned.
- These breakpoints only follow the program: free running (`run`, `runFrames`, `stepFrame`) goes on
  through them, unless the learner has a breakpoint at the same address. Debugger moves see every
  instruction anyway (`Debugger.onStep`). `boot`, `reset`, `restore` and another `launch` forget
  the program; Back to before the return makes it unfinished again.
- With `pause`, `launch` runs up to 10 frames at once and stops at `entry` with the stop reason
  `entry` (measured: 2 frames, for `RUN` and the stub's `SYS`), so the status never says running;
  it resolves to `paused: true`. If BASIC took longer, the machine runs on and stops there in
  real time.

Every status carries `program: { entry, sp, returned, hook } | null` (`sp` is null until the CPU
got to `entry`). The editor uses `returned` to say the program has finished instead of offering
"Run to my code", and the "To rts" move (`runToReturn`, docs/debugger.md) runs to the final `rts`.
`hook` (T-060) is `{ vector, address }` when one of the interrupt vectors $0314, $0318, $FFFE,
$FFFA (`HOOK_VECTORS` in `host.ts`, read as the CPU sees them) points to an instruction of the
program (the `setSource` addresses), else null: then the program's code runs again at the next
interrupt even after it returned, and the editor offers "Run to my code" after the return.

## The protocol

`client.call({ op, ...args })` returns a promise for the result. Commands (`protocol.ts` has the
types):

| Command | Does |
|---|---|
| `init { romBase, sampleRate }` | Create the machine, boot it, keep the boot snapshot, start running. |
| `boot` / `reset` | Restore the boot snapshot (paused) / power-cycle (running). |
| `launch { prg, plan, start? }` | Assemble & run, as above; `start` follows the program and can pause at its first instruction (Assemble & step). |
| `run`, `pause` | Real-time running at the current speed; pause stops at an instruction boundary. |
| `step`, `stepFrame` | One instruction / to the start of the next frame. Pause first. Both can be undone with `stepBack`. |
| `runFrames { n }` | n frames as fast as possible (for checks and measurements); returns the stop reason and the time it took. |
| `setSpeed { speed }` | 1 = PAL speed (50.12 frames/s). Sound only plays at 1. |
| `cpu`, `read`, `readRam`, `readColorRam`, `write` | As on `Machine`. |
| `snapshot`, `restore` | As on `Machine` (about 256 KB each; transferred, not copied). |
| `setBreakpoints`, `typeText`, `setJoystick` | As on `Machine`. `setBreakpoints` takes an optional `when` condition (T-040): a learner's breakpoint whose condition does not hold does not stop free running or a debugger move. |
| `keyDown { key }`, `keyUp { key }`, `releaseKeys` | Hold and release physical C64 keys (`Machine.keyDown` etc.). |
| `watch { ranges }` | Memory ranges included in every status. |
| `setAudio { enabled }`, `refresh` | Audio messages on/off; emit a status and frame now. |
| `setSource { addrs }` | Debugger: addresses of the program's instructions that have a source line. |
| `stepInto`, `stepOver`, `stepOut`, `runToSource`, `runToReturn` | Debugger moves (docs/debugger.md). Resolve to what the move did, or `null` if it goes on in real time until its goal. |
| `stepBack`, `trace` | Undo the newest move exactly / the last 256 traced instructions. |
| `recordFrames { map }`, `lastFrame`, `currentFrame` | Frame recording for the Raster tab (T-076, docs/raster.md): on with a 64 KB map of the program, off with null; the last whole frame recorded; the frame being recorded up to the beam, over the one before (T-124, for a paused machine). |
| `recordSid { on }`, `sid { last? }` | The SID write log for the SID tab (T-077): on, every CPU store to the SID is logged (frame, beam position, instruction); `sid` returns the SID's registers as the chip holds them (always), the newest `last` logged stores (default 64) and the cycle count now. |

Messages from the worker besides results:

- `status`: `running`, `stop` (why it is paused), `cpu`, `baseCpu`, `frames`, `speed`, `fps`, and
  the watched `memory` ranges with a `changed` mask. **`cpu` and `memory` are read in the same
  instant**, so the views can never show registers from one moment and memory from another.
  `baseCpu` and `changed` compare with the moment the last run or step began; the UI highlights
  those differences. Per byte, `changed` is `MEM_WRITTEN` (1) if the CPU stored to it since then,
  even the value it already held (`Machine.written`, cleared at every run, step, launch, boot and
  restore), else `MEM_CHANGED` (2) if its value differs without a store (I/O registers such as
  `$D012` or the CIA timers, or a `write` command), else 0. The memory view shows stored-to bytes
  highlighted and changed-without-a-store bytes in the same colour with a dotted underline; the
  tooltip says which.
  `debug` is the debugger's state (docs/debugger.md), `program` the followed program (above). `raster` is the VIC-II's beam position
  (line 0-311, cycle 0-62), read in the same instant as `cpu`. `frameSerial` is the serial of the
  last frame recorded while frame recording is on (docs/raster.md), null while it is off.
  `sidSerial` is how many SID stores the write log holds while it is on (T-077), null while off.
- `frame`: the 392 x 272 RGBA picture (transferred). Sent with every status. While paused it
  carries two pictures (T-022): `rgba`, drawn from memory and chip registers as they are now, and
  `beam`, what the VIC-II has really drawn so far (see "The paused picture" below).
- `audio`: mono float samples, only while `setAudio` is on, at speed 1 and running. Their rate
  is `coreSampleRate(sampleRate)` per emulated second, not exactly the init rate: chips counts the
  sample period in whole 1/16 cycles, so 44100 asked gives 44156.6 (`machine.ts`, measured in
  `sid.test.ts`). The stream is exactly the core's, without gaps or repeats (`host-audio.test.ts`
  compares it sample for sample with a second machine).

While running, the host runs the frames that are due every 4 ms (at most 8 per tick, so a slow
device drops time rather than spiralling) and sends one frame and one status per tick that ran
frames, about 50 per second.

## The paused picture (T-022)

The VIC-II draws the picture line by line as its beam moves down the screen (C. Bauer, "The MOS
6567/6569 video controller (VIC-II) and its application in the Commodore 64" (1996); in the
emulator: `picture.test.ts`). Paused mid-frame, the emulator's picture holds this frame's lines above the beam and the previous
frame's below it, so a store into screen memory that the beam has not reached yet does not show
(measured in lesson 2.4: paused at the first stop on `bne colour`, beam at line 248, the 40 balls
are in `$0400-$0427` but not in the picture, because the loop stored them after the beam had drawn
row 0).

So while paused the host sends, as `rgba`, the picture the VIC-II would draw from the machine's
state now: `Machine.framebufferNow()` runs the whole machine for one frame (19656 cycles) with
the CPU held off the bus (RDY low: the 6510 stops at its next read cycle, at an instruction
boundary the opcode fetch, so it executes nothing) and then puts every byte back
(`c64w_held_framebuffer` in `tools/emulator/c64wasm.c`). Registers, memory, cycle and frame
counts, write tracking, audio and the step-back history are untouched (`picture.test.ts`,
`host.test.ts`). It costs about 4.3 ms per paused status on the development machine (Node; a
plain `framebuffer()` is 0.3 ms), so stepping stays instant; nothing changes while running.

The picture differs from what a real C64 shows at that moment in two ways, both said in the UI:
lines the beam has not reached yet already show new values, and a program that changes VIC-II
registers mid-frame (a raster split) shows the current values on the whole screen. The C64 pane
says where the beam is, and "Show the beam" switches to `beam`, the picture as really drawn so
far, with a marker at the beam's line.

## ROMs in the browser (ADR-0007)

`vite-plugin-roms.ts` serves `roms/<file>` from disk under `<base>roms/` in `vite` (dev) and
`vite preview`, and copies the files present in `roms/` into `dist/roms/` at build time. The repo
never contains them; `dist/` is gitignored. **A build made on a machine with ROMs contains them:
it is for the owner's own use and must not be published** (ADR-0007). Without the files the build
warns and the app shows how to fetch them.

## In the UI

- `src/ui/machine/useMachine.ts` starts one worker for the app and exposes its state. It also sets
  `globalThis.__c64` to the client (a debugging and test hook).
  While the C64 runs, the views get at most 10 statuses a second (`statusThrottle.ts`, T-023);
  statuses of a paused machine go through at once. The screen still gets every frame.
- Sound (T-077, `src/ui/machine/audio.ts`): off until the learner switches it on with the Sound
  control in the C64 pane's header (`SoundControl.tsx`: on/off and volume, remembered in
  localStorage `workbench.sound`). Browsers start audio only after a user gesture: switching it on
  is one; with sound remembered as on, the first click or key press starts it. The worker sends
  audio messages only while sound is on and the `AudioContext` runs (`setAudio`). The samples go to
  an AudioWorklet (`sidWorklet.ts`) whose buffer (`audioRing.ts`, tested with a simulated clock)
  waits for 60 ms of samples before it plays, resamples from the core's rate to the context's,
  follows the drift between the worker's clock and the audio clock (at most ±0.5%), fades in, and
  fades to exact silence within about 10 ms when no samples come: paused, stepping, or at a speed
  other than 100% there is no sound, never a stuck tone. A first-order high-pass at about 10 Hz
  removes the constant offset of the emulated SID's output. Where `AudioWorklet` is missing (a
  page served over plain http from another host) the old path schedules buffer sources.
  `globalThis.__c64audio` is the player (`debug()` gives the context state and the worklet's
  counts; the browser smoke uses it).
- Keyboard: when the C64 screen has focus, keys are held on the C64 while they are held in the
  browser (`keyDown`/`keyUp`; `src/ui/machine/keymap.ts`), so programs that scan the matrix see
  held keys and the KERNAL's own key repeat works. Browser auto-repeat is ignored. Keys are tracked
  by `KeyboardEvent.code`, so releasing Shift before a key still releases the right C64 key, and all
  keys are released when the screen loses focus.

  | Browser key | C64 key |
  |---|---|
  | a character | the C64 key that types it, with SHIFT as that character needs (`charToChord`): `a` is A, `A` is SHIFT+A (as on the C64, where unshifted letters show upper case), `"` is SHIFT+2, `:` is unshifted. `£` or `\` is £, `^` is ↑, `_` is ←. |
  | Shift | SHIFT (left), unless the last key pressed needs SHIFT up or down |
  | Enter / Backspace / Insert | RETURN / DEL / INST (SHIFT+DEL) |
  | Arrow keys | CRSR DOWN, CRSR RIGHT; Up and Left add SHIFT |
  | Home / Shift+Home | HOME / CLR |
  | Escape / Shift+Escape | RUN/STOP / RUN |
  | Page Up | RESTORE (RUN/STOP+RESTORE: Escape held, then Page Up) |
  | F1–F8 | F1, F3, F5, F7; the even ones add SHIFT |
  | Control / Alt | CTRL / C= (Alt+character holds C= with it) |

  Ctrl+character and Meta (Cmd) combinations go to the browser, and some browser shortcuts cannot
  be taken over by a page at all. AltGr characters (e.g. `@` on a German layout) are typed as
  characters.
- Joystick: with "Keys: Joystick 2" selected, the arrow keys and Space (or Ctrl) drive port 2.

## Speed

Measured on the development machine (Intel i5-3210M, 2012): 500 frames run flat out take about
2.7-3.6 s, both under Node and in headless Chromium's worker, so the core runs about 3-3.7x real
time. At 100% the worker uses roughly a third of one core. The 400% setting cannot be reached on
that machine; the status line shows the real frame rate.

## Browser smoke test

`npm run test:browser` builds the app, serves `dist/` with `vite preview` and drives it with
Playwright's headless Chromium (`scripts/smoke-browser.mjs`; `--dev` uses the dev server,
`--screenshot <png>` saves a screenshot after the first pause). It checks: boot in the worker,
Assemble & run of the lesson 2.3 program, the gutter, the filled top row, that the registers and
the memory view after Pause equal what the machine reports, Step, canvas pixels, audio sample
rate, 50 Hz pacing, typing on the C64 keyboard, DEL, the cursor keys and HOME, joystick port 2, the highlight of a store that did not change the value,
and no page errors. Then the course pane and map (T-007, T-009) and the debugger on lesson 2.4
(`scripts/smoke-debugger.mjs`, T-006; docs/debugger.md), and a raster interrupt that returns to BASIC and a frame loop that never returns in the debugger (`scripts/smoke-interrupts.mjs`, T-060). `--map-only` and `--debugger-only` run
only those parts; `--debug-screenshot <png>` saves lesson 2.4 paused in the debugger.

The browser is installed project-locally, once: `npm run browser:install` (into
`.toolchain/ms-playwright`, gitignored). It is not part of `npm test`.
