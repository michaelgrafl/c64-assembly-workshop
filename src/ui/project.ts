// The learner's source files, kept in localStorage. Lessons (T-007) will supply their own starters.
import { useCallback, useEffect, useState } from 'react';

export interface Project {
  /** File name → text, in tab order. The first file is the entry the assembler starts from. */
  files: Record<string, string>;
  active: string;
}

/** The lesson 2.3 program from design/mockups/1-lesson.html. */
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

const STORAGE_KEY = 'workbench.project';

export function entryFile(p: Project): string {
  return Object.keys(p.files)[0]!;
}

function load(): Project {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Project>;
      if (
        p.files &&
        typeof p.files === 'object' &&
        Object.keys(p.files).length > 0 &&
        Object.values(p.files).every((t) => typeof t === 'string')
      ) {
        const active =
          typeof p.active === 'string' && p.active in p.files ? p.active : Object.keys(p.files)[0]!;
        return { files: p.files, active };
      }
    }
  } catch {
    // Unavailable or corrupt storage: start from the starter.
  }
  return STARTER;
}

/** A file name the assembler's .include can use: letters, digits, _ - . / and ending in .asm. */
export function validFileName(name: string, existing: Record<string, string>): string | null {
  const n = name.trim();
  if (!/^[A-Za-z0-9_\-/]+\.asm$/.test(n)) return 'Use letters, digits, _ or -, ending in .asm';
  if (n in existing) return `${n} already exists`;
  return null;
}

export function useProject() {
  const [project, setProject] = useState<Project>(load);
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(project));
    } catch {
      // Not persisting is fine.
    }
  }, [project]);

  const setText = useCallback(
    (file: string, text: string) =>
      setProject((p) =>
        p.files[file] === text ? p : { ...p, files: { ...p.files, [file]: text } },
      ),
    [],
  );
  const select = useCallback((file: string) => setProject((p) => ({ ...p, active: file })), []);
  const addFile = useCallback(
    (file: string) =>
      setProject((p) => ({ files: { ...p.files, [file]: `; ${file}\n` }, active: file })),
    [],
  );
  const removeFile = useCallback(
    (file: string) =>
      setProject((p) => {
        if (file === entryFile(p)) return p;
        const files = { ...p.files };
        delete files[file];
        return { files, active: p.active === file ? entryFile(p) : p.active };
      }),
    [],
  );
  const resetToStarter = useCallback(() => setProject(STARTER), []);
  return { project, setText, select, addFile, removeFile, resetToStarter };
}
