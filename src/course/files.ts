// An exercise's files (T-071, ADR-0019): the entry file (the starter), more files the learner edits,
// and provided read-only ones. What the learner has is stored in progress (progress.ts); this is how
// those files become the assembler's input.
import type { Exercise, Lesson } from './lesson';

/** A file of the learner's set, as the editor shows it. */
export interface ExerciseFile {
  name: string;
  text: string;
  /** A provided library file: shown, assembled, never changed or stored. */
  readOnly: boolean;
}

/** Letters, digits, `_` `-` `/`, ending in `.asm`: a name `.include "…"` can use. */
const FILE_NAME = /^[A-Za-z0-9_\-/]+\.asm$/;
export const FILE_NAME_RULE = 'use letters, digits, _, - or /, ending in .asm';

export function isFileName(name: string): boolean {
  return FILE_NAME.test(name) && !name.startsWith('/') && !name.includes('//');
}

/** The exercise's editable starter files, entry first, as the lesson gives them. */
export function starterFiles(lesson: Lesson, e: Exercise): Record<string, string> {
  const out: Record<string, string> = { [e.starter]: lesson.files[e.starter] ?? '' };
  for (const f of e.files ?? []) out[f] = lesson.files[f] ?? '';
  return out;
}

/** The provided read-only files, in tab order. */
export function libraryFiles(lesson: Lesson, e: Exercise): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of e.library ?? []) out[f] = lesson.files[f] ?? '';
  return out;
}

/**
 * The learner's editable files from what a caller has: the entry file's text alone (the other
 * starter files as the lesson gives them), or every editable file with the entry under the
 * starter's name. The result has the entry first.
 */
export function editableFiles(
  lesson: Lesson,
  e: Exercise,
  code: string | Record<string, string>,
): Record<string, string> {
  if (typeof code === 'string') return { ...starterFiles(lesson, e), [e.starter]: code };
  const { [e.starter]: entry, ...rest } = code;
  return { [e.starter]: entry ?? lesson.files[e.starter] ?? '', ...rest };
}

/**
 * What the assembler sees: the lesson's `.asm` files without the exercise's editable starter files
 * (so one the learner deleted is gone), with the learner's files on top. Library files and every
 * other lesson file stay available to `.include`.
 */
export function programFiles(
  lesson: Lesson,
  e: Exercise,
  editable: Record<string, string>,
): Record<string, string> {
  const base = { ...lesson.files };
  for (const f of e.files ?? []) delete base[f];
  return { ...base, ...editable, ...libraryFiles(lesson, e) };
}

/**
 * The reference solution's version of the learner's other files (not the entry, whose reference
 * is `e.solution`), by the learner's file names: the starter's other files, replaced or added by
 * `solutionFiles`.
 */
export function solutionOthers(lesson: Lesson, e: Exercise): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of e.files ?? []) out[f] = lesson.files[f] ?? '';
  for (const [name, f] of Object.entries(e.solutionFiles ?? {})) out[name] = lesson.files[f] ?? '';
  return out;
}

/**
 * The assembler's input for the reference solution, whose entry is the lesson file `e.solution`:
 * the lesson's files with the other files replaced by the solution's.
 */
export function solutionProgramFiles(lesson: Lesson, e: Exercise): Record<string, string> {
  return { ...lesson.files, ...solutionOthers(lesson, e), ...libraryFiles(lesson, e) };
}

/** `files` without `name`, in the same order. */
export function withoutFile(files: Record<string, string>, name: string): Record<string, string> {
  return Object.fromEntries(Object.entries(files).filter(([k]) => k !== name));
}
