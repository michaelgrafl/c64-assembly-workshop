// T-066: what the learner's keys do while the C64 screen has focus (the Keys menu of the C64 pane).
// An exercise sets it when it opens (its `keys`, docs/lesson-format.md); a change the learner makes
// is remembered for that exercise.
import { useState } from 'react';
import { JOY_DOWN, JOY_FIRE, JOY_LEFT, JOY_RIGHT, JOY_UP } from '../../emulator';
import { isKeyMode, type KeyMode } from '../../course';

export type { KeyMode };

export const KEY_CHOICES_STORAGE = 'machine.keys';

/** The learner's choices that differ from their exercise's, by scope ("5.1/run"). */
function loadChoices(): Record<string, KeyMode> {
  try {
    const raw = localStorage.getItem(KEY_CHOICES_STORAGE);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      return Object.fromEntries(Object.entries(parsed).filter(([, v]) => isKeyMode(v)));
    }
  } catch {
    // Storage unavailable or damaged: every exercise opens with its own setting.
  }
  return {};
}

export function loadKeyChoice(scope: string): KeyMode | null {
  return loadChoices()[scope] ?? null;
}

/** Remember `mode` for `scope`; a choice equal to the exercise's own setting is forgotten. */
export function saveKeyChoice(scope: string, mode: KeyMode, exerciseMode: KeyMode): void {
  const choices = loadChoices();
  if (mode === exerciseMode) delete choices[scope];
  else choices[scope] = mode;
  try {
    localStorage.setItem(KEY_CHOICES_STORAGE, JSON.stringify(choices));
  } catch {
    // Not remembering it is fine.
  }
}

/**
 * The Keys menu's value for the exercise `scope`: the learner's remembered choice, else the
 * exercise's own setting. A different exercise starts again from its own.
 */
export function useKeyMode(scope: string, exerciseMode: KeyMode): [KeyMode, (m: KeyMode) => void] {
  const initial = () => loadKeyChoice(scope) ?? exerciseMode;
  const [state, setState] = useState(() => ({ scope, exerciseMode, mode: initial() }));
  let mode = state.mode;
  if (state.scope !== scope || state.exerciseMode !== exerciseMode) {
    // (State adjusted while rendering, as React recommends, rather than in an effect.)
    mode = initial();
    setState({ scope, exerciseMode, mode });
  }
  const choose = (m: KeyMode) => {
    saveKeyChoice(scope, m, exerciseMode);
    setState({ scope, exerciseMode, mode: m });
  };
  return [mode, choose];
}

/** A key that moves a joystick: which port, which JOY_* bit. */
export interface JoystickKey {
  port: 1 | 2;
  bit: number;
}

const ARROWS: Record<string, number> = {
  ArrowUp: JOY_UP,
  ArrowDown: JOY_DOWN,
  ArrowLeft: JOY_LEFT,
  ArrowRight: JOY_RIGHT,
};
/** Joystick 1 by key position (`KeyboardEvent.code`), so it is the same on every layout. */
const WASD: Record<string, number> = {
  KeyW: JOY_UP,
  KeyS: JOY_DOWN,
  KeyA: JOY_LEFT,
  KeyD: JOY_RIGHT,
  ShiftLeft: JOY_FIRE,
};

/**
 * The joystick a key moves in `mode`, or null when it goes to the C64 keyboard.
 *
 * - `joystick`: arrows, and SPACE or Ctrl for fire move joystick 2. When the program reads the
 *   SPACE key (`spaceIsKey`), SPACE stays a key and only Ctrl is fire.
 * - `two-joysticks`: W A S D and left Shift move joystick 1, arrows and right Shift joystick 2.
 *   No Ctrl here: Ctrl with W would close the browser tab, and browsers do not let a page stop it.
 */
export function joystickKey(
  mode: KeyMode,
  e: { key: string; code: string; metaKey: boolean },
  spaceIsKey: boolean,
): JoystickKey | null {
  if (mode === 'keyboard' || e.metaKey) return null;
  const arrow = ARROWS[e.key];
  if (arrow) return { port: 2, bit: arrow };
  if (mode === 'joystick') {
    if (e.key === 'Control' || (e.key === ' ' && !spaceIsKey)) return { port: 2, bit: JOY_FIRE };
    return null;
  }
  if (e.code === 'ShiftRight') return { port: 2, bit: JOY_FIRE };
  const wasd = WASD[e.code];
  return wasd ? { port: 1, bit: wasd } : null;
}

/** The Keys menu's entries. */
export function keyModeOptions(spaceIsKey: boolean): { mode: KeyMode; label: string }[] {
  return [
    { mode: 'keyboard', label: 'C64 keyboard' },
    { mode: 'joystick', label: `Joystick 2 (arrows, ${spaceIsKey ? 'Ctrl' : 'space'})` },
    { mode: 'two-joysticks', label: 'Joysticks 1 and 2 (WASD, arrows)' },
  ];
}

/** The Keys menu's text for `mode`. */
export const keyModeLabel = (mode: KeyMode, spaceIsKey: boolean): string =>
  keyModeOptions(spaceIsKey).find((o) => o.mode === mode)!.label;

/**
 * One line under the screen in a joystick mode: which keys move what, and how to get the keyboard
 * back. Empty for the keyboard.
 */
export function keyModeNote(mode: KeyMode, spaceIsKey: boolean): string {
  const back = 'Keys menu: C64 keyboard to type with every key.';
  if (mode === 'joystick') {
    const fire = spaceIsKey ? 'Ctrl' : 'space';
    return `Joystick 2: arrows, ${fire} for fire. Other keys type. ${back}`;
  }
  if (mode === 'two-joysticks') {
    return (
      'Joystick 2: arrows, right Shift for fire. Joystick 1: W A S D, left Shift for fire; ' +
      `the C64 reads joystick 1 as keys too (it shares $DC01 with the keyboard). ${back}`
    );
  }
  return '';
}
