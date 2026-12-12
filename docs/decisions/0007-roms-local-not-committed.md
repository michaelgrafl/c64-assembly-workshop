---
id: ADR-0007
title: Original C64 ROMs, supplied locally, never committed
status: accepted
date: 2026-12-12
decided-by: orchestrator
---
## Context
The KERNAL, BASIC and character ROMs are copyrighted. The course relies on real BASIC and KERNAL
behaviour (boot screen, `SYS`, KERNAL calls), which the MEGA65 Open ROMs do not fully reproduce.

## Decision
The app uses the original ROM images. They live in `roms/` (gitignored) and are never committed.
`roms/README.md` says which files are expected, with checksums. A setup script may fetch them from a
public emulator distribution for the owner's personal use. Tests that need ROMs fail with a clear
message when the files are missing.

## Consequences
- A fresh clone needs one setup step before the emulator works.
- The app as built cannot be published with the ROMs included.

## Alternatives considered
MEGA65 Open ROMs: freely licensed but incomplete; a possible fallback if the app is ever published.
