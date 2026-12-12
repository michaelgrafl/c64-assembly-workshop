// T-014: held keys on the real core (c64.wasm) with the original ROMs.
// Matrix positions are checked against the KERNAL's keyboard decode tables in the ROM itself and
// by watching the KERNAL decode each key. Addresses follow S. Leemon, "Mapping the Commodore 64"
// (1984): $C6 (198) keys in the keyboard buffer, $0277 (631) the buffer, $CB (203) matrix code of
// the key down, $028D (653) SHFLAG (1 SHIFT, 2 C=, 4 CTRL), $D3 (211) cursor column, $D6 (214)
// cursor row, $EB81 the unshifted and $EBC2 the shifted decode table.
import { beforeAll, describe, expect, it } from 'vitest';
import { C64_KEYS, KEY_MATRIX, charToChord, type C64Key, type KeyChord } from './keyboard';
import { createMachine, type Machine, type Roms } from './machine';
import { loadRoms } from './roms-node';

let roms: Roms;
let wasm: WebAssembly.Module;
let booted: Uint8Array;

beforeAll(async () => {
  roms = await loadRoms();
  const m = await createMachine(roms);
  for (let f = 0; f < 400 && !screen(m).includes('READY.'); f += 10) m.runFrames(10);
  booted = m.snapshot();
  const { readFile } = await import('node:fs/promises');
  wasm = await WebAssembly.compile(await readFile(new URL('./c64.wasm', import.meta.url)));
});

async function bootedMachine(): Promise<Machine> {
  const m = await createMachine(roms, { wasm });
  m.restore(booted);
  return m;
}

/** The screen as text, screen codes of the upper-case set mapped to ASCII, one string. */
function screen(m: Machine): string {
  return [...m.readRam(0x0400, 1000)]
    .map((b) => {
      const c = b & 0x7f;
      if (c === 0) return '@';
      if (c <= 26) return String.fromCharCode(64 + c);
      if (c >= 32 && c < 64) return String.fromCharCode(c);
      return '?';
    })
    .join('');
}

/** The screen row the cursor is on, trimmed. */
function cursorRow(m: Machine): string {
  const row = m.read(0xd6, 1)[0]!;
  return screen(m)
    .slice(row * 40, row * 40 + 40)
    .trimEnd();
}

/** Press and release each chord with no frames in between (like a very fast typist), then run. */
function tap(m: Machine, chords: (KeyChord | C64Key)[], framesAfter = 10): void {
  for (const c of chords) {
    const { key, shift } = typeof c === 'string' ? { key: c, shift: false } : c;
    if (shift) m.keyDown('SHIFT_LEFT');
    m.keyDown(key);
    m.keyUp(key);
    if (shift) m.keyUp('SHIFT_LEFT');
  }
  // every event waits at most 2 frames
  m.runFrames(chords.length * 4 + framesAfter);
}

const chords = (text: string) =>
  [...text].map((ch) => {
    const c = charToChord(ch);
    if (!c) throw new Error(`no key for ${ch}`);
    return c;
  });

const prg = (start: number, bytes: number[]) =>
  new Uint8Array([start & 0xff, start >> 8, ...bytes]);

/** The CPU is in the `JMP $C000` loop (the PC may be mid-instruction at a frame start). */
const inLoop = (m: Machine) => {
  // the CPU may be in the KERNAL's interrupt handler: step until it is back or clearly elsewhere
  for (let i = 0; i < 2000; i++) {
    const pc = m.cpu().pc;
    if (pc >= 0xc000 && pc <= 0xc002) return true;
    m.step();
  }
  return false;
};

/** Start an endless `JMP $C000` loop with interrupts on, so the KERNAL keeps scanning. */
function idleLoop(m: Machine): void {
  m.loadPrg(prg(0xc000, [0x4c, 0x00, 0xc0]));
  m.typeText('SYS49152\r');
  while (m.pendingKeys() > 0) m.runFrames(1);
  m.runFrames(5);
  expect(inLoop(m)).toBe(true);
}

// PETSCII the KERNAL's unshifted table holds for each key (SHIFT, C= and CTRL are flags 1, 2, 4)
const PETSCII: Partial<Record<C64Key, number>> = {
  DEL: 0x14,
  RETURN: 0x0d,
  CRSR_RIGHT: 0x1d,
  CRSR_DOWN: 0x11,
  F1: 0x85,
  F3: 0x86,
  F5: 0x87,
  F7: 0x88,
  SHIFT_LEFT: 0x01,
  SHIFT_RIGHT: 0x01,
  CBM: 0x02,
  CTRL: 0x04,
  HOME: 0x13,
  RUN_STOP: 0x03,
  SPACE: 0x20,
  POUND: 0x5c,
  UP_ARROW: 0x5e,
  LEFT_ARROW: 0x5f,
};
const petscii = (k: C64Key) => PETSCII[k] ?? k.charCodeAt(0);

