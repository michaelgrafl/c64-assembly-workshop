// Check engine: runs a lesson's checks against a `Machine` (T-004). Pure TS, no DOM.
// Check kinds and the run procedure are documented in docs/lesson-format.md.
export {
  ASSEMBLES_CHECK,
  CHECK_KINDS,
  DEFAULT_RUN,
  FLAG_BITS,
  FLAG_NAMES,
  MAX_FRAMES,
  REGISTERS,
  defaultMask,
  parseCheck,
  parseChecks,
  parseRange,
  parseRunOptions,
  type CheckBody,
  type CheckKind,
  type CheckSpec,
  type Condition,
  type Flag,
  type Range,
  type Register,
  type RunOptions,
} from './spec';
// T-070: scripted runs and checks at a frame
export {
  JOYSTICK_BITS,
  TIMING_KEYS,
  parseFrameSpan,
  parseRuns,
  type ChangeCondition,
  type FrameSpan,
  type InputHold,
  type JoystickDirection,
  type ScriptedRun,
  type Timing,
} from './spec';
export {
  describeCheck,
  describePc,
  evaluateCondition,
  runChecks,
  type CheckReport,
  type CheckResult,
  type CheckStatus,
} from './evaluate';
export {
  ProgramRunner,
  bootToReady,
  type Outcome,
  type RunHooks,
  type RunRecord,
  type State,
} from './runner';
export { STUB_FILE, assembleProgram, emitsAt } from './program';
export {
  COLOUR_NAMES,
  colourText,
  describeAddress,
  groupDigits,
  hex2,
  hex4,
  parseNumber,
  plural,
  rangeText,
  screenCodeText,
} from './format';
export {
  Issues,
  describe,
  int,
  isRecord,
  join,
  list,
  oneOf,
  record,
  str,
  bool,
  suggest,
} from './schema';
// T-083: sprite checks
export {
  SPRITE_KEYS,
  type SpriteCondition,
  type SpriteMovesCondition,
  type ValueSpan,
} from './spec';
export { spriteState, type SpriteState } from './evaluate';
// T-085: picture checks
export { PICTURE_LINES, WINDOW_LINES, type PictureCondition } from './spec';
export { WINDOW_LEFT, pictureLine } from './evaluate';
// T-087: sid checks
export { SID_KEYS, SID_WAVEFORMS, type SidCondition, type SidWaveform } from './spec';
export { sidVoice } from './evaluate';
