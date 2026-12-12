---
id: T-032
title: Content fixes for modules 0–2 from the first walk-through
status: done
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

### 2026-12-12 (T-032, content agent)

Done, item by item (browser checks in Chromium on `npm run build` + `vite preview`):

- 2.4 Make: measured in the app: `$D800` (row 0, column 0) stays `$0E`, and the loop writes
  `$D801`–`$D828`; `$D828` is row 1, column 0, which holds a space (`$20`, the first cell of the
  `**** COMMODORE 64 BASIC V2 ****` line), so its white is invisible. The text now says one of the
  two is visible and the other is a space, and how to find both: breakpoint on `rts`, memory view
  at `$D800`, where the stored bytes are highlighted (checked: `$D801`–`$D828` highlighted, `$D800`
  not), or the check messages. Hint 3 no longer suggests changing where X stops (needs `cpx`); it
  says why only the base can move. `dex-z` asks "Which flag does `dex` set here?".
- 2.5: "Ending on a marker" explains `iny` + `bne loop` as an always-taken branch back (Z only on
  the `$FF` → 0 wrap, lesson 2.1), with a short skeleton. Recall `indexed` uses X (`sta $0428,x`,
  X = 5 → `$042D`; not 2.3's review question). The `data` explanation says the bytes next to the
  last line *start* with the message (`08 05 0C …`, as the gutter shows).
- 2.1 `n-meaning`: "(a number from 0 to 7)".
- 2.3 review `passes` repeats the loop.
- 0.2: review `screen-start` dropped (1.3 keeps it; 0.2 still has 4 review questions).
- 2.2: "covers every comparison" replaced: four tests with one branch each; "greater than" takes two
  branches or a compare with the next value.
- 2.6: the off-by-one sentence now names only 2.4 (mixing down-counting with an up-counting base);
  the `READY.` sentence moved to Make and corrected: measured, `READY.` lands on row 8 and replaces
  six blocks, so it no longer claims the bars are "still there in memory" but says the checks look
  at the moment of return (docs/lesson-format.md). The reversed-`@` pixel remark is gone from the
  text (it stays in `facts-modules-0-2.test.ts`). Modify title "Rows 0–2 are solid blocks".
- 0.3 `address-bytes`: kept as a deliberate guess; the question now names the two bytes and says
  the order has not been taught, and the explanation teaches low byte first.
- 0.1: "nibble" now in the text (a hex digit is four bits, half a byte), matching content/README.md.
- Presentation: hex in 2.3 and 2.4 text and hints in backticks. 1.2 table: shorter "A gets"
  column; 1.3: punctuation and digits split into two rows; 0.2: `$0801`–`$9FFF` (BASIC area, as
  the 38911 BYTES FREE banner implies), shorter second column, chip addresses moved into a
  sentence. The address column of 0.2 still breaks each range over two lines at 410 px; readable.
- 1.4: note that light blue after start holds for KERNAL 901227-03 (the ROM `fetch-roms` gets),
  and that revision 2 filled colour RAM with the background colour, citing C64-Wiki (German),
  KERNAL, "Unterschiedliche Revisionen".
- content/README.md: a section on how lesson text uses the debugger.

Tests touched outside content (text they quote changed): the AI-export snapshots in
`src/course/__snapshots__/ai-export/` (updated with `-u`), and one matcher in
`src/ui/panes/CoursePane.test.tsx` (the 2.4 hint's hex is now in code spans, so it matches "The
first pass uses X = 40" instead).

Verified: `npm test` (856 passed, 125 skipped: no local 64tass), `npm run build`, `lint`,
`typecheck`, `format:check`, `npm run test:browser`, and `node scripts/walk-lessons.mjs <dir>`
completes all 13 lessons with 0 notes.

### 2026-12-12 orchestrator
Merged to main without conflicts. On main: 981 tests pass, lint, typecheck, format check pass, `npm run test:browser` passes and the lesson walk completes all 13 lessons with 0 notes. Done.
