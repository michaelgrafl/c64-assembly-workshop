import { describe, expect, it } from 'vitest';
import type { C64Key } from '../../emulator';
import { browserKeyToC64, C64Keyboard, type KeyEventLike } from './keymap';

const ev = (key: string, code: string, mods: Partial<KeyEventLike> = {}): KeyEventLike => ({
  key,
  code,
  shiftKey: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
});

function recorder() {
  const log: string[] = [];
  const kbd = new C64Keyboard((down: boolean, key: C64Key) =>
    log.push(`${down ? '+' : '-'}${key}`),
  );
  return { kbd, log };
}

describe('browserKeyToC64', () => {
  it('maps characters with the C64 case swap and SHIFT state', () => {
    expect(browserKeyToC64(ev('a', 'KeyA'))).toEqual({ keys: ['A'], shift: false });
    expect(browserKeyToC64(ev('A', 'KeyA', { shiftKey: true }))).toEqual({
      keys: ['A'],
      shift: true,
    });
    expect(browserKeyToC64(ev('"', 'Digit2'))).toEqual({ keys: ['2'], shift: true });
    expect(browserKeyToC64(ev(':', 'Semicolon'))).toEqual({ keys: [':'], shift: false });
    expect(browserKeyToC64(ev(' ', 'Space'))).toEqual({ keys: ['SPACE'], shift: false });
  });

  it('maps the special keys', () => {
    const k = (key: string) => browserKeyToC64(ev(key, key));
    expect(k('Backspace')).toEqual({ keys: ['DEL'], shift: null });
    expect(k('Insert')).toEqual({ keys: ['DEL'], shift: true });
    expect(k('ArrowUp')).toEqual({ keys: ['CRSR_DOWN'], shift: true });
    expect(k('ArrowLeft')).toEqual({ keys: ['CRSR_RIGHT'], shift: true });
    expect(k('Home')).toEqual({ keys: ['HOME'], shift: null });
    expect(k('Escape')).toEqual({ keys: ['RUN_STOP'], shift: null });
    expect(k('PageUp')).toEqual({ keys: ['RESTORE'], shift: null });
    expect(k('F4')).toEqual({ keys: ['F3'], shift: true });
    expect(k('Enter')).toEqual({ keys: ['RETURN'], shift: null });
  });

  it('leaves browser shortcuts and unknown keys alone; AltGr types, Alt adds C=', () => {
    expect(browserKeyToC64(ev('r', 'KeyR', { ctrlKey: true }))).toBeNull();
    expect(browserKeyToC64(ev('c', 'KeyC', { metaKey: true }))).toBeNull();
    expect(browserKeyToC64(ev('Tab', 'Tab'))).toBeNull();
    expect(browserKeyToC64(ev('Dead', 'BracketLeft'))).toBeNull();
    expect(browserKeyToC64(ev('{', 'BracketLeft'))).toBeNull();
    const altGr = ev('@', 'KeyQ', {
      ctrlKey: true,
      altKey: true,
      getModifierState: (m) => m === 'AltGraph',
    });
    expect(browserKeyToC64(altGr)).toEqual({ keys: ['@'], shift: false });
    expect(browserKeyToC64(ev('a', 'KeyA', { altKey: true }))).toEqual({
      keys: ['A', 'CBM'],
      shift: false,
    });
  });
});

describe('C64Keyboard', () => {
  it('holds a key until its keyup and ignores auto-repeat', () => {
    const { kbd, log } = recorder();
    expect(kbd.keyDown(ev('a', 'KeyA'))).toBe(true);
    expect(kbd.keyDown(ev('a', 'KeyA', { repeat: true }))).toBe(true);
    expect(kbd.keys).toEqual(['A']);
    expect(kbd.keyUp(ev('a', 'KeyA'))).toBe(true);
    expect(log).toEqual(['+A', '-A']);
  });

  it('PC Shift holds SHIFT; a character that needs no SHIFT lifts it while held', () => {
    const { kbd, log } = recorder();
    kbd.keyDown(ev('Shift', 'ShiftLeft', { shiftKey: true }));
    kbd.keyDown(ev(':', 'Semicolon', { shiftKey: true })); // US layout Shift+;
    expect(kbd.keys).toEqual([':']);
    kbd.keyUp(ev(':', 'Semicolon', { shiftKey: true }));
    kbd.keyUp(ev('Shift', 'ShiftLeft'));
    expect(log).toEqual(['+SHIFT_LEFT', '-SHIFT_LEFT', '+:', '-:', '+SHIFT_LEFT', '-SHIFT_LEFT']);
  });

  it('Shift+Home is CLR and Shift+2 on a German layout types "', () => {
    const { kbd, log } = recorder();
    kbd.keyDown(ev('Shift', 'ShiftLeft', { shiftKey: true }));
    kbd.keyDown(ev('Home', 'Home', { shiftKey: true }));
    expect(kbd.keys.sort()).toEqual(['HOME', 'SHIFT_LEFT']);
    kbd.keyUp(ev('Home', 'Home', { shiftKey: true }));
    kbd.keyDown(ev('"', 'Digit2', { shiftKey: true }));
    expect(kbd.keys.sort()).toEqual(['2', 'SHIFT_LEFT']);
    expect(log.filter((l) => l.includes('SHIFT'))).toEqual(['+SHIFT_LEFT']);
  });

  it('releases by physical key even if the character changed, and ArrowUp is SHIFT+CRSR DOWN', () => {
    const { kbd, log } = recorder();
    kbd.keyDown(ev('Shift', 'ShiftLeft', { shiftKey: true }));
    kbd.keyDown(ev('"', 'Digit2', { shiftKey: true }));
    kbd.keyUp(ev('Shift', 'ShiftLeft'));
    kbd.keyUp(ev('2', 'Digit2'));
    expect(kbd.keys).toEqual([]);
    log.length = 0;
    kbd.keyDown(ev('ArrowUp', 'ArrowUp'));
    expect(log).toEqual(['+SHIFT_LEFT', '+CRSR_DOWN']);
    kbd.reset();
    expect(kbd.keys).toEqual([]);
  });

  it('does not take keys it has no use for', () => {
    const { kbd, log } = recorder();
    expect(kbd.keyDown(ev('Tab', 'Tab'))).toBe(false);
    expect(kbd.keyUp(ev('Tab', 'Tab'))).toBe(false);
    expect(log).toEqual([]);
  });
});
