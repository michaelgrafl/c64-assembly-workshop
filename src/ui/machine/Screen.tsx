import { useEffect, useRef, type KeyboardEvent } from 'react';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../emulator';
import type { FrameImage, MachineClient } from '../../runtime/client';
import { joystickKey, type KeyMode } from './keyMode';
import { C64Keyboard } from './keymap';

export type { KeyMode };
/**
 * Which picture to show while paused (T-022): `now` is drawn from memory as it is now, `beam` is
 * what the VIC-II has really drawn so far (this frame above the raster line, the last one below).
 * While running both are the same.
 */
export type ScreenView = 'now' | 'beam';

interface Props {
  client: MachineClient | null;
  keyMode: KeyMode;
  /** The program reads the SPACE key: in joystick mode SPACE stays a key, Ctrl is fire (T-066). */
  spaceIsKey?: boolean;
  label: string;
  view?: ScreenView;
}

/**
 * The C64 screen, drawn from the frames the worker sends. Focus it to type (keys are held while
 * held, see keymap.ts) or use the joysticks (keyMode.ts). Keys reach the C64 only while it has
 * focus: typing in the editor never does.
 */
export function Screen({ client, keyMode, spaceIsKey = false, label, view = 'now' }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef(view);
  const redraw = useRef<(() => void) | null>(null);
  /** The joystick masks sent, port 1 and port 2. */
  const joy = useRef<Record<1 | 2, number>>({ 1: 0, 2: 0 });
  const kbd = useRef<C64Keyboard | null>(null);
  /** A key event went to the C64 since the last releaseKeys. */
  const keysSent = useRef(false);
  const keyboard = () =>
    (kbd.current ??= new C64Keyboard((down, key) => {
      keysSent.current = true;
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
    let pending: FrameImage | null = null;
    let raf = 0;
    const draw = () => {
      raf = 0;
      if (!pending) return;
      const rgba = viewRef.current === 'beam' && pending.beam ? pending.beam : pending.rgba;
      ctx.putImageData(
        new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, pending.width, pending.height),
        0,
        0,
      );
    };
    const show = (f: FrameImage) => {
      pending = f;
      if (!raf) raf = requestAnimationFrame(draw);
    };
    redraw.current = () => {
      if (pending && !raf) raf = requestAnimationFrame(draw);
    };
    if (client.lastFrame) show(client.lastFrame);
    const off = client.onFrame(show);
    return () => {
      off();
      redraw.current = null;
      if (raf) cancelAnimationFrame(raf);
    };
  }, [client]);

  useEffect(() => {
    viewRef.current = view;
    redraw.current?.();
  }, [view]);

  const setJoy = (port: 1 | 2, mask: number) => {
    if (mask === joy.current[port]) return;
    joy.current[port] = mask;
    void client?.call({ op: 'setJoystick', port, mask });
  };

  const releaseAll = () => {
    setJoy(1, 0);
    setJoy(2, 0);
    kbd.current?.reset();
    // Only when keys went to the C64: keyboard commands end the debugger's step-back history, so
    // clicking Step (which blurs the screen) must not send one needlessly.
    if (!keysSent.current) return;
    keysSent.current = false;
    client?.call({ op: 'releaseKeys' }).catch(() => {});
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!client) return;
    const j = joystickKey(keyMode, e, spaceIsKey);
    if (j) {
      setJoy(j.port, joy.current[j.port] | j.bit);
      e.preventDefault();
      return;
    }
    if (keyboard().keyDown(e)) e.preventDefault();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    const j = joystickKey(keyMode, { key: e.key, code: e.code, metaKey: false }, spaceIsKey);
    if (j) {
      setJoy(j.port, joy.current[j.port] & ~j.bit);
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
