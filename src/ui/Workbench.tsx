import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { assemble } from '../assembler';
import { launchPlan } from '../runtime/launch';
import { useDebugger } from './debugger/useDebugger';
import { machineSummary } from './panes/MachinePane';
import { audioOut, useMachine } from './machine/useMachine';
import { CoursePane } from './panes/CoursePane';
import { EditorPane, type Assembly } from './panes/EditorPane';
import { MachinePane } from './panes/MachinePane';
import { entryFile, useProject, type Project } from './project';
import { Splitter } from './Splitter';

const NO_LINES: readonly number[] = [];

/** Live assembly runs this long after the last keystroke. */
const ASSEMBLE_DELAY_MS = 250;

export function assembleProject(p: Project): Assembly {
  const t0 = performance.now();
  const result = assemble(p.files, entryFile(p));
  return { result, ms: performance.now() - t0 };
}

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
  const { project, setText, select, addFile, removeFile, resetToStarter } = useProject();
  const [assembly, setAssembly] = useState<Assembly>(() => assembleProject(project));
  const [runNote, setRunNote] = useState<string | null>(null);
  const machine = useMachine();
  const { client, phase, status } = machine;
  const debug = useDebugger({
    client,
    ready: phase === 'ready',
    status,
    files: project.files,
    assembly: assembly.result,
    onSelect: select,
    active: project.active,
  });
  const { prepareLaunch } = debug;

  // Assemble as the learner types, for the gutter and the squiggles.
  const files = project.files;
  useEffect(() => {
    const t = setTimeout(() => setAssembly(assembleProject(project)), ASSEMBLE_DELAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);

  const assembleAndRun = useCallback(() => {
    audioOut.unlock(); // a click or Ctrl+Enter is a user gesture: sound may start now
    const a = assembleProject(project);
    setAssembly(a);
    if (!a.result.ok) return setRunNote('fix the errors, then run');
    const plan = launchPlan(a.result);
    if (!plan || !a.result.prg) return setRunNote('nothing to run: the program has no code');
    if (!client || phase !== 'ready') return setRunNote('the C64 is not ready');
    setRunNote(`running with ${plan.command}`);
    prepareLaunch(a.result, project.files);
    client
      .call({ op: 'launch', prg: a.result.prg.slice(), plan })
      .catch((e: Error) => setRunNote(`could not start: ${e.message}`));
  }, [project, client, phase, prepareLaunch]);

  const active = project.active;
  const { editorView, setBreakpoints, breakpoints, codeLines, act } = debug;
  const view = useMemo(() => editorView(active), [editorView, active]);
  const paused = status && !status.running ? status : null;
  const editorDebug = {
    breakpoints: breakpoints[active] ?? NO_LINES,
    onBreakpoints: setBreakpoints,
    codeLines: codeLines.get(active) ?? null,
    view,
    pausedAt: paused ? machineSummary(paused) : null,
    offSource: debug.offSource,
    stale: debug.stale,
    nothingLaunched: !debug.launched,
    onRunToSource: () => act('runToSource'),
    busy: !!status?.debug.goal,
  };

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
      <EditorPane
        project={project}
        assembly={assembly}
        onText={setText}
        onSelect={select}
        onAddFile={addFile}
        onRemoveFile={removeFile}
        onResetToStarter={() => {
          if (window.confirm('Replace your code with the starter code? Your changes are lost.')) {
            resetToStarter();
          }
        }}
        onAssembleRun={assembleAndRun}
        canRun={phase === 'ready'}
        runNote={runNote}
        debug={editorDebug}
      />
      <Splitter
        label="Resize C64 pane"
        onDrag={(dx) => update((w) => ({ ...w, machine: w.machine - dx }))}
        onReset={() => update((w) => ({ ...w, machine: DEFAULT_WIDTHS.machine }))}
      />
      <MachinePane machine={machine} labels={assembly.result.labels} debug={debug} />
    </main>
  );
}
