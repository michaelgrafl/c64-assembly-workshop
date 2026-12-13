---
id: T-121
title: Read memory as the VIC-II sees it, for the tools
status: done
depends: [T-074]
decisions: []
---

## Goal

The sprite editor's live view (and the character-set editor, T-075) show the bytes the VIC-II
actually reads, not the CPU's view of the same addresses.

## Scope

The worker's watched memory is the CPU's view (`Machine.read`, `c64w_peek_range`). The VIC-II
sees something else in two places: the character ROM at $1000-$1FFF and $9000-$9FFF (banks 0 and
2), and RAM where the CPU sees I/O or the KERNAL/BASIC ROMs (bank 3: $D000-$FFFF; bank 2:
$A000-$BFFF). T-074 marks a sprite whose data lies in the character ROM area ("ROM" and a note in
the picture's title) and shows the CPU's view. Options: a `vic: true` flag on `MemoryRange` that
the host reads through the VIC-II's memory map (chips has one: `sys.mem_vic`), or a separate
command. Keep it opt-in and free while no tool asks for it (docs/architecture.md, "Tools in the
C64 pane").

## Acceptance

- A test in the emulator: a sprite pointer into $1000-$1FFF in bank 0 and one into $E000 in bank
  3, the live view shows the bytes the frame shows.

## Log

- 2026-12-12: Implemented with T-075's `readVic` command; nothing new in the worker or the host.
  Results of the final run are in the entry below.
  - **Model** (`src/ui/tools/sprites/model.ts`): `readSpriteMemory(mem, readVic)` reads the 8
    pointers at `mem.pointers` and then 63 bytes at each data address they name, through the
    `readVic` function it is given. The tool passes the worker's command
    (`client.call({ op: 'readVic', … })`), the tests pass `Machine.readVic`, so both run the same
    code. `LiveSprite.charRom` stays (it drives the mark); its comment says the picture is now the
    ROM's bytes.
  - **Live view** (`SpriteTool.tsx`, `useLiveMemory`): watches only $D000-$D02E and $DD00-$DD02
    (it used to grow the watch to the pointers and the data, the CPU's view). After each status it
    reads the pointers and the data with `readVic`, one read at a time; a status that arrives
    during a read starts one more read when it ends, so the last status is never dropped (a paused
    machine sends a status only per move). The read is used only while it belongs to the pointer
    address of the current registers. So the pointers too are what the VIC-II reads (a screen at
    $1000 in bank 0 has its pointers in the ROM; in bank 3 a screen under I/O has them in RAM).
  - **The mark:** the card still says "ROM" after `$40 → $1000` (in the warn colour). Its line's
    title and the picture button's title now say why: "ROM: the VIC-II reads $1000-$1FFF of this
    bank from the character ROM, not from RAM. The picture shows the ROM's bytes, as the screen
    does; the bytes your program stored there are not shown. Put sprite data outside $1000-$1FFF
    (and $9000-$9FFF) to see it." No button, view or accessible name changed (T-083's lessons
    use them). The span has `data-testid="live-sprite-N-rom"`.
  - **`docs/architecture.md`** ("Tools in the C64 pane"): the memory-that-depends-on-memory rule
    now describes watch-the-registers, read-the-rest-with-a-command, and that both live views
    read with `readVic`.
  - **Verified in the emulator** (`sprites/model.test.ts`, 2 new tests, 22 in all), the live
    view's reads done as the tool does them (`readSpriteMemory` with `m.readVic`):
    - Bank 0, pointer $40 → $1000, the program's picture assembled at $1000 (RAM; `m.read` returns
      it). The live data equals the first 63 bytes of `roms/chargen-901225-01.bin`, and the 24 x
      21 area of `framebufferIndexed()` (located from a calibration run of the same sprite with all
      four corners set) equals that picture, and not the RAM's.
    - Bank 3 via $DD00, screen $C400 (cleared, characters at $C000 blank), pointer $80 → $E000,
      the program copies the picture to $E000 (RAM under the KERNAL). `m.read($E000)` is the
      KERNAL, not the picture; the live data is the picture, and so is the frame. This is the
      ticket's second acceptance case.
  - **jsdom** (`SpriteTool.test.tsx`): the live view's test now uses a fake client: the watch
    stays `[VIC_REGS, CIA2_PORTS]`, the calls are `readVic` $07F8 (8), then 63 bytes at $2000,
    $2040, $1000 and $0000; sprite 2 at $1000 shows the `readVic` byte ($3C), not the CPU's $FF,
    and has the ROM mark with the title; sprite 0 has none.
  - **Browser** (`scripts/smoke-sprites.mjs`, 4 new checks at 1440 px): a program stores $FF at
    $1000-$103E and shows sprite 0 from pointer $40. The card shows `$40 → $1000` with the ROM
    mark and the title, and the line is not clipped; the live picture is the ROM file's first 63
    bytes, hires; a frame taken from the worker (`__c64.onFrame`) has the same yellow pixels, 207
    of them, at the same relative positions.
  - **Open:** nothing for this ticket. The live card still shows sprites unexpanded (T-074).

- 2026-12-13 (orchestrator): merged into `main`. Full check run on `main`: `npm test` 1672 passed
  in 80 files, none skipped; lint, typecheck, format:check, build pass; browser smoke passed;
  28 lessons walked, 0 notes. Done.
