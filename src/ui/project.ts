// The files the editor shows: in a lesson, the exercise's files (T-071, ADR-0019); the learner's
// are stored with their progress (src/course/progress.ts).
import { FILE_NAME_RULE, isFileName, withoutFile } from '../course';

export interface Project {
  /** File name → text, in tab order. The first file is the entry the assembler starts from. */
  files: Record<string, string>;
  active: string;
  /** Provided files the learner can read but not change, rename or delete. */
  readOnly?: readonly string[];
}

/** The lesson 2.3 program from design/mockups/1-lesson.html (used in tests). */
export const STARTER: Project = {
  files: {
    'row.asm': `; 2.3  Fill the top row of the screen
        * = $0810

start:  ldx #$00        ; X = column counter
loop:   lda #$51        ; screen code for a ball
        sta $0400,x     ; store at $0400 + X
        inx             ; next column
        cpx #40         ; done 40 yet?
        bne loop        ; no: go round again
        rts             ; yes: back to BASIC
`,
  },
  active: 'row.asm',
};

export function entryFile(p: Project): string {
  return Object.keys(p.files)[0]!;
}

/** Why `name` cannot be a new file's name (the assembler's `.include` must be able to use it), or null. */
export function validFileName(name: string, existing: Record<string, string>): string | null {
  const n = name.trim();
  if (!isFileName(n)) return FILE_NAME_RULE[0]!.toUpperCase() + FILE_NAME_RULE.slice(1);
  if (n in existing) return `${n} already exists`;
  return null;
}

/** `files` with `from` renamed to `to`, in the same place in the tab order. */
export function renameFile(
  files: Record<string, string>,
  from: string,
  to: string,
): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([k, v]) => [k === from ? to : k, v]));
}

/** `files` without `name`. */
export const removeFile = withoutFile;
