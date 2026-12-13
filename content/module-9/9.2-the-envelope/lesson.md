---
title: The envelope

predictions:
  - id: level
    question: >-
      The run stops after 30 frames, while the gate is still on. The envelope's level goes from
      0 to 255. Where is it then?
    answer: 136
    measure: { kind: sid, envelope: 1 }
    explain: >-
      Attack and decay are over after about 8 frames. Then the level stays at the sustain level
      as long as the gate is on: sustain 8 is 8 × 17 = 136.
  - id: gate
    question: Which byte is in the control register, `$D404`, then? Answer in hex.
    answer: $21
    measure: { kind: sid, register: $d404 }
    explain: >-
      Still `%00100001`: the loop at `hold` keeps the gate on for 40 frames, and only 30 have
      gone by.
  - id: fades
    question: How often has the `jsr wait` at `fade` run?
    answer: 0
    measure: { kind: executions, label: fade }
    explain: The program is still in the loop at `hold`.

exercises:
  run:
    starter: swell.asm
    library: [wait.asm]
    stop: frames
    frames: 30
    checks:
      - id: settings
        title: Attack 8, decay 8, sustain 8, release 10
        kind: sid
        voice: 1
        attack: 8
        decay: 8
        sustain: 8
        release: 10
      - id: held
        title: The gate is on and the note sounds
        kind: sid
        voice: 1
        gate: true
        sounding: true
    runs:
      - id: whole
        title: The whole note, 150 frames
        frames: 150
        checks:
          - id: fading
            title: At frame 50 the gate is off, and the note still sounds
            kind: sid
            voice: 1
            gate: false
            sounding: true
            after: 50
          - id: gone
            title: At the end it is silent
            kind: sid
            voice: 1
            sounding: false

  modify:
    solution: swell-ping.asm
    library: [wait.asm]
    stop: frames
    frames: 60
    checks:
      - id: settings
        title: Attack 0, decay 6, sustain 0, release 0
        kind: sid
        voice: 1
        attack: 0
        decay: 6
        sustain: 0
        release: 0
      - id: starts
        title: The ping sounds at frame 2
        kind: sid
        voice: 1
        sounding: true
        after: 2
      - id: dies
        title: At frame 20 it is silent, with the gate still on
        kind: sid
        voice: 1
        gate: true
        sounding: false
        after: 20
    hints:
      - 'Only two numbers in the program change: the bytes for `$D405` and `$D406`.'
      - check: settings
        text: >-
          Attack and decay share `$D405`, attack in the upper 4 bits: `$06`. Sustain and release
          share `$D406`: `$00`.
      - check: dies
        text: >-
          Sustain 0 means the decay goes all the way down to 0. Decay 6 takes about 0.2 seconds
          for that.

  make:
    starter: twice.asm
    solution: twice-solution.asm
    library: [wait.asm]
    stop: frames
    frames: 60
    checks:
      - id: first
        title: The first ping is a C, 4455
        kind: sid
        voice: 1
        frequency: 4455
        sounding: true
        after: 3
      - id: second
        title: The second ping is a G, 6675, and it sounds
        kind: sid
        voice: 1
        frequency: 6675
        sounding: true
        after: 28
      - id: ended
        title: At the end the gate is off
        kind: sid
        voice: 1
        gate: false
        sounding: false
    hints:
      - >-
        Run it with the **SID** tab open. During the second ping the frequency changes, the gate
        says on, and the envelope stays off. What starts an envelope?
      - check: second
        text: >-
          The envelope starts when the gate goes from 0 to 1. It is still 1 from the first ping.
          Store `%00010000` to `$D404` before the second `%00010001`.
      - check: ended
        text: 'A program should leave the gate off: `%00010000` into `$D404` before the `rts`.'

introduces:
  addresses: [$d405]

quiz:
  recall:
    - id: gate-bit
      question: Which bit of `$D404` is the gate?
      answer: 0
    - id: nibble
      question: What are the upper 4 bits of `$8A`, as a number?
      answer: 8
    - id: volume
      question: Which register holds the volume?
      choices: ['$D418', '$D404', '$D400']
      answer: '$D418'

