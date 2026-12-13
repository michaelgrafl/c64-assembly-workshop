// The course pane: the lesson text step by step, quiz questions, predictions, checks, hints and
// notes (T-007, T-021).
import { useCallback, useRef, useState } from 'react';
import {
  STEP_TITLES,
  canComplete,
  filesFor,
  exerciseProgress,
  exerciseStepFor,
  goToStep,
  completeStep,
  isExerciseStep,
  lessonComplete,
  nextStep,
  quizFor,
  quizSettled,
  setNotes,
  updateLesson,
  type CheckResponse,
  type Lesson,
  type LessonProgress,
  type LessonUpdate,
  type TraceEntry,
} from '../../course';
import { CheckList } from '../course/CheckList';
import { CopyForAi } from '../course/CopyForAi';
import { HintLadder, SolutionPanel } from '../course/Hints';
import { LessonBoundary } from '../course/LessonBoundary';
import { Markdown } from '../course/Markdown';
import { Predictions } from '../course/Predictions';
import { ProjectBrief, ProjectHints } from '../course/ProjectView';
import { Quiz } from '../course/Quiz';
import { courseLessons, progressStore, useProgress } from '../course/progressStore';
import { ReferenceTab } from '../reference/ReferenceTab';
import { routeHref } from '../useHashRoute';

export interface CheckState {
  /** A check run is under way on the check machine. */
  checking: boolean;
  /** The latest check run of the exercise on screen, this session. */
  response: CheckResponse | null;
  error?: string;
  /**
   * T-073: in a project, this session's latest results per milestone id, and the milestone whose
   * tests are running now (null when none).
   */
  project?: { responses: Record<string, CheckResponse>; testing: string | null };
}

interface Props {
  lesson: Lesson;
  progress: LessonProgress;
  check: CheckState;
  /** The debugger's recent trace of the program in the C64, for "Copy for AI chat" (T-019). */
  trace?: readonly TraceEntry[] | null;
}

const TABS = ['Lesson', 'Hints', 'Reference', 'Notes'] as const;
type Tab = (typeof TABS)[number];
/** T-073: a project's tabs; its Brief takes the place of the Lesson tab. */
const PROJECT_TABS: Record<Tab, string> = {
  Lesson: 'Brief',
  Hints: 'Hints',
  Reference: 'Reference',
  Notes: 'Notes',
};

