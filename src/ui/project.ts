// The files the editor shows. In a lesson that is the exercise's one file (the learner's code is
// stored with their progress, src/course/progress.ts).

export interface Project {
  /** File name → text, in tab order. The first file is the entry the assembler starts from. */
  files: Record<string, string>;
  active: string;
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

/** A file name the assembler's .include can use: letters, digits, _ - . / and ending in .asm. */
export function validFileName(name: string, existing: Record<string, string>): string | null {
  const n = name.trim();
  if (!/^[A-Za-z0-9_\-/]+\.asm$/.test(n)) return 'Use letters, digits, _ or -, ending in .asm';
  if (n in existing) return `${n} already exists`;
  return null;
}
