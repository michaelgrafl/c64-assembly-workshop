---
title: Sound effects

predictions:
  - id: starts
    question: >-
      The run lasts 110 frames. How often does `sfx` run?
    answer: 3
    measure: { kind: executions, label: sfx }
    explain: >-
      `frame` counts up once per frame, and its low 5 bits are 0 at 32, 64 and 96. The next time
      would be 128.
  - id: counts
    question: How often does the `dec sfxtime` at `count` run?
    answer: 12
    measure: { kind: executions, label: count }
    explain: >-
      Four times per effect: `sfx` puts 4 into `sfxtime`, and `sfxtick` counts it down to 0.
      While `sfxtime` is 0, `beq quiet` skips the `dec`.
  - id: frequency
    question: Which byte is in `$D401` at the end? Answer in hex.
    answer: $20
    measure: { kind: sid, register: $d401 }
    explain: >-
      The effect's byte from `efreq`. Ending an effect only clears the gate. The frequency
      value stays in the SID.

exercises:
  run:
    starter: effects.asm
    library: [wait.asm]
    stop: frames
    frames: 110
    checks:
      - id: plays
        title: At frame 32 the effect starts, a triangle at $2000
        kind: sid
        voice: 1
        frequency: $2000
        waveform: triangle
        gate: true
        sounding: true
        by: 30-34
      - id: stops
        title: Four frames later it is over
        kind: sid
        voice: 1
        gate: false
        sounding: false
        after: 40
      - id: again
        title: It plays again 32 frames later
        kind: sid
        voice: 1
        gate: true
        by: 63-67
      - id: volume
        title: The volume is 15
        kind: sid
        volume: 15

  modify:
    solution: effects-slide.asm
    library: [wait.asm]
    stop: frames
    frames: 60
    checks:
      - id: starts
        title: At frame 32 effect 1 starts, a sawtooth at $3000
        kind: sid
        voice: 1
        frequency: $3000
        waveform: sawtooth
        gate: true
        by: 30-34
      - id: falls
        title: At frame 40 it has fallen to about $2000
        kind: sid
        voice: 1
        frequency: $1e00-$2200
        gate: true
        after: 40
      - id: low
        title: At frame 47 it is near $1200
        kind: sid
        voice: 1
        frequency: $1000-$1400
        gate: true
        after: 47
      - id: ends
        title: After 16 frames it is over
        kind: sid
        voice: 1
        gate: false
        sounding: false
    hints:
      - >-
        Four things: a second byte in each table and a new table `estep`; two new bytes,
        `sfxfreq` and `sfxstep`; `sfx` fills them; `sfxtick` adds `sfxstep` to `sfxfreq` and
        stores the sum to `$D401`.
      - check: starts
        text: >-
          Effect 1 in the tables: `efreq: .byte $20, $30`, the sawtooth `%00100001` in `ewave`,
          16 in `etime`. The main loop plays it with `ldx #1`.
      - check: falls
        text: >-
          In `sfx`: `lda efreq,x`, `sta sfxfreq`, `sta $d401`, then `lda estep,x`,
          `sta sfxstep`. In `sfxtick`, after `beq quiet`: `clc`, `lda sfxfreq`, `adc sfxstep`,
          `sta sfxfreq`, `sta $d401`.
      - check: low
        text: >-
          The step for effect 1 is `$FE`: adding it takes 2 away, as with the ball's velocity.
          Effect 0 keeps its pitch with a step of 0: `estep: .byte 0, $fe`.

  make:
    starter: sound.asm
    solution: sound-solution.asm
    library: [sfx.asm, bricks.asm, paddle.asm, cell.asm, plot.asm, field.asm, ball.asm]
    keys: joystick
    stop: frames
    frames: 110
    runs:
      - id: paddle
        title: With fire, then the joystick held right in frames 10 to 24
        input:
          - { frames: 3-5, joy2: fire }
          - { frames: 10-24, joy2: right }
        checks:
          - id: volume
            title: The volume is 15
            kind: sid
            volume: 15
            after: 8
          - id: break
            title: The first brick breaks with effect 1, the noise
            kind: sid
            voice: 1
            waveform: noise
            gate: true
            sounding: true
            by: 8-11
          - id: break-ends
            title: The effect ends
            kind: sid
            voice: 1
            gate: false
            sounding: false
            after: 20
          - id: paddle
            title: The paddle plays effect 0, the triangle at $2000
            kind: sid
            voice: 1
            waveform: triangle
            frequency: $2000
            gate: true
            by: 55-58
          - id: wall
            title: So does the wall the ball hits next
            kind: sid
            voice: 1
            waveform: triangle
            gate: true
            by: 79-82
          - id: kept
            title: The game goes on as before
            kind: memory
            range: $c023
            equals: 34
      - id: idle
        title: With fire, the paddle left alone, and fire again in frames 290 to 292
        frames: 300
        input:
          - { frames: 3-5, joy2: fire }
          - { frames: 290-292, joy2: fire }
        checks:
          - id: lost
            title: The lost ball plays effect 2, a sawtooth starting at $1800
            kind: sid
            voice: 1
            waveform: sawtooth
            frequency: $1400-$1800
            gate: true
            by: 64-67
          - id: falls
            title: It falls by $0100 per frame
            kind: sid
            voice: 1
            frequency: $0a00-$0e00
            gate: true
            after: 76
          - id: lost-ends
            title: After 20 frames it is over
            kind: sid
            voice: 1
            gate: false
            sounding: false
            after: 87
          - id: third
            title: The third lost ball plays it too
            kind: sid
            voice: 1
            waveform: sawtooth
            gate: true
            by: 258-261
          - id: over
            title: GAME OVER is silent
            kind: sid
            voice: 1
            sounding: false
            after: 285
          - id: state
            title: And the game is over as before
            kind: memory
            range: $c030
            equals: 3
            after: 285
    hints:
      - >-
        Work in this order: `jsr sfxinit` at the start and `jsr sfxtick` in the main loop; the
        brick; the bounces; then the third effect.
      - check: volume
        text: '`jsr sfxinit` once, before the main loop: after `jsr setchars` is a good place.'
      - check: break-ends
        text: >-
          Effects end in `sfxtick`. Call it once per frame in every state: right after the
          `jsr wait` at `loop`.
      - check: break
        text: >-
          After `jsr hitbrick`: `bcc nobrick`, `ldx #1`, `jsr sfx`, and the label `nobrick` on
          the next line.
      - check: paddle
        text: >-
          After `jsr hitpad`, the same with effect 0: `bcc` over `ldx #0` and `jsr sfx`. A
          subroutine that does this saves you writing it three times.
      - check: wall
        text: '`bouncex` and `bouncey` report a wall in the carry flag, as `hitpad` does.'
      - check: lost
        text: >-
          A third byte in each table: `$18` in `efreq`, the sawtooth `%00100001` in `ewave`, 20
          in `etime`, `$FF` in `estep`. At `miss`: `ldx #2`, `jsr sfx`.
      - check: falls
        text: 'A step of `$FF` is -1: the high byte falls by 1 per frame, the value by `$0100`.'
      - diagnostic: branch-out-of-range
        text: >-
          A branch reaches only about 127 bytes. Branch over a `jmp` instead: `beq go`,
          `jmp loop`, and `go:` on the line after.

