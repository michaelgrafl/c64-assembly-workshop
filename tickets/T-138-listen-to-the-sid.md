---
id: T-138
title: 'Listen to the SID output (a person with ears)'
status: todo
depends: [T-077]
decisions: []
---

## Goal

Someone listens to the app's sound once and says whether it is right. T-077 checked the audio
path by analysis only (pitch, stream continuity, silence, the worklet's counts in Chromium); what
analysis cannot tell is below.

## Scope

In Chrome and Firefox on the owner's machine, with headphones, Sound switched on (C64 pane header):

- Lesson 2.4's scratchpad or any exercise: type the program in `scripts/smoke-sid.mjs` (`NOTE`),
  Assemble & run. Expected: a clean A4 (440 Hz, compare with any tuner or tone generator) for
  3 s, then a short release; no crackle, no clicks while it holds; a soft click at most at the
  start and end.
- Pause and Run several times while a note holds (change `ldx #150` to a longer hold): silence
  while paused, no stuck tone, no loud click.
- Speed 200% and 50%: silence (by design), and sound again at 100%.
- The volume slider: 0 is silent, 100% is loud but not distorted.
- Leave the tab in the background for a minute and come back: sound resumes within a moment.
- Is the level sensible next to other audio on the machine (MAX_GAIN in `src/ui/machine/audio.ts`)?

Write down what was heard in this ticket's Log; anything wrong becomes a ticket.

## Acceptance

- A dated Log entry by the person who listened.

## Log
