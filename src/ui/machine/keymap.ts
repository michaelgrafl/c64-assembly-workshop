// Browser keyboard → held C64 keys (T-014). Pure: Screen.tsx feeds it key events and sends the
// resulting key-down / key-up commands to the machine. The key table is in docs/runtime.md.

import { charToChord, type C64Key } from '../../emulator';

/** The parts of a KeyboardEvent the mapping looks at. */
export interface KeyEventLike {
  key: string;
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  repeat?: boolean;
  getModifierState?(key: string): boolean;
}

/**
 * What one browser key holds on the C64: its keys, and SHIFT: true or false when the key needs
 * a SHIFT state (a typed character, or ArrowUp = SHIFT+CRSR DOWN), null to follow the PC's Shift.
 */
export interface Held {
  keys: C64Key[];
  shift: boolean | null;
}

/** Keys by `KeyboardEvent.key` that are not characters. */
const NAMED: Record<string, Held> = {
  Enter: { keys: ['RETURN'], shift: null },
  Backspace: { keys: ['DEL'], shift: null },
  Insert: { keys: ['DEL'], shift: true }, // INST
  Home: { keys: ['HOME'], shift: null }, // Shift+Home = CLR
  Escape: { keys: ['RUN_STOP'], shift: null },
  PageUp: { keys: ['RESTORE'], shift: null },
  ArrowDown: { keys: ['CRSR_DOWN'], shift: false },
  ArrowUp: { keys: ['CRSR_DOWN'], shift: true },
  ArrowRight: { keys: ['CRSR_RIGHT'], shift: false },
  ArrowLeft: { keys: ['CRSR_RIGHT'], shift: true },
  F1: { keys: ['F1'], shift: null },
  F2: { keys: ['F1'], shift: true },
  F3: { keys: ['F3'], shift: null },
  F4: { keys: ['F3'], shift: true },
  F5: { keys: ['F5'], shift: null },
  F6: { keys: ['F5'], shift: true },
  F7: { keys: ['F7'], shift: null },
  F8: { keys: ['F7'], shift: true },
  Control: { keys: ['CTRL'], shift: null },
  Alt: { keys: ['CBM'], shift: null },
};

/**
 * The C64 keys one browser key event holds, or null if it has no C64 meaning (it is left to the
 * browser). Ctrl+character and Meta combinations stay with the browser; AltGr characters are
 * typed as characters; Alt+character adds C=.
 */
export function browserKeyToC64(e: KeyEventLike): Held | null {
  if (e.metaKey) return null;
  const altGr = e.getModifierState?.('AltGraph') ?? false;
  if (e.key in NAMED) return NAMED[e.key]!;
  if ([...e.key].length !== 1) return null; // Shift, Dead, Unidentified, Tab, …
  if (e.ctrlKey && !altGr) return null;
  const chord = charToChord(e.key);
  if (!chord) return null;
  const keys: C64Key[] = [chord.key];
  if (e.altKey && !altGr) keys.push('CBM');
  return { keys, shift: chord.shift };
}

export type SendKey = (down: boolean, key: C64Key) => void;

/**
 * Tracks which browser keys are down (by `KeyboardEvent.code`, so a key is released even if its
 * character changed meanwhile) and keeps the C64 matrix equal to them. SHIFT follows the most
 * recently pressed key that needs a SHIFT state, else the PC's Shift key; so Shift+; on a US
 * layout types ':' (C64 ':' is unshifted) and Shift+2 on a German layout types '"'.
 */
export class C64Keyboard {
  private readonly held = new Map<string, Held>();
  private readonly down = new Set<C64Key>();
  private pcShift = false;
  private readonly send: SendKey;

  constructor(send: SendKey) {
    this.send = send;
  }

  /** A keydown. Returns true if the C64 took it (the caller should preventDefault). */
  keyDown(e: KeyEventLike): boolean {
    this.pcShift = e.shiftKey;
    if (e.key === 'Shift') {
      this.sync();
      return true;
    }
    if (this.held.has(e.code)) return true; // auto-repeat: the C64 repeats keys itself
    const h = browserKeyToC64(e);
    if (!h) {
      this.sync();
      return false;
    }
    this.held.set(e.code, h);
    this.sync();
    return true;
  }

  /** A keyup. Returns true if it released something on the C64. */
  keyUp(e: KeyEventLike): boolean {
    this.pcShift = e.shiftKey;
    const had = this.held.delete(e.code) || e.key === 'Shift';
    this.sync();
    return had;
  }

  /** Forget every key (the screen lost focus). The caller also tells the machine to release all. */
  reset(): void {
    this.held.clear();
    this.down.clear();
    this.pcShift = false;
  }

  /** The C64 keys currently down, for tests. */
  get keys(): C64Key[] {
    return [...this.down];
  }

  private sync(): void {
    const want = new Set<C64Key>();
    let shift: boolean | null = null;
    for (const h of this.held.values()) {
      for (const k of h.keys) want.add(k);
      if (h.shift !== null) shift = h.shift; // the Map keeps press order: the last one wins
    }
    if (shift ?? this.pcShift) want.add('SHIFT_LEFT');
    // releases first, so a SHIFT that must go up is up before the key that needs it up goes down
    for (const k of [...this.down]) {
      if (!want.has(k)) {
        this.down.delete(k);
        this.send(false, k);
      }
    }
    const order = [...want].sort((a, b) => Number(b === 'SHIFT_LEFT') - Number(a === 'SHIFT_LEFT'));
    for (const k of order) {
      if (!this.down.has(k)) {
        this.down.add(k);
        this.send(true, k);
      }
    }
  }
}