describe('the key matrix', () => {
  it('KEY_MATRIX matches the KERNAL decode table at $EB81', async () => {
    const m = await bootedMachine();
    const table = m.read(0xeb81, 64);
    expect(C64_KEYS).toHaveLength(65);
    for (const k of C64_KEYS) {
      if (k === 'RESTORE') continue;
      expect([k, table[KEY_MATRIX[k]]]).toEqual([k, petscii(k)]);
    }
  });

  it('a key held for 10 frames reads as down in $DC01 every frame, and up after keyUp', async () => {
    const m = await bootedMachine();
    // $C000: SEI; loop: LDA #$FD; STA $DC00 (select line 1); LDA $DC01; STA $C100; JMP loop
    m.loadPrg(
      prg(0xc000, [0x78, 0xa9, 0xfd, 0x8d, 0x00, 0xdc, 0xad, 0x01, 0xdc, 0x8d, 0x00, 0xc1, 0x4c]),
    );
    m.write(0xc00d, new Uint8Array([0x01, 0xc0]));
    m.typeText('SYS49152\r');
    while (m.pendingKeys() > 0) m.runFrames(1);
    m.runFrames(2);
    const line1 = () => m.read(0xc100, 1)[0]!;
    expect(line1()).toBe(0xff);
    m.keyDown('A'); // line 1, bit 2
    for (let f = 0; f < 10; f++) {
      m.runFrames(1);
      expect([f, line1()]).toEqual([f, 0xff & ~(1 << 2)]);
    }
    expect(m.heldKeys()).toEqual(['A']);
    m.keyUp('A');
    m.runFrames(1);
    expect(line1()).toBe(0xff);
    expect(m.heldKeys()).toEqual([]);
    // two keys on the same line, and SHIFT_LEFT (line 1, bit 7)
    m.keyDown('W');
    m.keyDown('SHIFT_LEFT');
    m.runFrames(1);
    expect(line1()).toBe(0xff & ~(1 << 1) & ~(1 << 7));
  });

  it('a tap shorter than a frame is held 2 frames; a key pressed again waits 2 frames up', async () => {
    const m = await bootedMachine();
    const held = () => m.heldKeys().includes('Q');
    m.keyDown('Q');
    m.keyUp('Q');
    expect(held()).toBe(true);
    m.runFrames(1);
    expect(held()).toBe(true);
    m.runFrames(1);
    expect(held()).toBe(false);
    m.keyDown('Q'); // too soon after the release: waits
    expect(held()).toBe(false);
    m.runFrames(2);
    expect(held()).toBe(true);
    m.releaseKeys();
    expect(m.heldKeys()).toEqual([]);
  });

  it('every key decodes to its KERNAL character', async () => {
    const m = await bootedMachine();
    idleLoop(m);
    const skip = new Set<C64Key>(['SHIFT_LEFT', 'SHIFT_RIGHT', 'CBM', 'CTRL', 'RESTORE']);
    for (const k of C64_KEYS) {
      if (skip.has(k)) continue;
      m.write(0xc6, new Uint8Array([0]));
      m.keyDown(k);
      m.runFrames(2);
      // back in the loop, so $CB is not read halfway through a keyboard scan
      expect([k, inLoop(m), m.read(0xcb, 1)[0]]).toEqual([k, true, KEY_MATRIX[k]]);
      m.keyUp(k);
      m.runFrames(3);
      expect([k, ...m.read(0xc6, 1), ...m.read(0x0277, 1)]).toEqual([k, 1, petscii(k)]);
    }
  });

  it('SHIFT, C= and CTRL set the KERNAL shift flags', async () => {
    const m = await bootedMachine();
    idleLoop(m);
    const cases: [C64Key, number][] = [
      ['SHIFT_LEFT', 1],
      ['SHIFT_RIGHT', 1],
      ['CBM', 2],
      ['CTRL', 4],
    ];
    for (const [k, flag] of cases) {
      m.keyDown(k);
      m.runFrames(3);
      expect([k, inLoop(m), m.read(0x028d, 1)[0]]).toEqual([k, true, flag]);
      m.keyUp(k);
      m.runFrames(3);
      expect([k, inLoop(m), m.read(0x028d, 1)[0]]).toEqual([k, true, 0]);
    }
  });

  it('charToChord gives the key and SHIFT state that type each character', async () => {
    const m = await bootedMachine();
    idleLoop(m);
    const text = 'az09+-*/=:;,.@ !"#$%&\'()<>?[]\\£^_AZ';
    const expected = (ch: string) =>
      ch === '£'
        ? 0x5c
        : /[A-Z]/.test(ch)
          ? ch.charCodeAt(0) | 0x80
          : ch.toUpperCase().charCodeAt(0);
    for (const ch of text) {
      m.write(0xc6, new Uint8Array([0]));
      tap(m, chords(ch), 2);
      expect([ch, ...m.read(0xc6, 1), ...m.read(0x0277, 1)]).toEqual([ch, 1, expected(ch)]);
    }
    expect(charToChord('{')).toBeNull();
    expect(charToChord('é')).toBeNull();
  });
});

