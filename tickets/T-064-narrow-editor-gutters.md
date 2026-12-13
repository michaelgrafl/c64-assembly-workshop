---
id: T-064
title: In a narrow editor the gutters leave little room for the code and the paused note
status: done
depends: [T-024]
decisions: []
---

## Goal

At the default width at 1280 px and at the narrowest editor the splitters allow, the code and the
paused note have room to be read.

## Problem

Found in T-024. The editor's gutters (breakpoint, line number, address and bytes, cycles) are about
196 px wide. At 1280 px with the default pane widths the editor is 374 px, so the code gets about
175 px and the paused note 142 px; at the narrowest editor (320 px) the code gets about 120 px and
the note 88 px, a few words per line (see `docs/progress/T-024-1440-narrow-paused.png`). The note
and the header fit since T-024, but reading is hard.

## Scope

Options: hide the bytes column or the cycles gutter below some editor width (with a way to show
them), shrink their padding, or let the note span the gutters. Check with the T-024 smoke
(`scripts/smoke-header.mjs`) and screenshots at the same widths.

## Log

- 2026-12-12: Done. Results of the final run are in the entry below.
  - **What gives:** in an editor under 480 px wide the listing gutter shows the address only, and
    the gutters' padding is tighter (line numbers min-width 38 → 28 px and padding 10 → 8, listing
    padding 14 → 8, cycles padding 12 → 6). The cycle counts and the breakpoint gutter stay: they
    are small, and the cycles are what the debugger is paused for. Measured, paused in lesson 2.4:

    | Layout                    | Editor | Gutters   | Code      | Paused note |
    | ------------------------- | ------ | --------- | --------- | ----------- |
    | 1440 px, default widths   | 534    | 195 (195) | 338 (338) | 302 (302)   |
    | 1280 px, default widths   | 374    | 104 (195) | 269 (178) | 233 (142)   |
    | 1440 px, narrowest editor | 320    | 104 (195) | 215 (124) | 179 (88)    |

    (before T-064 in brackets). At 480 px and wider nothing changes; 1440 at default widths is
    the same to the pixel.
  - **The way to see the bytes:** each listing mark has a title, `$0810: A2 00` (`$C000` for a
    label alone), shown on hover at any width, and the bytes come back when the editor is dragged
    wider than 480 px (the Memory view shows them too). The marks are now
    `<span title><span class="cm-addr">0810</span><span class="cm-bytes">  A2 00</span></span>`
    (`listingGutter.ts`); the text is the same, so the existing gutter checks still read
    `0814  9D 00 04`. The rule is a container query on `.ed` in `app.css`, next to the debugger's
    rules; `--ed-gutters` (T-024) is measured again when the editor's size changes, so the note
    widens with the gutters.
  - **Why 480 px:** the default editor at 1280 px is 374 px and at 1440 px 534 px; 480 is between
    them, so the 1440 layout keeps the bytes and the 1280 layout gets the room.
  - **Tests:** `listingGutter.test.tsx` has one new test (the spans and the titles, a lone label
    included). `scripts/smoke-header.mjs` has two new checks per layout while paused: the note is
    at least 160 px wide, and the listing shows the bytes at 480 px and wider with the gutters at
    their old 195 px, or the address with the bytes in its title under 480 px. Before the change
    the note check failed at 1280 (142 px) and at the narrowest editor (88 px).
  - **Screenshots** (paused, lesson 2.4): `docs/progress/T-064-1440-default-paused.png`,
    `T-064-1280-default-paused.png`, `T-064-1440-narrow-paused.png`. I looked at them: the address
    sits next to the line number with a gap, the note reads as a short paragraph, nothing is cut.
  - **Open:** the title shows on hover only, like the gutters themselves (they take no keyboard
    focus); a keyboard user reads the bytes in the Memory view or a wider editor.

- 2026-12-13 (orchestrator): merged into `main`. Full check run on `main`: `npm test` 1672 passed
  in 80 files, none skipped; lint, typecheck, format:check, build pass; browser smoke passed;
  28 lessons walked, 0 notes. Done.
