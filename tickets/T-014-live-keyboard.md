---
id: T-014
title: Live C64 keyboard: key down/up and the special keys
status: todo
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