describe('editing a BASIC line with held keys', () => {
  it('fast taps type a line, double letters included, and RETURN runs it', async () => {
    const m = await bootedMachine();
    tap(m, [...chords('print 6*7+1100'), 'RETURN'], 10);
    expect(screen(m)).toContain('PRINT 6*7+1100');
    expect(screen(m)).toContain(' 1142 ');
  });

  it('DEL deletes the character left of the cursor', async () => {
    const m = await bootedMachine();
    tap(m, chords('ab'));
    expect(cursorRow(m)).toBe('AB');
    tap(m, ['DEL']);
    expect(cursorRow(m)).toBe('A');
    expect(m.read(0xd3, 1)[0]).toBe(1);
  });

  it('cursor keys move the cursor; HOME homes it; SHIFT+HOME clears the screen', async () => {
    const m = await bootedMachine();
    const pos = () => [m.read(0xd6, 1)[0], m.read(0xd3, 1)[0]];
    const [row] = pos();
    tap(m, ['CRSR_DOWN', 'CRSR_DOWN', 'CRSR_RIGHT', 'CRSR_RIGHT', 'CRSR_RIGHT']);
    expect(pos()).toEqual([row! + 2, 3]);
    tap(m, [
      { key: 'CRSR_DOWN', shift: true },
      { key: 'CRSR_RIGHT', shift: true },
    ]);
    expect(pos()).toEqual([row! + 1, 2]);
    tap(m, ['HOME']);
    expect(pos()).toEqual([0, 0]);
    expect(screen(m)).toContain('READY.');
    tap(m, [{ key: 'HOME', shift: true }]);
    expect(pos()).toEqual([0, 0]);
    expect(screen(m)).toBe(' '.repeat(1000));
  });

  it('a held key repeats like on a real C64 (cursor right)', async () => {
    const m = await bootedMachine();
    m.keyDown('CRSR_RIGHT');
    m.runFrames(60);
    m.keyUp('CRSR_RIGHT');
    m.runFrames(3);
    expect(m.read(0xd3, 1)[0]).toBeGreaterThan(3);
  });
});

describe('RUN/STOP and RESTORE', () => {
  it('RESTORE alone does not stop a program; RUN/STOP+RESTORE returns to READY.', async () => {
    const m = await bootedMachine();
    idleLoop(m);
    m.keyDown('RESTORE');
    m.runFrames(3);
    m.keyUp('RESTORE');
    m.runFrames(10);
    expect(inLoop(m)).toBe(true);
    tap(m, chords('xyz'), 2); // something on the screen to be cleared
    m.keyDown('RUN_STOP');
    m.runFrames(2);
    m.keyDown('RESTORE');
    m.runFrames(3);
    m.keyUp('RESTORE');
    m.keyUp('RUN_STOP');
    m.runFrames(30);
    expect(inLoop(m)).toBe(false);
    // the KERNAL clears the screen and BASIC prints a blank line and READY.
    expect(screen(m).trimEnd()).toBe(' '.repeat(40) + 'READY.');
  });

  it('RUN/STOP breaks a BASIC program', async () => {
    const m = await bootedMachine();
    tap(m, [...chords('10 goto 10'), 'RETURN', ...chords('run'), 'RETURN'], 10);
    m.keyDown('RUN_STOP');
    m.runFrames(5);
    m.keyUp('RUN_STOP');
    m.runFrames(10);
    expect(screen(m)).toContain('BREAK IN 10');
  });
});

describe('snapshots', () => {
  it('held keys and waiting key events are part of a snapshot', async () => {
    const m = await bootedMachine();
    m.keyDown('A');
    m.keyUp('A'); // waits for the minimum hold
    m.keyDown('B');
    const snap = m.snapshot();
    m.runFrames(5);
    const after = m.snapshot();
    m.releaseKeys();
    m.restore(snap);
    expect(m.heldKeys()).toEqual(['A']);
    m.runFrames(5);
    expect(m.snapshot()).toEqual(after);
    expect(m.heldKeys()).toEqual(['B']);
  });

  it('rejects a key that is not on the C64', async () => {
    const m = await bootedMachine();
    expect(() => m.keyDown('ESC' as C64Key)).toThrow(/not a C64 key/);
  });
});
