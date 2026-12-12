---
id: T-032
title: Content fixes for modules 0–2 from the first walk-through
status: in-progress
depends: [T-010]
decisions: [ADR-0003]
---
## Goal
Modules 0–2 read right to a beginner. Typos were fixed in T-021; these need more than one word.
Verify each factual change in the emulator or against a cited reference.

## Scope
- 2.4 Make: "Two cells come out wrong. Run it, find out which". Only one is visible: `$D800`
  stays light blue. The other wrong cell (reported as `$D828`, row 1, column 0) holds a space,
  so colouring it shows nothing. Say how to see both (memory view, check messages). Check in the
  emulator which cells it is.
- 2.5: Learn shows how to leave the loop on the marker (`beq`) but not how to jump back without
  `cpy` (`iny` + `bne loop` always jumps). That idea is only in a hint, and `jmp` is not taught
  yet. Add it to "Ending on a marker". The recall question `indexed` uses `sta $0400,y`, but Y
  indexing is introduced in this lesson; use X. "The bytes next to the last line are the
  message": the gutter shows 3 bytes then "…".
- 2.1 question `n-meaning` ("The N flag is a copy of which bit of the result?", answer 7): "bit
  7" is judged wrong. Say "(a number 0–7)" or make it multiple choice.
- 2.4 question `dex-z` ("X holds 1. After `dex`, which flag is set?"): C may be set too, from
  before. Reword as "Which flag does `dex` set here?" or as choices. 2.4 hint 3 suggests changing
  where X stops, which needs a `cpx` this lesson avoids.
- 2.3 review `passes` says "the body of that loop", referring to another question; review shows
  questions one at a time. Repeat the loop in the question.
- 0.2 and 1.3 have the same review question (`screen-start`); drop one.
- 2.2: "that covers every comparison" overstates it ("greater than" needs two branches).
- 2.6: "the off-by-one bugs of lessons 2.2 and 2.4 come from mixing the two" doesn't fit 2.2;
  "BASIC prints `READY.` over your picture" is only true for Make. The detail "the reversed `@`
  is one pixel off" distracts a beginner; consider keeping it in the facts test only. The Modify
  check title "Rows 0–2 are solid red blocks" duplicates the `red` check.
- 0.3 prediction `address-bytes` needs the low-byte-first rule, which Learn never states. Fine
  if it is meant as a surprise; otherwise add a sentence.
- 0.1: content/README.md lists "nibble" as introduced, but the lesson never uses the word.
- Presentation: hex numbers in 2.3 and 2.4 lack backticks (other lessons use `` `$0400` ``).
  Wide tables wrap a lot at 410 px: 1.2 (5 columns), 1.3 (split the punctuation/digits row),
  0.2 (`$0801`– open range, long second column). They render correctly (T-021 added table styles).
- 1.4: "every cell is light blue" after start holds for the KERNAL revision in use; older
  KERNALs differ. Maybe a footnote.

## Log
