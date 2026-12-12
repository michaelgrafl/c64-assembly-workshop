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
