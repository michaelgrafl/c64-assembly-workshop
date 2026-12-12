import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SCRATCH_ENTRY,
  SCRATCH_FILE,
  SCRATCH_STARTER,
  assembleExercise,
  assembleScratch,
  exerciseFiles,
  exerciseKeys,
  exerciseStepFor,
  filesFor,
  lessonProgress,
  projectReadsSpaceKey,
  readsSpaceKey,
  recordCheckRun,
  scratchCode,
  setFiles,
  setScratch,
  starterFiles,
  updateLesson,
  type ExerciseStep,
  type Lesson,
} from '../course';
import { launchPlan } from '../runtime/launch';
import { checker } from './course/checker';
import { runProjectTests } from './course/projectRun';
import { LessonBoundary } from './course/LessonBoundary';
import { useDebugger } from './debugger/useDebugger';
import { progressStore, useProgress } from './course/progressStore';
import { audioOut, useMachine } from './machine/useMachine';
import { CoursePane, type CheckState } from './panes/CoursePane';
import { ExportPrg } from './export/ExportPrg';
import { prgFileName } from './export/prg';
import { EditorPane, type Assembly } from './panes/EditorPane';
import { MachinePane, machineSummary } from './panes/MachinePane';
import { removeFile, renameFile, type Project } from './project';
import { Splitter } from './Splitter';

const NO_LINES: readonly number[] = [];

/** Live assembly runs this long after the last keystroke. */
const ASSEMBLE_DELAY_MS = 250;

/**
 * `code`: the learner's editable files, entry first (T-071). `step` null: the scratchpad of a lesson
 * with nothing to run, one file.
 */
function assembleCode(
  lesson: Lesson,
  step: ExerciseStep | null,
  code: Record<string, string>,
): Assembly {
  const t0 = performance.now();
  const result = step
    ? assembleExercise(lesson, step, code)
    : assembleScratch(code[SCRATCH_FILE] ?? '', SCRATCH_FILE);
  return { result, ms: performance.now() - t0 };
}

const sameBytes = (a: Uint8Array | null, b: Uint8Array | null) =>
  a === b || (a !== null && b !== null && a.length === b.length && a.every((x, i) => x === b[i]));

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

export function Workbench({ lesson }: { lesson: Lesson | null }) {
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
      {lesson ? (
        // Last resort: the course pane catches its own errors (CoursePane), this catches the rest.
        <LessonBoundary key={lesson.id} what={`Lesson ${lesson.id}`}>
          <LessonPanes lesson={lesson} update={update} />
        </LessonBoundary>
      ) : (
        <section className="pane" aria-label="Course">
          <div className="body">
            <h1>No lessons</h1>
            <p>There are no lessons in content/ yet.</p>
          </div>
        </section>
      )}
    </main>
  );
}

