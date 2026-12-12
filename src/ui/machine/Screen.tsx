import { useEffect, useRef, type KeyboardEvent } from 'react';
import {
  JOY_DOWN,
  JOY_FIRE,
  JOY_LEFT,
  JOY_RIGHT,
  JOY_UP,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
} from '../../emulator';
import type { MachineClient } from '../../runtime/client';

export type KeyMode = 'keyboard' | 'joystick';

const JOY_KEYS: Record<string, number> = {
  ArrowUp: JOY_UP,
  ArrowDown: JOY_DOWN,
  ArrowLeft: JOY_LEFT,
  ArrowRight: JOY_RIGHT,
  ' ': JOY_FIRE,
  Control: JOY_FIRE,
};

/** Characters the C64 keyboard can type through typeText (src/emulator/keyboard.ts). */
const TYPABLE = /^[A-Za-z0-9 +\-.:@,*;=/#$%&'()<>[\]?!"£]$/;

/**
 * Browser key → text for Machine.typeText. On the C64 an unshifted letter key gives an upper-case
 * letter and SHIFT+letter a graphics character, so the case is swapped.
 */
export function keyToC64Text(key: string): string | null {
  if (key === 'Enter') return '\r';
  if (!TYPABLE.test(key)) return null;
  if (/^[a-z]$/.test(key)) return key.toUpperCase();
  if (/^[A-Z]$/.test(key)) return key.toLowerCase();
  return key;
}

interface Props {
  client: MachineClient | null;
  keyMode: KeyMode;
  label: string;
}

/** The C64 screen, drawn from the frames the worker sends. Focus it to type or use the joystick. */
export function Screen({ client, keyMode, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const joy = useRef(0);

  useEffect(() => {
    if (!client) return;
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    let pending: ImageData | null = null;
    let raf = 0;
    const draw = () => {
      raf = 0;
      if (pending) ctx.putImageData(pending, 0, 0);
      pending = null;
    };
    const show = (f: { width: number; height: number; rgba: Uint8ClampedArray }) => {
      pending = new ImageData(f.rgba as Uint8ClampedArray<ArrayBuffer>, f.width, f.height);
      if (!raf) raf = requestAnimationFrame(draw);
    };
    if (client.lastFrame) show(client.lastFrame);
    const off = client.onFrame(show);
    return () => {
      off();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [client]);

  const setJoy = (mask: number) => {
    if (mask === joy.current) return;
    joy.current = mask;
    void client?.call({ op: 'setJoystick', port: 2, mask });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!client || e.altKey || e.metaKey) return;
    if (keyMode === 'joystick' && e.key in JOY_KEYS) {
      setJoy(joy.current | JOY_KEYS[e.key]!);
      e.preventDefault();
      return;
    }
    if (e.ctrlKey) return;
    const text = keyToC64Text(e.key);
    if (text === null) return;
    e.preventDefault();
    client.call({ op: 'typeText', text }).catch(() => {});
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (keyMode === 'joystick' && e.key in JOY_KEYS) setJoy(joy.current & ~JOY_KEYS[e.key]!);
  };

  return (
    <canvas
      ref={canvas}
      className="scr"
      width={SCREEN_WIDTH}
      height={SCREEN_HEIGHT}
      tabIndex={0}
      role="img"
      aria-label={label}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={() => setJoy(0)}
    />
  );
}
