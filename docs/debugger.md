# The debugger

Source-level debugging in the workbench (T-006, ADR-0016): breakpoints in the editor, the line the
CPU is paused on, a note that says what that instruction is about to do, Step, Over, Back, Run to my
code, an execution trace and cycle counts per line.

| Where | File |
|---|---|
| Machine side (moves, step back, trace), in the worker | `src/runtime/debug.ts`, wired into `host.ts` |
| Editor: breakpoint gutter, paused line and note, cycles column | `src/ui/debugger/editorDebug.ts` |
| Which line, which note, which breakpoint addresses | `src/ui/debugger/useDebugger.ts` |
| Pending-instruction predictions and sentences | `src/ui/debugger/explain.ts` |
| Cycle table | `src/ui/debugger/cycles.ts` |
| Disassembler (for notes, trace, ROM) | `src/ui/debugger/disasm.ts` |
| Trace tab | `src/ui/debugger/TraceView.tsx` |

## What the learner sees

- **Breakpoints**: click a line number (or the narrow column left of it), or press F9 in the editor.
  A breakpoint on a line without an instruction (comment, blank, data) is drawn faded and never
  stops. Breakpoints move with the text and are kept in localStorage (`debugger.breakpoints`), per
  lesson exercise ("2.4/make"), since lessons reuse file names.
- **Stop at breakpoints only when** (T-040, ADR-0017): a field under the C64's buttons. With
  `x = $27` in it, breakpoints stop only when X is `$27` (a register A, X or Y; `=`, `<>`, `<`, `>`,
  `<=`, `>=`; a number that fits in a byte), so a loop's last pass is one Assemble & run away.
  It applies to every breakpoint, in free running and in moves; empty means every time. A wrong
  entry is explained under it and not applied. It is emptied on another exercise and not stored.
  The paused note then says "Breakpoint, X = $27."
- **Paused line**: when the C64 is paused and the PC is the address of a line of the program in the
  C64, that line is highlighted and a note under it says what changed in the last move and what the
  instruction will do ("Z = 1 → the branch is not taken: the CPU goes on at $0826."). The editor
  follows the CPU into an included file. Only the learner's files count: a lesson program is
  assembled behind its BASIC stub (`assembleExercise`, file `(basic stub)`), whose addresses are in
  `addressToLine` but are never shown as a line.
- **Assemble & step** (T-041, the `❚▶ Step` button right of Assemble & run): assembles, launches
  and pauses before the program's first instruction, with that line highlighted and the note
  "Your program starts here." The program is the same as Assemble & run's and is checked the same
  way.
