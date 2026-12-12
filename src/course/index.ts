// Lesson format, loader, progress and review queue (T-004, T-007, T-009). Pure TS, no DOM.
// The lesson file format is documented in docs/lesson-format.md.
export * from './lesson';
export { LESSON_FILE, LessonError, parseLesson } from './parse';
export { loadCourse, parseCourse, lessonDirectories } from './content';
export {
  checkExercise,
  checkSolution,
  formatAnswer,
  hintsFor,
  learnerProgramFiles,
  measurePredictions,
  type Measured,
} from './exercise';
export * from './files';
export * from './keys';
export * from './progress';
export {
  ProgressStore,
  memoryStorage,
  PROGRESS_KEY,
  DAMAGED_KEY,
  type KeyValueStorage,
} from './store';
export {
  assembleExercise,
  assembleScratch,
  SCRATCH_ENTRY,
  runCheckRequest,
  type CheckRequest,
  type CheckResponse,
} from './check-service';
export {
  NOTATIONS,
  answerText,
  checkAnswer,
  readNumber,
  type Answer,
  type Notation,
  type Question,
} from './questions';
export {
  AI_EXPORT_LIMITS,
  aiChatExport,
  exerciseExportInput,
  type AiExportInput,
  type AiExportLesson,
  type AiExportMachine,
  type AiExportResults,
  type AiMode,
  type ExerciseExportArgs,
  type TraceEntry,
} from './ai-export';
export * from './review';
export * from './map';
// T-073: project lessons
export * from './project';
export { MILESTONE_FRAMES } from './parse-project';
export { MODULES, LANDMARKS, type CourseModule, type Landmark } from './modules';
