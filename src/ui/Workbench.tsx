import { useCallback, useEffect, useRef, useState } from 'react';
import { CoursePane } from './panes/CoursePane';
import { EditorPane } from './panes/EditorPane';
import { MachinePane } from './panes/MachinePane';
import { Splitter } from './Splitter';

/** Default widths of the outer panes, from the mockups (1440 px wide: 410 | 1fr | 496). */
export const DEFAULT_WIDTHS = { course: 410, machine: 496 } as const;
export const MIN_PANE_WIDTH = 260;
const MIN_EDITOR_WIDTH = 320;
const STORAGE_KEY = 'workbench.paneWidths';

type Widths = { course: number; machine: number };

function loadWidths(): Widths {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const w = JSON.parse(raw) as Partial<Widths>;
      if (typeof w.course === 'number' && typeof w.machine === 'number') {
        return { course: w.course, machine: w.machine };
      }
    }
  } catch {
    // Storage unavailable or corrupt: fall back to the defaults.
  }
  return { ...DEFAULT_WIDTHS };
}

/** Keeps both outer panes at least MIN_PANE_WIDTH and the editor at least MIN_EDITOR_WIDTH. */
export function clampWidths(w: Widths, total: number): Widths {
  const max = (other: number) => Math.max(MIN_PANE_WIDTH, total - other - MIN_EDITOR_WIDTH);
  const course = Math.round(Math.min(Math.max(w.course, MIN_PANE_WIDTH), max(w.machine)));
  const machine = Math.round(Math.min(Math.max(w.machine, MIN_PANE_WIDTH), max(course)));
  return { course, machine };
}

export function Workbench() {
  const mainRef = useRef<HTMLElement>(null);
  const [widths, setWidths] = useState<Widths>(loadWidths);

  const update = useCallback((next: (w: Widths) => Widths) => {
    setWidths((w) => clampWidths(next(w), mainRef.current?.clientWidth || Infinity));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widths));
    } catch {
      // Not persisting the layout is fine.
    }
  }, [widths]);

  useEffect(() => {
    const onResize = () => update((w) => w);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [update]);

  return (
    <main
      ref={mainRef}
      className="main"
      style={{ gridTemplateColumns: `${widths.course}px 0 minmax(0, 1fr) 0 ${widths.machine}px` }}
    >
      <CoursePane />
      <Splitter
        label="Resize course pane"
        onDrag={(dx) => update((w) => ({ ...w, course: w.course + dx }))}
        onReset={() => update((w) => ({ ...w, course: DEFAULT_WIDTHS.course }))}
      />
      <EditorPane />
      <Splitter
        label="Resize C64 pane"
        onDrag={(dx) => update((w) => ({ ...w, machine: w.machine - dx }))}
        onReset={() => update((w) => ({ ...w, machine: DEFAULT_WIDTHS.machine }))}
      />
      <MachinePane />
    </main>
  );
}