- **Not on a line**: in ROM or elsewhere, a bar above the editor says where ("Paused in the KERNAL
  ROM at $E147: php."), names well-known routines ($FFD2 CHROUT, $FF48, $EA31), and offers
  **Run to my code**. Once the program has returned to BASIC (its final `rts` popped SYS's return
  address, docs/runtime.md), the bar says it has finished and offers Assemble & step instead: BASIC
  waits for input, and nothing would reach the program again. Unless an interrupt vector points
  into the program (T-060): then the bar says so ("Your program has returned to BASIC, but the IRQ
  vector ($0314) still points to your code at $0837 (irq), so it runs again at the next
  interrupt.") and offers **Run to my code** as well, which stops in the handler at the next
  interrupt (❚❚ stops it if none comes). See "Interrupt handlers" below.
- **Changed code**: if the editor text differs from what was assembled at the last Assemble & run,
  no line is highlighted and a bar says so: the C64 still runs the old program.
- **Cycles column**: base cycles per instruction from the table, `4+` when crossing a page costs
  one more, `3/2` for a branch (taken / not taken; `4/2` when the target is in another page, which
  is known from the address). These do not include cycles the VIC-II steals.
- **Trace tab**: the last 256 instructions the debugger executed, with the registers after each and
  the cycles it took as measured by the emulator (including stolen cycles). Interrupt entries are
  marked; time that ran untraced (Run, Frame) shows as one "… cycles ran at full speed" row.
- **Copy for AI chat** (Hints tab, T-019): while the program in the C64 is the one in the editor,
  "Include the recent trace" adds the trace's last 16 instructions with their source lines
  (`aiTraceEntries` in `useDebugger.ts`; "gap" rows are left out, interrupt entries say so). The
  machine state in the export is the visible C64's when it is paused inside the learner's program.
- **One machine**: the debugger only ever acts on the visible C64 (`useMachine`). The check machine
  (ADR-0012) runs the same program for the checks in its own worker and is never paused or stepped.
- **The picture while paused** (T-022): the C64 screen shows memory as it is now, so a store the
  learner just stepped over appears at once, although the real C64's beam may not have drawn that
  line yet. The status line says where the beam is (one line, cut short; a click shows all of the
  note, T-095); "Show the beam" shows what the VIC-II
  has really drawn so far, with a marker at the beam (docs/runtime.md, "The paused picture").
- **Status line**: "last step: 2 cycles" (measured), and for Over, Out and Run to my code how many
  instructions and interrupts ran.

## Moves

| Button | Does |
|---|---|
| Step | One instruction of the program. If the CPU takes an interrupt first, the handler runs to its `rti` in one go and then the instruction executes, unless the handler reaches a breakpoint or a line of the program (a learner's own IRQ handler), where it stops. |
| Over | Like Step, but a `jsr` runs until the subroutine returns (PC = the address after the `jsr` and SP back to its value). Breakpoints inside stop it. On any other instruction it is exactly Step: one instruction, even with breakpoints elsewhere (T-061). |
| Out | Finishes the current subroutine: runs until an `rts` (or `rti`) has returned with SP above its value at the start of the move, so it stops on the instruction after the `jsr` that called it (T-109). Breakpoints inside stop it; interrupts on the way run through (their `rti` restores SP, it does not rise above). Pressed in the main program, not in a subroutine, it runs until the program's final `rts` has returned to BASIC. |
| Run to my code | Runs until the PC is the address of an instruction that has a source line. |
| To rts | Runs until the program's final `rts` (the one that returns to BASIC: SP two below SYS's return address) is next, or the program has returned some other way. Only while a launched program has started and not returned. |
| Frame | Step frame: to the start of the next frame (T-005). Undoable. |
| ◀ Back | Undoes the last move exactly (see below). |
| ❚❚ | Stops a move that is still running. |

A move first runs up to 3 frames' worth of cycles at once (`SYNC_BUDGET_CYCLES`, about 20 ms of
work). If it has not reached its goal by then (a subroutine that waits for a key, BASIC waiting for
input), it continues at real-time speed, the status line says what it is waiting for, and the C64
can be used (typed on) meanwhile; Pause stops it.

Moves step one instruction at a time with `Machine.step()` and check the goal after each. That is
about 85% of `runFrames` speed (measured: 1 s of emulated time in 319 ms, against 269 ms).

### Interrupts and VIC-II stalls (measured, see `debug.test.ts`)

- An interrupt is recognised after a `step()` when SP dropped by 3 and the address on the stack is
  the PC before the step (IRQ and NMI push the interrupted address itself; `jsr` and `brk` push
  other values). The entry takes 7 cycles and lands at the vector's address.
- When the VIC-II stalls the CPU during an opcode fetch, `Machine.step()` still executes exactly
  one instruction and a breakpoint fires once per execution (fixed in the core by T-016,
  `stall.test.ts`). The debugger therefore steps with `Machine.step()` itself, and Run from a
  breakpoint needs no special case (`debug.test.ts`: each Run goes once round a loop).

## Interrupt handlers (T-060)

A program can point an interrupt vector at its own code (module 7: a raster interrupt) and return
to BASIC; its handler then runs at every interrupt. The worker reports such a hook in every status
(`program.hook`, docs/runtime.md): the first of the vectors $0314 (IRQ, CINV), $0318 (NMI,
NMINV), $FFFE (IRQ) and $FFFA (NMI), read as the CPU sees them, that points to an instruction of
the program ("Mapping the Commodore 64", S. Leemon, locations 788-793 and 65530-65535; the boot
values $EA31, $FE66, $FE47, $FE43, $FCE2, $FF48 and the KERNAL's IRQ entry at $FF48, which jumps
through $0316 for BRK and through $0314 otherwise, are checked in `irq-hook.test.ts`).

- After the return, with a hook: **Run to my code** is offered and stops at the handler's first
  instruction at the next interrupt. Measured: a raster interrupt set for line $80 is entered (the
  KERNAL's entry code at $FF48 included) while the beam is still on line $80.
- **Breakpoints** in the handler stop Run and every move, before and after the return (nothing new
  was needed: the learner's breakpoints are always on the Machine).
- **Step and Over** in the handler are one instruction each; the `jmp $ea31` (or `$ea81`) at its end
  goes into the KERNAL, and **Run to my code** from there is the next entry into the handler (or,
  in a program that has not returned, the main program where the interrupt left it).
- **To rts** is not offered after the return: the program's final `rts` has run.
- No "run to the end of this interrupt" move: the worker cannot tell, after a free-running stop
  inside a handler, where that interrupt's stack frame is, so the move could not be offered
  reliably; Step through the handler, then Run to my code, covers it.
- The BRK vector ($0316) is not counted: nothing executes a `brk` after the program returned.

## Step back: limits

- Back undoes **Step, Over, Out, Run to my code, To rts, Frame** and the protocol's `step`, up to
  **1000 moves** (`HISTORY_MAX_MOVES`) and 16 MB of history (`HISTORY_MAX_BYTES`; oldest first).
- It cannot go back past anything else that changed the machine: **Run, Assemble & run, Reset,
  typing on the C64, the joystick, writing memory, restoring a snapshot**. Those start a new
  history. The Back button shows how many moves it can undo and is disabled at 0; its tooltip says
  what clears it.
- Keyboard input (`typeText`, `keyDown`, `keyUp`, `releaseKeys`) always ends the history: held keys
  and waiting key events are machine state in the snapshot, so a move made before a key changed
  could not be restored exactly. The screen sends `releaseKeys` on blur only if it sent keys since
  the last one, so clicking Step after the screen had focus does not end the history. (A
  `releaseKeys` with nothing held still rewrites the keyboard state in the snapshot: measured.)
- Memory highlights after Back: restoring clears the write tracking (`Machine.written`), so after
  Back no byte shows as stored to; the bytes Back put back show as changed without a store (dotted
  underline), and changed registers are those Back changed.
- Each move keeps only the bytes of the machine snapshot it changed (a reverse diff: about 30 bytes
  for one instruction, about 1.5 KB for a frame, measured), plus one full snapshot (256 KB) of the
  newest state. Back patches that snapshot and restores it, so the machine is byte-for-byte the
  state before the move (checked in `debug.test.ts` and in the browser smoke test).
- A move costs about 1-2 ms of work in the worker (two snapshots and a diff), so stepping stays
  instant; a 1000-move history of single steps takes well under 1 MB.

## Protocol additions

`setSource { addrs }`, `stepInto`, `stepOver`, `stepOut`, `runToSource`, `runToReturn` (resolve to `MoveInfo`, or `null`
while the move goes on in real time), `stepBack` (boolean), `trace` (the entries). Every status
carries `debug: { next, back, goal, traceVersion, lastMove }`. `setBreakpoints` also sets the
debugger's breakpoints, and its optional `when` (a `BreakCondition`, `src/runtime/condition.ts`) the
condition they stop on. See `src/runtime/protocol.ts`.

New commands added to the host clear the step-back history unless they are added to
`KEEPS_HISTORY` in `host.ts` (only commands that do not change the machine belong there).
