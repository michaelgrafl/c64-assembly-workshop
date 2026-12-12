---
id: T-077
title: Sound on, and a SID view
status: in-progress
depends: [T-079]
decisions: []
---

## Goal

The learner hears the SID and sees what their program wrote to it.

## Scope

- Audio output in the browser (after a user gesture), a mute button and volume, off by default
  until switched on. The handoff says samples arrive at the right rate but nobody listened:
  check the audio path with a test tone of known frequency (analyse the samples: pitch within
  1 %), and for crackle from buffer underruns while running at 100 % speed.
- SID view: per voice the frequency (as Hz and nearest note), waveform, pulse width, gate, ADSR
  values with the envelope drawn, plus filter and volume. SID registers are write-only: track
  the writes.

## Acceptance

- Tests: frequency register to Hz for PAL against a cited formula; the sample analysis above.
- Browser test: the view shows a voice's settings after a program plays a note.

## Log