quiz:
  recall:
    - id: restart
      question: >-
        The gate is on and the sound has died away. What must a program do before the next
        sound can start?
      choices: [switch the gate off, store the frequency again, raise the volume]
      answer: switch the gate off
    - id: minus-two
      question: "`dy` holds `$FE`. What does `adc dy` do to the ball's Y?"
      choices: [it takes 2 away, it adds 254 and nothing wraps, it takes 254 away]
      answer: it takes 2 away
    - id: carry
      question: Which instruction branches when the carry flag is clear?
      choices: [bcc, bcs, beq]
      answer: bcc

review:
  - id: why-copy
    question: Why does the driver keep `sfxfreq`, its own copy of the frequency byte?
    choices:
      - the SID's registers cannot be read
      - the SID forgets them after a frame
      - stores to the SID are slow
    answer: the SID's registers cannot be read
  - id: length
    question: >-
      An effect has 6 in `etime`. For how many frames does it play?
    answer: 6
  - id: tick
    question: A program calls `sfx` but never `sfxtick`. What happens to the effect?
    choices: [it never ends, it never starts, it ends at once]
    answer: it never ends
  - id: step
    question: >-
      An effect starts with `$30` in `$D401` and has the step `$FE`. Which byte is in `$D401`
      after 4 frames? Answer in hex.
    answer: $28
    notation: hex
  - id: flag
    question: >-
      `hitbrick` returns with the carry flag set. What does that say?
    choices: [a brick was hit, no brick was hit, the wall is empty]
    answer: a brick was hit
