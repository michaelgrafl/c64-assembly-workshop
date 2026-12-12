// T-066: what the learner's keys do in the C64 pane while an exercise is open (the exercise key
// `keys`, docs/lesson-format.md "What the keys do"). Kept apart from parse.ts so the format's one
// addition stays in one place.
import { Issues, join, oneOf } from '../checks';
import type { Exercise, Project } from './lesson';

/**
 * `keyboard`: the keys type on the C64. `joystick`: arrows and fire move joystick 2 (port 2,
 * `$DC00`), the other keys type. `two-joysticks`: also W A S D and fire move joystick 1 (port 1,
 * `$DC01`, shared with the keyboard matrix).
 */
export const KEY_MODES = ['keyboard', 'joystick', 'two-joysticks'] as const;
export type KeyMode = (typeof KEY_MODES)[number];

export const isKeyMode = (v: unknown): v is KeyMode =>
  typeof v === 'string' && (KEY_MODES as readonly string[]).includes(v);

/** The exercise key `keys`, if present: `{ keys: joystick }`. */
export function parseExerciseKeys(
  r: Record<string, unknown>,
  path: string,
  issues: Issues,
): Pick<Exercise, 'keys'> {
  if (r.keys === undefined) return {};
  const keys = oneOf(r.keys, join(path, 'keys'), issues, KEY_MODES);
  return keys ? { keys } : {};
}

/** What the C64 pane's keys do when the exercise opens: its `keys`, the keyboard if it has none. */
export const exerciseKeys = (e: Exercise | null): KeyMode => e?.keys ?? 'keyboard';

/**
 * The exercise's program reads the SPACE key (one of its scripted runs holds it): then SPACE stays
 * a key in joystick mode and only Ctrl is fire.
 */
export const readsSpaceKey = (e: Exercise | null): boolean =>
  !!e?.runs?.some((run) => run.input.some((hold) => hold.keys.includes('SPACE')));

/**
 * T-116: the project's programs read the SPACE key (a scripted run of one of its milestones holds
 * it). A project has one `keys` for all milestones, so one milestone that reads SPACE decides.
 */
export const projectReadsSpaceKey = (p: Project | undefined): boolean =>
  !!p?.milestones.some((m) => readsSpaceKey(m.exercise));
