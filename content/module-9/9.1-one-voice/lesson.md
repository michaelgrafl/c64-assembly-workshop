---
title: One voice

predictions:
  - id: high-byte
    question: >-
      7493 is `$1D45`. Which byte does the program store to `$D401`? Answer in hex.
    answer: $1d
    measure: { kind: sid, register: $d401 }
    explain: >-
      `>7493` is the high byte, `$1D`. The low byte, `$45`, went to `$D400`.
  - id: holds
    question: How often does the `jsr wait` at `hold` run?
    answer: 50
    measure: { kind: executions, label: hold }
    explain: X counts 50 frames down. At 50 frames a second, the note lasts one second.
  - id: control
    question: >-
      Which byte is in the control register, `$D404`, when the program has ended? Answer in hex.
    answer: $20
    measure: { kind: sid, register: $d404 }
    explain: >-
      `%00100000`: still a sawtooth, but the gate bit is 0, and that ended the note.

exercises:
  run:
    starter: tone.asm
    library: [wait.asm]
    stop: frames
    frames: 60
    checks:
      - id: note
        title: Voice 1 plays a sawtooth at 7493
        kind: sid
        voice: 1
        frequency: 7493
        waveform: sawtooth
        gate: true
        sounding: true
        after: 10
      - id: volume
        title: The volume is 15
        kind: sid
        volume: 15
        after: 10
      - id: ended
        title: After a second the note has ended
        kind: sid
        voice: 1
        gate: false
        sounding: false

  modify:
    solution: tone-pulse.asm
    library: [wait.asm]
    stop: frames
    frames: 60
    checks:
      - id: pitch
        title: The frequency value is 8910
        kind: sid
        voice: 1
        frequency: 8910
        after: 10
      - id: wave
        title: The waveform is a pulse, with the gate on
        kind: sid
        voice: 1
        waveform: pulse
        gate: true
        after: 10
      - id: width
        title: The pulse width is $0800
        kind: sid
        voice: 1
        pulse: $0800
        after: 10
      - id: heard
        title: The note sounds
        kind: sid
        voice: 1
        sounding: true
        after: 10
      - id: ended
        title: After a second the note has ended
        kind: sid
        voice: 1
        gate: false
        sounding: false
    hints:
      - >-
        Three changes: the two bytes of the frequency value, a new store for the pulse width, and
        the waveform bit in both bytes that go to `$D404`.
      - check: pitch
        text: 'The table says 8910 for this C: `lda #<8910` and `lda #>8910`.'
      - check: wave
        text: >-
          The pulse wave is bit 6. With the gate that is `%01000001`. At the end, store
          `%01000000`: the same waveform with the gate off.
      - check: width
        text: >-
          The width is 12 bits in `$D402` and `$D403`. `$D402` is still 0, so 8 into `$D403`
          makes `$0800`. Do it before the note starts.

  make:
    starter: scale.asm
    solution: scale-solution.asm
    library: [wait.asm]
    stop: frames
    frames: 110
    checks:
      - id: first
        title: The first note is C, 4455
        kind: sid
        voice: 1
        frequency: 4455
        sounding: true
        after: 6
      - id: second
        title: 12 frames later it is D, 5001
        kind: sid
        voice: 1
        frequency: 5001
        sounding: true
        after: 18
      - id: fourth
        title: The fourth note is F, 5947
        kind: sid
        voice: 1
        frequency: 5947
        sounding: true
        after: 42
      - id: seventh
        title: The seventh note is B, 8410
        kind: sid
        voice: 1
        frequency: 8410
        sounding: true
        after: 78
      - id: last
        title: The eighth note is the next C, 8910
        kind: sid
        voice: 1
        frequency: 8910
        sounding: true
        after: 90
      - id: ended
        title: Then the scale has ended
        kind: sid
        voice: 1
        gate: false
        sounding: false
    hints:
      - >-
        A loop with X as the offset into the table: 0 for the first note, 2 for the second. A
        second loop inside it counts 12 frames in Y.
      - check: first
        text: >-
          `lda notes,x` and `sta $d400` for the low byte, `lda notes+1,x` and `sta $d401` for the
          high byte. X starts at 0.
      - check: second
        text: >-
          After the two stores: `ldy #12`, then `jsr wait`, `dey`, `bne` back to the `jsr`. Then
          `inx` twice, because a note has 2 bytes.
      - check: last
        text: Eight notes are 16 bytes. Go round again while X is not 16.
      - check: ended
        text: 'After the loop: `lda #%00010000`, `sta $d404`. The triangle stays, the gate is 0.'

introduces:
  addresses: [$d400, $d404, $d418]

quiz:
  recall:
    - id: low-byte
      question: What is `<$1D45`? Answer in hex.
      answer: $45
      notation: hex
    - id: frames
      question: How many frames does the C64 of this course draw in a second?
      answer: 50
    - id: word
      question: Which bytes does `.word $1167` put into the program, in order?
      choices: ['$67, $11', '$11, $67']
      answer: '$67, $11'

