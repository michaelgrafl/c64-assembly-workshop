---
title: A program in several files (test fixture)
exercises:
  run:
    starter: main.asm
    files: [colours.asm]
    library: [names.asm]
    checks:
      - id: border-red
        title: The border is red
        kind: memory
        range: $d020
        equals: 2
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 2
  make:
    starter: rows.asm
    files: [fill.asm]
    library: [names.asm]
    solution: rows-solution.asm
    solutionFiles:
      fill.asm: fill-solution.asm
    checks:
      - id: top-row
        title: The top row is full of balls
        kind: memory
        range: $0400-$0427
        equals: $51
      - id: returns
        title: The program returns to BASIC
        kind: returns
        frames: 2
    hints:
      - The loop belongs in `fill.asm`, in the subroutine `fill`.
---

## Run

The program is split over files: `main.asm` calls `paint` in `colours.asm`, and both use the names
in `names.asm`, which you can read but not change. Set a breakpoint in `colours.asm`, then press
Assemble & run.

## Make

Write the subroutine `fill` in `fill.asm` so that it fills the top row with balls.