export function CoursePane({ lesson, progress: lp, check, trace }: Props) {
  const [tab, setTab] = useState<Tab>('Lesson');
  // T-115: the milestone a project's Hints tab shows; null: the current one.
  const [hintsMilestone, setHintsMilestone] = useState<string | null>(null);
  // T-078: the Reference tab's search and the instructions opened in it, kept while other tabs show.
  const [refQuery, setRefQuery] = useState('');
  const [refOpen, setRefOpen] = useState<string[]>([]);
  const body = useRef<HTMLDivElement>(null);
  const progress = useProgress();
  const project = !!lesson.project;
  const act = (f: LessonUpdate) => progressStore.update((p) => updateLesson(p, lesson, f));
  /** An instruction name or address clicked in the lesson text: show its Reference entry. */
  const openRef = useCallback((ref: string) => {
    setRefQuery(ref);
    setRefOpen([]);
    setTab('Reference');
    body.current?.scrollTo?.({ top: 0 });
  }, []);
  return (
    <section className="pane" aria-label="Course">
      <div className="tabs" role="tablist" aria-label="Course">
        {TABS.map((t) => (
          <span key={t} className={t === tab ? 'on' : undefined}>
            <button
              type="button"
              role="tab"
              className="tabbtn"
              aria-selected={t === tab}
              onClick={() => {
                setTab(t);
                setHintsMilestone(null);
              }}
            >
              {project ? PROJECT_TABS[t] : t}
            </button>
          </span>
        ))}
      </div>
      <div className="body course" ref={body}>
        {!project && <StepBar lesson={lesson} lp={lp} onGo={(s) => act(goToStep(lesson, s))} />}
        {/* A lesson the UI cannot display shows a message here instead of breaking the app. */}
        <LessonBoundary
          key={`${lesson.id}/${lp.step}/${tab}`}
          what={`Lesson ${lesson.id}, ${tab === 'Lesson' ? (project ? 'Brief' : STEP_TITLES[lp.step]) : tab}`}
        >
          {project && tab === 'Lesson' && (
            <ProjectBrief
              lesson={lesson}
              lp={lp}
              check={check}
              act={act}
              onHints={(milestone) => {
                setHintsMilestone(milestone ?? null);
                setTab('Hints');
              }}
            />
          )}
          {project && tab === 'Hints' && (
            <ProjectHints
              lesson={lesson}
              lp={lp}
              check={check}
              act={act}
              trace={trace}
              milestone={hintsMilestone}
              onMilestone={setHintsMilestone}
            />
          )}
          {!project && tab === 'Lesson' && (
            <LessonTab
              lesson={lesson}
              lp={lp}
              check={check}
              act={act}
              onHints={() => setTab('Hints')}
              onRef={openRef}
            />
          )}
          {tab === 'Reference' && (
            <ReferenceTab
              lessons={courseLessons().lessons}
              progress={progress}
              current={lesson.id}
              query={refQuery}
              onQuery={setRefQuery}
              open={refOpen}
              onToggle={(m) =>
                setRefOpen((o) => (o.includes(m) ? o.filter((x) => x !== m) : [...o, m]))
              }
            />
          )}
          {!project && tab === 'Hints' && (
            <HintsTab lesson={lesson} lp={lp} check={check} act={act} trace={trace} />
          )}
        </LessonBoundary>
        {tab === 'Notes' && (
          <>
            <h1>Notes · {lesson.id}</h1>
            <p className="dim">Your own notes for this lesson. They are saved as you type.</p>
            <textarea
              className="notes"
              aria-label="Notes"
              value={lp.notes}
              onChange={(e) => act(setNotes(e.target.value))}
              placeholder="What surprised you? What do you want to remember?"
            />
          </>
        )}
      </div>
    </section>
  );
}

function HintsTab({
  lesson,
  lp,
  check,
  act,
  trace,
}: {
  lesson: Lesson;
  lp: LessonProgress;
  check: CheckState;
  act: (f: LessonUpdate) => void;
  trace?: readonly TraceEntry[] | null;
}) {
  const exStep = exerciseStepFor(lesson, lp.step);
  if (!exStep) {
    return (
      <>
        <h1>Hints</h1>
        <p className="dim">
          This lesson has nothing to run, so it has no hints. Each question shows its explanation
          once you answer it, and after a wrong try you can have the answer shown.
        </p>
        {/* No "Copy for AI chat" here (T-008): it describes a stuck exercise, and the scratchpad is
            not one. It appears in every lesson with something to run. */}
        <p className="dim">
          “Copy for AI chat” helps with a program that does not do what it should, so it appears in
          the lessons where you write one.
        </p>
      </>
    );
  }
  const exercise = lesson.exercises[exStep]!;
  const ep = exerciseProgress(lp, exStep);
  const response = check.response?.step === exStep ? check.response : null;
  const results = response?.results ?? ep.results ?? null;
  const codes = response ? response.diagnostics.map((d) => d.code) : (ep.diagnostics ?? []);
  return (
    <>
      <h1>Hints · {STEP_TITLES[exStep]}</h1>
      <p className="dim">
        Hints are written for this exercise. The ones about a check that fails, or an assembler
        message you got, come first. Each one gives a little more away.
      </p>
      <HintLadder
        exercise={exercise}
        step={exStep}
        ep={ep}
        results={results ?? []}
        codes={codes}
        act={act}
      />
      <SolutionPanel lesson={lesson} step={exStep} ep={ep} act={act} />
      <h2>Ask elsewhere</h2>
      <CopyForAi
        lesson={lesson}
        step={exStep}
        code={filesFor(lesson, lp, exStep)}
        ep={ep}
        response={response}
        trace={trace}
      />
    </>
  );
}