review:
  - id: attack
    question: A program stores `$49` to `$D405`. What is the attack?
    answer: 4
  - id: sustain-level
    question: With sustain 15, at which level (0 to 255) does the envelope hold?
    answer: 255
  - id: release-start
    question: What starts the release?
    choices: [the gate going off, the gate going on, the end of the decay]
    answer: the gate going off
  - id: again
    question: >-
      The gate is on. A program stores `%00010001` to `$D404` once more. Does the envelope start
      again?
    choices: ['no', 'yes']
    answer: 'no'
  - id: sustain-kind
    question: Three of the four envelope numbers are times. Which one is a level?
    choices: [sustain, attack, decay, release]
    answer: sustain
---

## Recall

From lessons 0.1 and 9.1.

## Learn

### Loudness over time

A piano note is loud at once and then fades. An organ note stays as loud as it is until the key
goes up. A violin note swells. The pitch can be the same. What differs is how the loudness
changes over time. The SID calls that the envelope, and each voice has one.

The envelope is a level from 0 (silent) to 255 (full). The gate drives it:

```
level
255      /\
        /  \
       /    \--------
      /              \
  0  /                \---
     A   D    S       R
     gate on          gate off
```

- **Attack:** when the gate goes on, the level rises to 255.
- **Decay:** then it falls to the sustain level.
- **Sustain:** there it stays, as long as the gate is on.
- **Release:** when the gate goes off, it falls to 0.

### Four numbers in two registers

Each of the four is a number from 0 to 15, 4 bits. Two share a register:

| Register | Upper 4 bits | Lower 4 bits |
| -------- | ------------ | ------------ |
| `$D405`  | attack       | decay        |
| `$D406`  | sustain      | release      |

Attack, decay and release are times, and a bigger number is a longer time:

| Number | Attack | Decay, release |
| ------ | ------ | -------------- |
| 0      | 2 ms   | 6 ms           |
| 4      | 38 ms  | 114 ms         |
| 6      | 68 ms  | 204 ms         |
| 8      | 100 ms | 300 ms         |
| 10     | 500 ms | 1.5 s          |
| 12     | 1 s    | 3 s            |
| 15     | 8 s    | 24 s           |

1000 ms are one second, and a frame lasts 20 ms. The decay and release times are for the whole
way from 255 to 0.

Sustain is not a time. It is a level: sustain 15 is 255, the full level, sustain 8 is
8 × 17 = 136, and sustain 0 is silence.

Lesson 9.1 stored `$F0` to `$D406` and left `$D405` at 0: attack 0, decay 0, sustain 15,
release 0. That is the organ: full at once, full while the gate is on, silent at once.

### The gate has to go off

The envelope starts when the gate goes from 0 to 1. Storing a 1 while it is 1 changes nothing.

A sound with sustain 0 dies by itself, at the end of its decay. The gate is still on then. To
play the next sound, the program has to switch the gate off first, and then on again. A program
that forgets this plays its first sound and no other.

### The SID tab

Each voice shows its four numbers with their times, a bar for the envelope's level, and next to
the gate the part the envelope is in: attack, decay, sustain, release or silent.

## Predict

Read the program. The run for these questions stops after 30 frames.

## Run

Open the **SID** tab and press **Assemble & run**. The note swells, falls back a little, holds,
and fades slowly. Watch voice 1: attack, decay, sustain while the gate is on, then release, and
after a good second silent.

Change the release in the program from 10 to 4: `lda #$84`. Run it again: the note ends much
faster.

## Modify

Make the note a ping: attack 0, decay 6, sustain 0, release 0. It is loud at once and gone
after about 0.2 seconds, though the gate stays on for 40 frames.

## Make

A bug to find. The program should play two pings, a C and then a G. You hear only the C. Find
out why, and fix it. The program should also leave the gate off when it ends.