review:
  - id: gate-bit
    question: Which bit of a voice's control register is the gate?
    answer: 0
  - id: which-wave
    question: A program stores `%00010001` to `$D404`. Which waveform does voice 1 play?
    choices: [triangle, sawtooth, pulse, noise]
    answer: triangle
  - id: higher
    question: A note's frequency value is doubled. How does the note sound then?
    choices: [higher, lower, louder]
    answer: higher
  - id: voice-2
    question: >-
      Voice 2's seven registers follow voice 1's. Voice 1's control register is `$D404`. Where is
      voice 2's? Answer in hex.
    answer: $d40b
    notation: hex
  - id: silent-pulse
    question: >-
      A program stores `%01000001` to `$D404` and has never stored to `$D402` or `$D403`. What do
      you hear?
    choices: [nothing, a pulse wave, noise]
    answer: nothing
---

## Recall

From lessons 5.1, 7.1 and 8.5.

## Learn

### The third chip

The VIC-II draws the picture. The sound comes from another chip, the SID. Its registers are at
`$D400` to `$D418`. The SID has three voices, and each can play one note at a time. A voice has
seven registers. These are voice 1's:

| Address          | What it sets                                |
| ---------------- | ------------------------------------------- |
| `$D400`, `$D401` | the frequency value, low byte and high byte |
| `$D402`, `$D403` | the pulse width                             |
| `$D404`          | the control register: waveform and gate     |
| `$D405`, `$D406` | the envelope (lesson 9.2)                   |

Voice 2's registers follow at `$D407`, voice 3's at `$D40E`. One register is for all three
voices: the low 4 bits of `$D418` are the volume, 0 to 15.

After switching on, all of them hold 0, and the C64 is silent.

### How high: the frequency value

A sound is air moving back and forth. How often it does that in a second is the frequency, in
hertz (Hz). More is higher: the A that orchestras tune to is 440 Hz, the A above it 880 Hz.

The SID takes a 16-bit frequency value. On the C64 of this course, a PAL machine:

```
value = Hz * 17.03
```

For 440 Hz that is 7493, or `$1D45`: `$45` goes to `$D400` and `$1D` to `$D401`. Nobody works
these out while writing a game. You look them up:

| Note | Hz     | Value |
| ---- | ------ | ----- |
| C    | 261.63 | 4455  |
| D    | 293.66 | 5001  |
| E    | 329.63 | 5613  |
| F    | 349.23 | 5947  |
| G    | 392.00 | 6675  |
| A    | 440.00 | 7493  |
| B    | 493.88 | 8410  |
| C    | 523.25 | 8910  |

The last C has twice the frequency of the first. Double a value and the note is one octave
higher.

### What kind of sound: the waveform

The control register picks the waveform, one bit each:

| Bit | Waveform | Sounds                   |
| --- | -------- | ------------------------ |
| 4   | triangle | soft, like a flute       |
| 5   | sawtooth | bright, like brass       |
| 6   | pulse    | hollow, like an old game |
| 7   | noise    | a hiss, no note          |

The pulse wave also needs a width: 12 bits in `$D402` (low byte) and `$D403` (the upper 4
bits). `$0800` is half of `$1000` and gives a square wave. With the width 0 a pulse is silent.

### Start and stop: the gate

Bit 0 of the control register is the gate. Setting it starts the note. Clearing it ends the
note. So one store does two things: `%00100001` is "sawtooth, start", and `%00100000` is
"sawtooth, stop".

A note needs all of this before you hear it: a volume, a frequency value, a waveform and the
gate. The Run program also puts `$F0` into `$D406`. That holds the note at full level as long as
the gate is on. Lesson 9.2 says why.

### You cannot read the SID

These registers are for writing only. `lda $d404` does not give back what you stored, and the
Memory tab shows the same as the CPU reads: in this emulator, 0. A program that needs a value
again has to keep its own copy.

The **SID** tab shows what the chip holds: per voice the frequency value, the frequency in Hz
and the note, the waveform, the gate, and under the voices the volume. At the bottom it lists
the program's stores to the SID, the newest first.

## Predict

Read the program. `wait` waits for the next frame, as in module 5.

## Run

The app's sound is off until you switch it on. Click the loudspeaker button above the C64
screen, the one that says **off**, and tick **Sound on**. Sound plays while the C64 runs at
100% speed, not while it is paused or stepping.

Press **Assemble & run**. You hear an A for one second.

Open the **SID** tab and press **Assemble & run** again. While the note plays, voice 1 shows
`$1D45`, 440.0 Hz, and **saw** is lit. Then the gate goes off. The list at the bottom has the
six stores, the newest first: the last one is `$20` to `$D404`.

Now click the **Memory** tab and type `$D400` into the address field. All zeros: the registers
cannot be read.

## Modify

Play the C at 523.25 Hz instead, as a pulse wave with the width `$0800`.

## Make

Play a scale: the eight notes of the table `notes`, one after the other, each for 12 frames.
The triangle wave and the gate are already on. Changing the frequency value changes the note
while it sounds. After the eighth note, switch the gate off.

`notes` is a table of 16-bit values made with `.word`: the low byte of note n is at
`notes` + 2 × n, the high byte one after it.