function StepBar({
  lesson,
  lp,
  onGo,
}: {
  lesson: Lesson;
  lp: LessonProgress;
  onGo: (step: LessonProgress['step']) => void;
}) {
  return (
    <nav className="steps" aria-label="Lesson steps">
      {lesson.sections.map(({ step }) => (
        <button
          key={step}
          type="button"
          className={step === lp.step ? 'on' : lp.done.includes(step) ? 'done' : undefined}
          aria-current={step === lp.step ? 'step' : undefined}
          onClick={() => onGo(step)}
        >
          {STEP_TITLES[step]}
        </button>
      ))}
    </nav>
  );
}

function LessonTab({
  lesson,
  lp,
  check,
  act,
  onHints,
  onRef,
}: {
  lesson: Lesson;
  lp: LessonProgress;
  check: CheckState;
  act: (f: LessonUpdate) => void;
  onHints: () => void;
  onRef: (ref: string) => void;
}) {
  const step = lp.step;
  const section = lesson.sections.find((s) => s.step === step);
  const exStep = exerciseStepFor(lesson, step);
  const ep = exStep ? exerciseProgress(lp, exStep) : null;
  const response = exStep && check.response?.step === exStep ? check.response : null;
  const results = response?.results ?? ep?.results ?? null;
  const codes = response ? response.diagnostics.map((d) => d.code) : (ep?.diagnostics ?? []);
  const questions = quizFor(lesson, step);
  const quizOpen = questions.some((q) => !quizSettled(lp, q.id));
  const showPredictions = (step === 'predict' || step === 'run') && lesson.predictions.length > 0;
  const next = nextStep(lesson, step);
  const done = canComplete(lesson, lp, step);

  return (
    <>
      <h1>{lesson.title}</h1>
      <div className="steptitle">{STEP_TITLES[step]}</div>
      {section && <Markdown text={section.markdown} onRef={onRef} />}
      {questions.length > 0 && <Quiz lesson={lesson} questions={questions} lp={lp} act={act} />}
      {showPredictions && (
        <Predictions
          lesson={lesson}
          lp={lp}
          measured={check.response?.step === 'run' ? check.response.measured : null}
          act={act}
        />
      )}
      {isExerciseStep(step) && lesson.exercises[step] && ep && (
        <>
          <CheckList
            exercise={lesson.exercises[step]}
            results={results}
            checking={check.checking}
            ms={response?.ms ?? null}
            error={check.error ?? null}
            stale={!response && results !== null}
          />
          {lesson.exercises[step].hints.length > 0 && (
            <HintLadder
              exercise={lesson.exercises[step]}
              step={step}
              ep={ep}
              results={results ?? []}
              codes={codes}
              act={act}
              compact
              onMore={onHints}
            />
          )}
        </>
      )}
      <div className="ladder continue">
        {next ? (
          <button
            type="button"
            className="btn pri"
            disabled={!done}
            onClick={() => act(completeStep(lesson, step))}
          >
            Continue → {STEP_TITLES[next]}
          </button>
        ) : (
          <NextLesson lesson={lesson} lp={lp} done={done} act={act} />
        )}
        {!done && <span className="dim small">{blockedReason(step, quizOpen)}</span>}
      </div>
    </>
  );
}

function blockedReason(step: LessonProgress['step'], quizOpen: boolean): string {
  if (quizOpen) return 'Answer the questions to go on.';
  if (step === 'predict') return 'Lock in your predictions to go on.';
  return 'Pass every check to go on: press Assemble & run.';
}

function NextLesson({
  lesson,
  lp,
  done,
  act,
}: {
  lesson: Lesson;
  lp: LessonProgress;
  done: boolean;
  act: (f: LessonUpdate) => void;
}) {
  const { lessons } = courseLessons();
  const after = lessons[lessons.findIndex((l) => l.id === lesson.id) + 1];
  const complete = lessonComplete(lesson, lp);
  if (!done) return null;
  return (
    <>
      {complete && <span className="ok">✓ Lesson complete</span>}
      {after ? (
        <a
          className="btn pri"
          href={routeHref.lesson(after.id)}
          onClick={() => act(completeStep(lesson, lp.step))}
        >
          Next lesson: {after.id} {after.title} →
        </a>
      ) : (
        <a className="btn" href={routeHref.map}>
          All lessons
        </a>
      )}
    </>
  );
}