function LessonPanes({
  lesson,
  update,
}: {
  lesson: Lesson;
  update: (next: (w: Widths) => Widths) => void;
}) {
  const progress = useProgress();
  const lp = lessonProgress(progress, lesson);
  // Null in a lesson with nothing to run (quiz only): the editor is a scratchpad, the C64 runs
  // whatever is written there, and nothing is checked.
  const exStep = exerciseStepFor(lesson, lp.step);
  const exercise = exStep ? lesson.exercises[exStep]! : null;
  /** The entry file: the exercise's starter, where the program starts. */
  const file = exercise?.starter ?? SCRATCH_FILE;
  // The learner's editable files (entry first), and every file the editor shows (T-071).
  const code = useMemo(
    () => (exStep ? filesFor(lesson, lp, exStep) : { [SCRATCH_FILE]: scratchCode(lp) }),
    [lesson, lp, exStep],
  );
  const shown = useMemo(
    () => (exStep ? exerciseFiles(lesson, lp, exStep) : null),
    [lesson, lp, exStep],
  );
  const [activeFile, setActiveFile] = useState(file);
  const project: Project = useMemo(() => {
    const files = shown ? Object.fromEntries(shown.map((f) => [f.name, f.text])) : code;
    const readOnly = shown?.filter((f) => f.readOnly).map((f) => f.name) ?? [];
    return { files, active: activeFile in files ? activeFile : file, readOnly };
  }, [shown, code, activeFile, file]);

  const [assembly, setAssembly] = useState<Assembly>(() => assembleCode(lesson, exStep, code));
  const [runNote, setRunNote] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckState>({ checking: false, response: null });
  const checkSeq = useRef(0);
  const machine = useMachine();
  const { client, phase, status } = machine;
  // The debugger acts on the visible machine only (`client`); checks run on their own worker.
  const debug = useDebugger({
    client,
    ready: phase === 'ready',
    status,
    files: project.files,
    assembly: assembly.result,
    onSelect: setActiveFile, // follow the CPU into another file
    active: project.active,
    scope: `${lesson.id}/${exStep}`,
  });
  const { prepareLaunch } = debug;

  // Assemble as the learner types, for the gutter and the squiggles.
  useEffect(() => {
    const t = setTimeout(() => setAssembly(assembleCode(lesson, exStep, code)), ASSEMBLE_DELAY_MS);
    return () => clearTimeout(t);
  }, [lesson, exStep, code]);

  // A different exercise on screen: results of the previous one no longer apply. (State adjusted
  // while rendering, as React recommends, rather than in an effect.)
  const [shownStep, setShownStep] = useState(exStep);
  if (shownStep !== exStep) {
    setShownStep(exStep);
    setCheck({ checking: false, response: null });
    setRunNote(null);
    setAssembly(assembleCode(lesson, exStep, code));
    setActiveFile(file);
  }

  /** Change the learner's files of this exercise, from what is stored at that moment. */
  const editFiles = useCallback(
    (f: (files: Record<string, string>) => Record<string, string>) =>
      progressStore.update((p) =>
        updateLesson(p, lesson, (lp) =>
          exStep
            ? setFiles(lesson, exStep, f(filesFor(lesson, lp, exStep)))(lp)
            : setScratch(f({ [SCRATCH_FILE]: scratchCode(lp) })[SCRATCH_FILE] ?? '')(lp),
        ),
      ),
    [lesson, exStep],
  );

  const onText = useCallback(
    (name: string, text: string) => editFiles((files) => ({ ...files, [name]: text })),
    [editFiles],
  );

  /**
   * Run the exercise's checks (and measure predictions for Run) on the check machine. `record`
   * counts it as an attempt; without it, it only refreshes what is shown (e.g. after a reload).
   */
  const runChecks = useCallback(
    (source: Record<string, string>, record: boolean, launched: Uint8Array | null) => {
      const c = checker();
      if (!c || !exStep) return;
      if (lesson.project) {
        // T-073: a project tests milestone by milestone (ProjectRun).
        runProjectTests({
          checker: c,
          lesson,
          source,
          launched,
          seq: ++checkSeq.current,
          checkSeq,
          setCheck,
          setRunNote,
        });
        return;
      }
      const seq = ++checkSeq.current;
      c.check({ lesson: lesson.id, step: exStep, code: source, measure: exStep === 'run' })
        .then((response) => {
          if (seq !== checkSeq.current) return; // a newer run started meanwhile
          setCheck({ checking: false, response });
          if (record) {
            const passing = response.results.filter((r) => r.status === 'pass').length;
            setRunNote(
              (n) =>
                (n ? n + ' · ' : '') + `${passing} / ${response.results.length} checks passing`,
            );
            progressStore.update((p) =>
              updateLesson(
                p,
                lesson,
                recordCheckRun(lesson, exStep, {
                  passed: response.passed,
                  results: response.results,
                  diagnostics: response.diagnostics.map((d) => d.code),
                }),
              ),
            );
          }
          if (launched && !sameBytes(launched, response.prg)) {
            setRunNote('the checked program differs from the one that ran (please report this)');
          }
        })
        .catch((e: Error) => {
          if (seq !== checkSeq.current) return;
          setCheck({ checking: false, response: null, error: e.message });
        });
    },
    [lesson, exStep],
  );

  // After a reload, locked predictions of a lesson that was already run show the machine's values.
  const remeasured = useRef(false);
  useEffect(() => {
    if (remeasured.current || exStep !== 'run') return;
    const ran = (lp.exercises.run?.attempts ?? 0) > 0;
    const locked = lesson.predictions.some((p) => lp.predictions[p.id]?.locked);
    if (ran && locked) {
      remeasured.current = true;
      runChecks(code, false, null);
    }
  }, [exStep, lp, lesson, code, runChecks]);

  /** Where the program's first instruction is (behind the BASIC stub that RUN starts). */
  const entry = exercise?.run.entry ?? SCRATCH_ENTRY;

  /** Assemble & run; with `pause` (Assemble & step) it stops on the program's first instruction. */
  const launchProgram = useCallback(
    (pause: boolean) => {
      audioOut.unlock(); // a click or Ctrl+Enter is a user gesture: sound may start now
      const a = assembleCode(lesson, exStep, code);
      setAssembly(a);
      const prg = a.result.ok ? a.result.prg : null;
      const plan = prg ? launchPlan(a.result) : null;
      if (!a.result.ok) setRunNote('fix the errors, then run');
      else if (!plan || !prg) setRunNote('nothing to run: the program has no code');
      else if (!client || phase !== 'ready') setRunNote('the C64 is not ready');
      else {
        setRunNote(`running with ${plan.command}`);
        prepareLaunch(a.result, project.files);
        client
          .call({ op: 'launch', prg: prg.slice(), plan, start: { entry, pause } })
          .then((r) => {
            // (The check result may have been appended to the note meanwhile: keep it.)
            const was = `running with ${plan.command}`;
            const now = r.paused
              ? `started with ${plan.command}, paused at its first instruction`
              : `${was}; it pauses at its first instruction`;
            if (pause) setRunNote((n) => (n?.startsWith(was) ? now + n.slice(was.length) : n));
          })
          .catch((e: Error) => setRunNote(`could not start: ${e.message}`));
      }
      if (!exStep) return; // the scratchpad: nothing to check
      // The checks judge every attempt, including one that does not assemble.
      setCheck((s) => ({ ...s, checking: true }));
      runChecks(code, true, plan ? prg : null);
    },
    [lesson, exStep, code, entry, client, phase, runChecks, prepareLaunch, project.files],
  );
  const assembleAndRun = useCallback(() => launchProgram(false), [launchProgram]);
  const assembleAndStep = useCallback(() => launchProgram(true), [launchProgram]);

  const resetToStarter = useCallback(() => {
    const several = exercise && Object.keys(starterFiles(lesson, exercise)).length > 1;
    const question = several
      ? 'Replace your files with the starter files? Your changes are lost, and files you added are deleted.'
      : 'Replace your code with the starter code? Your changes are lost.';
    if (window.confirm(question)) {
      editFiles(() =>
        exercise ? starterFiles(lesson, exercise) : { [SCRATCH_FILE]: SCRATCH_STARTER },
      );
    }
  }, [editFiles, exercise, lesson]);

  const { setBreakpoints: setFileBreakpoints, breakpoints: allBreakpoints } = debug;
  const addFile = useCallback(
    (name: string) => {
      editFiles((files) => ({ ...files, [name]: `; ${name}\n` }));
      setActiveFile(name);
    },
    [editFiles],
  );
  const removeFileNamed = useCallback(
    (name: string) => {
      editFiles((files) => removeFile(files, name));
      setFileBreakpoints(name, []);
    },
    [editFiles, setFileBreakpoints],
  );
  const renameFileNamed = useCallback(
    (from: string, to: string) => {
      editFiles((files) => renameFile(files, from, to));
      // Breakpoints go with the file.
      setFileBreakpoints(to, [...(allBreakpoints[from] ?? [])]);
      setFileBreakpoints(from, []);
      setActiveFile(to);
    },
    [editFiles, setFileBreakpoints, allBreakpoints],
  );

  // T-066: the exercise may switch the C64 pane's keys to the joystick.
  const machineKeys = useMemo(
    () => ({
      scope: `${lesson.id}/${exStep ?? 'scratch'}`,
      mode: exerciseKeys(exercise),
      spaceIsKey: lesson.project // T-116: the milestones' runs decide for a project
        ? projectReadsSpaceKey(lesson.project)
        : readsSpaceKey(exercise),
    }),
    [lesson.id, exStep, exercise, lesson.project],
  );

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
    returned: !!status?.program?.returned,
    onRunToSource: () => act('runToSource'),
    busy: !!status?.debug.goal,
  };

  return (
    <>
      <CoursePane lesson={lesson} progress={lp} check={check} trace={debug.aiTrace} />
      <Splitter
        label="Resize course pane"
        onDrag={(dx) => update((w) => ({ ...w, course: w.course + dx }))}
        onReset={() => update((w) => ({ ...w, course: DEFAULT_WIDTHS.course }))}
      />
      <EditorPane
        key={exStep ?? 'scratch'}
        project={project}
        assembly={assembly}
        onText={onText}
        onSelect={setActiveFile}
        onAddFile={addFile}
        onRemoveFile={removeFileNamed}
        onRenameFile={renameFileNamed}
        canAddFiles={exStep !== null}
        onResetToStarter={resetToStarter}
        onAssembleRun={assembleAndRun}
        onAssembleStep={assembleAndStep}
        canRun={phase === 'ready'}
        runNote={runNote}
        debug={editorDebug}
      />
      <Splitter
        label="Resize C64 pane"
        onDrag={(dx) => update((w) => ({ ...w, machine: w.machine - dx }))}
        onReset={() => update((w) => ({ ...w, machine: DEFAULT_WIDTHS.machine }))}
      />
      <MachinePane
        machine={machine}
        labels={assembly.result.labels}
        debug={debug}
        keys={machineKeys}
      />
      <ExportPrg result={assembly.result} name={lesson.project?.export ?? prgFileName(lesson)} />
    </>
  );
}