---

## Recall

From lessons 2.2, 6.3 and 9.2.

## Learn

### Sound in a game

A game cannot play a sound the way lesson 9.1 did. That program started a note and then counted
50 frames in a loop. A game that waits in a loop stands still. The ball has to fly on while the
sound plays.

So the work is split. Starting a sound is one short subroutine that returns at once. Ending it
is the job of a second subroutine that the main loop calls once per frame, as it calls the
ball's and the paddle's. The two together are a driver.

### Effects as data

A sound effect is a few numbers: how high, which waveform, how long. The driver keeps them in
tables, one byte per effect in each:

```
efreq:  .byte $20
ewave:  .byte %00010001
etime:  .byte 4
```

Effect 0 is a triangle wave with the frequency value `$2000`, for 4 frames. For an effect the
high byte of the value is exact enough. The low byte stays 0.

A new effect is one more byte in each table. The code does not change.

### `sfx` starts, `sfxtick` ends

`sfx` takes the effect's number in X. It switches the gate off, so that the new sound can start
even when the last one still plays. It copies the frequency byte to the SID, puts the length
into `sfxtime`, and stores the waveform with the gate bit.

`sfxtick` runs once per frame. While `sfxtime` is 0 it returns at once. Otherwise it counts
`sfxtime` down, and when that reaches 0 it switches the gate off.

`sfxinit` sets the volume and the envelope once: attack 0, sustain 15, release 0. The sound is
full at once and silent at once, and its length is only a matter of `sfxtime`.

### One voice, the newest sound wins

All effects use voice 1. A new effect cuts off the one that plays. For a ball that hits one
thing at a time that is right. A game with music would give the music the other two voices.

### Sounds that move

A steady tone is a beep. Many game sounds change their pitch while they play: a falling tone
for a loss, a rising one for a jump. For that the driver adds a step to the frequency byte in
every frame, as the ball adds its velocity to its position. And because the SID cannot be read,
the driver keeps its own copy of the byte. You add this in Modify.

## Predict

Read the main loop and the three subroutines.

## Run

Open the **SID** tab and press **Assemble & run**: a short beep, about every 0.6 seconds. In
the tab, voice 1's gate goes on and off, and the list of stores grows by five with every
beep: four from `sfx`, the last of them `$11` to `$D404`, and four frames later the `$00` to
`$D404` from `sfxtick`.

Change the 4 in `etime` to 16 and run it again: the beep is longer. Nothing else changed.

## Modify

Make effects slide. Add a table `estep`: what each frame adds to the frequency byte. `sfx`
copies the effect's frequency byte to `sfxfreq` (`$C051`) and to `$D401`, and its step to
`sfxstep` (`$C052`). `sfxtick` adds `sfxstep` to `sfxfreq` while an effect plays, and stores
the sum to `$D401`.

Then add effect 1 to the tables, a falling tone: a sawtooth, the frequency byte `$30`, 16
frames, the step `$FE`. Effect 0 gets the step 0. Let the main loop play effect 1.

## Make

The module project: bounce and break sounds for the game of lesson 8.5. The driver with the
slide is in `sfx.asm`, and the tables at the end of the program have two effects: 0, the
bounce, and 1, the breaking brick.

- Call `sfxinit` once, and `sfxtick` once per frame.
- A brick that breaks plays effect 1.
- The ball bouncing off a wall or the paddle plays effect 0.
- Add effect 2 for the lost ball: a sawtooth that starts with the frequency byte `$18` and
  falls by 1 per frame, for 20 frames. Play it when the ball is lost.

How does the game know that something was hit? From this lesson on, `bouncex`, `bouncey`,
`hitbrick` and `hitpad` report it in the carry flag: set when the ball hit something, clear
when not. So after the `jsr`, `bcc` skips the sound:

```
jsr hitbrick
bcc nobrick
```

`sfx` changes A, so call it where A is free.
