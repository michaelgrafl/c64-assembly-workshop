---
id: T-075
title: Character-set editor
status: in-progress
depends: [T-079]
decisions: []
---

## Goal

The learner draws custom characters (bricks, a ball, a paddle end) and gets the bytes for their program.

## Scope

- An 8 x 8 grid per character, a strip of the characters being edited, starting from the ROM
  character set's shapes; hires and multicolour text mode.
- Output as `.byte` rows in 64tass syntax; copy, insert, paste back in.
- Live view of the character set the VIC-II currently uses (`$D018`), with screen codes.
- Saved with progress.

## Acceptance

- Tests: grid to bytes and back; a custom character shown by a program in the emulator has the
  drawn pixels in the frame.
- Browser test of the live view after a program switches the character set.

## Log
