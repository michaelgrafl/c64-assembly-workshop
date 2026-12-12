---
id: T-014
title: Live C64 keyboard: key down/up and the special keys
status: done
depends: [T-005]
decisions: [ADR-0008]
---
## Goal
Typing on the focused C64 screen behaves like a real keyboard: keys stay down while held, and DEL,
the cursor keys, HOME/CLR, RUN/STOP, RESTORE and F1-F8 work.

## Scope
- The `Machine` only has `typeText` (a queue: each key held 2 frames, released 2). T-005 sends
  printable characters through it. Add key-down / key-up to the core (`tools/emulator/c64wasm.c`,
  chips `kbd_key_down`/`kbd_key_up`) and to `Machine`, plus the protocol commands.
- Map browser keys to the C64 matrix (including SHIFT/C= combinations), in `src/ui/machine/Screen.tsx`.
- Programs that scan the matrix ($DC00/$DC01) for held keys (module 5) must see a key as held.

## Acceptance
- A test holds a key for 10 frames and reads it from the matrix every frame.
- In the browser smoke test, DEL deletes a typed character and cursor keys move the cursor.

## Log

### 2026-12-12 (implementation agent)

Done:
- Core (`tools/emulator/c64wasm.c`, no vendored change): a held-key matrix (64 positions + RESTORE)
  next to chips' `kbd_t`, OR-ed into chips' scanout masks after every chips keyboard update, so
  CIA 1 and the RESTORE→NMI line see it. Not chips' `kbd_key_down`, as the ticket suggested: that
  has 4 key slots and models keys as characters with a SHIFT flag, which cannot express a physical
  SHIFT, C= or several held keys. A small ordered event queue keeps every key down at least 2
  frames and up at least 2 frames, so a tap shorter than one KERNAL scan (Playwright, fast typists,
  double letters) still registers. Held keys, waiting events and their timing are in the snapshot
  (`SNAPSHOT_VERSION` 2). Exports `c64w_key_event`, `c64w_release_keys`, `c64w_key_held`.
- `Machine.keyDown/keyUp/releaseKeys/heldKeys`, type `C64Key`, `KEY_MATRIX`, `C64_KEYS`,
  `charToChord` (`src/emulator/keyboard.ts`); protocol commands `keyDown`, `keyUp`, `releaseKeys`.
- Browser mapping in `src/ui/machine/keymap.ts` (pure, tested) used by `Screen.tsx`; replaces the
  `typeText` path for the live keyboard. Key table in `docs/runtime.md`.

Verified:
- `src/emulator/keyboard.test.ts` (real core, Node): `KEY_MATRIX` equals the KERNAL decode table
  at $EB81 read from the ROM; a key held 10 frames reads as down in $DC01 on every frame and up
  after release; every key, held alone, gives its matrix code in $CB and its character in the
  KERNAL buffer; SHIFT/C=/CTRL set $028D to 1/2/4; every character `charToChord` maps types that
  character (incl. shifted ones); fast taps type `PRINT 6*7+1100` → 1142; DEL; cursor keys,
  SHIFT+cursor, HOME, SHIFT+HOME (clear); KERNAL repeat on a held CRSR RIGHT; RESTORE alone does
  not stop a program, RUN/STOP+RESTORE returns to READY.; RUN/STOP breaks a BASIC program;
  snapshots carry held keys and waiting events deterministically.
- `npm run test:browser`: Backspace deletes a typed character, arrow keys move the cursor, Home
  homes it (plus the existing `PRINT 6*7` typing check, now through held keys).
- `npm test`, `npm run build`, `lint`, `typecheck`, `format:check` pass.

Open:
- RESTORE holds NMI while held (chips' wiring); the real C64 reportedly sends a short pulse. Not
  verified against hardware; documented in `docs/architecture.md`.
- No matrix ghosting with 3+ keys (as in chips).
- Browser shortcuts a page cannot take (Ctrl+W/T/N and similar) stay with the browser; Ctrl+char
  is not sent to the C64, so CTRL+1..8 colour codes need the Control key mapping extended later.

### 2026-12-12 orchestrator
Merged to main without conflicts. Core tests, lint, typecheck, format check and build pass (the only failures are the two known `App.test.tsx` ones waiting for T-021). Own key matrix in the wrapper instead of chips `kbd_key_down`: accepted. Speed not re-measured on an idle machine. Done.
