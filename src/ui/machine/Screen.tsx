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
import { C64Keyboard } from './keymap';

export type KeyMode = 'keyboard' | 'joystick';

const JOY_KEYS: Record<string, number> = {
  ArrowUp: JOY_UP,
  ArrowDown: JOY_DOWN,
  ArrowLeft: JOY_LEFT,
  ArrowRight: JOY_RIGHT,
  ' ': JOY_FIRE,
  Control: JOY_FIRE,
};

interface Props {
  client: MachineClient | null;
  keyMode: KeyMode;
  label: string;
}

/**
 * The C64 screen, drawn from the frames the worker sends. Focus it to type (keys are held while
 * held, see keymap.ts) or use the joystick.
 */
export function Screen({ client, keyMode, label }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const joy = useRef(0);
  const kbd = useRef<C64Keyboard | null>(null);
  const keyboard = () =>
    (kbd.current ??= new C64Keyboard((down, key) => {
      client?.call({ op: down ? 'keyDown' : 'keyUp', key }).catch(() => {});
    }));

  // a new machine connection starts with no keys held
  useEffect(() => {
    kbd.current = null;
  }, [client]);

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

  const releaseAll = () => {
    setJoy(0);
    kbd.current?.reset();
    client?.call({ op: 'releaseKeys' }).catch(() => {});
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!client) return;
    if (keyMode === 'joystick' && e.key in JOY_KEYS && !e.metaKey) {
      setJoy(joy.current | JOY_KEYS[e.key]!);
      e.preventDefault();
      return;
    }
    if (keyboard().keyDown(e)) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (keyMode === 'joystick' && e.key in JOY_KEYS) {
      setJoy(joy.current & ~JOY_KEYS[e.key]!);
      return;
    }
    if (client && keyboard().keyUp(e)) e.preventDefault();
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
      onBlur={releaseAll}
    />
  );
}
