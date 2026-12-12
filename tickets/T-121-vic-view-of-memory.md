---
id: T-121
title: Read memory as the VIC-II sees it, for the tools
status: todo
depends: [T-074]
decisions: []
---

## Goal

The sprite editor's live view (and the character-set editor, T-075) show the bytes the VIC-II
actually reads, not the CPU's view of the same addresses.

## Scope

The worker's watched memory is the CPU's view (`Machine.read`, `c64w_peek_range`). The VIC-II
sees something else in two places: the character ROM at $1000-$1FFF and $9000-$9FFF (banks 0 and
2), and RAM where the CPU sees I/O or the KERNAL/BASIC ROMs (bank 3: $D000-$FFFF; bank 2:
$A000-$BFFF). T-074 marks a sprite whose data lies in the character ROM area ("ROM" and a note in
the picture's title) and shows the CPU's view. Options: a `vic: true` flag on `MemoryRange` that
the host reads through the VIC-II's memory map (chips has one: `sys.mem_vic`), or a separate
command. Keep it opt-in and free while no tool asks for it (docs/architecture.md, "Tools in the
C64 pane").

## Acceptance

- A test in the emulator: a sprite pointer into $1000-$1FFF in bank 0 and one into $E000 in bank
  3, the live view shows the bytes the frame shows.

## Log
