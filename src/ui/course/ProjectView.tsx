// T-073 (ADR-0021): the course pane of a project lesson: the brief, the milestones with their
// tests (the current one first not passed), and per milestone its hints and reference solution.
// No step loop. Mockup 4's "Tutor" and "Code review" are an LLM and stay out (ADR-0001).
import { useState } from 'react';
import {
  SOLUTION_AFTER_ATTEMPTS,
  currentMilestone,
  filesFor,
  lessonComplete,
  milestoneProgress,
  milestoneSolutionFiles,
  revealMilestoneHint,
  seeMilestoneSolution,
  solutionUnlocked,
  type CheckResponse,
  type Lesson,
  type LessonProgress,
  type LessonUpdate,
  type Milestone,
  type TraceEntry,
} from '../../course';
import type { CheckState } from '../panes/CoursePane';
import { routeHref } from '../useHashRoute';
import { CheckList } from './CheckList';
import { CopyForAi } from './CopyForAi';
import { HintLadder, SolutionFileList } from './Hints';
import { Markdown } from './Markdown';
import { courseLessons } from './progressStore';

interface Props {
  lesson: Lesson;
  lp: LessonProgress;
  check: CheckState;
  act: (f: LessonUpdate) => void;
}

type MilestoneState = 'passed' | 'current' | 'later' | 'regressed';

const ICON: Record<MilestoneState, string> = {
  passed: '✓',
  current: '●',
  later: '○',
  regressed: '✗',
};

/** The latest results of a milestone: from this session's run, else saved in progress. */
function latest(check: CheckState, lp: LessonProgress, m: Milestone) {
  const response: CheckResponse | null = check.project?.responses[m.id] ?? null;
  const saved = milestoneProgress(lp, m.id).results ?? null;
  return { response, results: response?.results ?? saved };
}

function milestoneState(lesson: Lesson, lp: LessonProgress, check: CheckState, i: number) {
  const m = lesson.project!.milestones[i]!;
  const passed = milestoneProgress(lp, m.id).passed;
  const current = currentMilestone(lesson, lp);
  if (!passed) return i === current ? 'current' : 'later';
  const { results } = latest(check, lp, m);
  return results?.some((r) => r.status === 'fail') ? 'regressed' : 'passed';
}

/** The milestone the Hints tab is about: the current one, or the last when all have passed. */
export function focusMilestone(lesson: Lesson, lp: LessonProgress): number {
  const n = lesson.project?.milestones.length ?? 0;
  return Math.min(currentMilestone(lesson, lp), n - 1);
}

/**
 * T-115: the milestones the Hints tab offers: every passed one (to compare with its reference
 * solution) and the focused one, in order. Later milestones are left out.
 */
export function hintsMilestones(lesson: Lesson, lp: LessonProgress): number[] {
  const focus = focusMilestone(lesson, lp);
  return lesson
    .project!.milestones.map((_, i) => i)
    .filter((i) => i === focus || milestoneProgress(lp, lesson.project!.milestones[i]!.id).passed);
}

/**
 * The Brief tab: what to build, and the milestones with their tests. `onHints(id)` opens the Hints
 * tab, at milestone `id` if given (else the current one).
 */
export function ProjectBrief({
  lesson,
  lp,
  check,
  act,
  onHints,
}: Props & { onHints: (milestone?: string) => void }) {
  const ms = lesson.project!.milestones;
  const current = currentMilestone(lesson, lp);
  const complete = lessonComplete(lesson, lp);
  // The brief starts open until the first milestone has passed.
  const [briefOpen, setBriefOpen] = useState(current === 0);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const testing = check.project?.testing ?? null;
  const testingIndex = ms.findIndex((m) => m.id === testing);
  return (
    <>
      <h1>{lesson.title}</h1>
      <div className="steptitle">
        {complete ? 'Project · complete' : `Project · milestone ${current + 1} of ${ms.length}`}
      </div>
      <details
        className="brief"
        open={briefOpen}
        onToggle={(e) => setBriefOpen((e.target as HTMLDetailsElement).open)}
      >
        <summary>The brief</summary>
        <Markdown text={lesson.project!.brief} />
      </details>
      <h2>
        Milestones
        <span className="count">
          {' '}
          · {ms.filter((m) => milestoneProgress(lp, m.id).passed).length} / {ms.length} passed
        </span>
        {testing && (
          <span className="count" role="status" data-testid="milestone-testing">
            {' '}
            · testing milestone {testingIndex + 1}…
          </span>
        )}
      </h2>
      <ol className="milestones" aria-label="Milestones">
        {ms.map((m, i) => {
          const state = milestoneState(lesson, lp, check, i);
          const isOpen = open[m.id] ?? (state === 'current' || state === 'regressed');
          return (
            <li
              key={m.id}
              className={`milestone ${state}`}
              data-milestone={m.id}
              data-state={state}
            >
              <button
                type="button"
                className="milestone-head"
                aria-expanded={isOpen}
                onClick={() => setOpen((o) => ({ ...o, [m.id]: !isOpen }))}
              >
                <i aria-hidden="true">{ICON[state]}</i>
                <span>
                  {i + 1} · {m.title}
                </span>
                {testing === m.id && <span className="dim small"> testing…</span>}
              </button>
              {isOpen && (
                <MilestoneBody
                  lp={lp}
                  check={check}
                  act={act}
                  m={m}
                  isCurrent={state === 'current'}
                  passed={state === 'passed' || state === 'regressed'}
                  onHints={onHints}
                />
              )}
            </li>
          );
        })}
      </ol>
      {!complete && (
        <p className="dim small">
          Assemble &amp; run tests the current milestone, the next ones while they pass, then the
          earlier ones, so you see when a change breaks something that worked.
        </p>
      )}
      {complete && <ProjectDone lesson={lesson} />}
    </>
  );
}

function MilestoneBody({
  lp,
  check,
  act,
  m,
  isCurrent,
  passed,
  onHints,
}: Omit<Props, 'lesson'> & {
  m: Milestone;
  isCurrent: boolean;
  passed: boolean;
  onHints: (milestone?: string) => void;
}) {
  const { response, results } = latest(check, lp, m);
  const ep = milestoneProgress(lp, m.id);
  const codes = response ? response.diagnostics.map((d) => d.code) : (ep.diagnostics ?? []);
  return (
    <div className="milestone-body">
      <Markdown text={m.description} />
      <CheckList
        exercise={m.exercise}
        results={results}
        checking={check.project?.testing === m.id}
        ms={response?.ms ?? null}
        error={isCurrent ? (check.error ?? null) : null}
        stale={!response && results !== null}
      />
      {isCurrent && (
        <HintLadder
          exercise={m.exercise}
          step="make"
          ep={ep}
          results={results ?? []}
          codes={codes}
          act={act}
          compact
          onMore={() => onHints()}
          onReveal={(i) => act(revealMilestoneHint(m.id, i))}
        />
      )}
      {passed && (
        <div className="ladder">
          {/* T-115: compare with the reference solution of a milestone that passed. */}
          <button type="button" className="chip" onClick={() => onHints(m.id)}>
            Hints and reference solution →
          </button>
        </div>
      )}
    </div>
  );
}

function ProjectDone({ lesson }: { lesson: Lesson }) {
  const { lessons } = courseLessons();
  const after = lessons[lessons.findIndex((l) => l.id === lesson.id) + 1];
  return (
    <div className="ladder continue">
      <span className="ok">✓ Project complete</span>
      {after ? (
        <a className="btn pri" href={routeHref.lesson(after.id)}>
          Next lesson: {after.id} {after.title} →
        </a>
      ) : (
        <a className="btn" href={routeHref.map}>
          All lessons
        </a>
      )}
    </div>
  );
}

/**
 * The Hints tab: hints, reference solution and "Copy for AI chat" of one milestone: `milestone` if
 * it is one of `hintsMilestones` (T-115: a passed one), else the focused one.
 */
export function ProjectHints({
  lesson,
  lp,
  check,
  act,
  trace,
  milestone = null,
  onMilestone,
}: Props & {
  trace?: readonly TraceEntry[] | null;
  milestone?: string | null;
  onMilestone?: (id: string) => void;
}) {
  const ms = lesson.project!.milestones;
  const offered = hintsMilestones(lesson, lp);
  const chosen = ms.findIndex((x) => x.id === milestone);
  const index = offered.includes(chosen) ? chosen : focusMilestone(lesson, lp);
  const m = ms[index]!;
  const { response, results } = latest(check, lp, m);
  const ep = milestoneProgress(lp, m.id);
  const codes = response ? response.diagnostics.map((d) => d.code) : (ep.diagnostics ?? []);
  return (
    <>
      <h1>
        Hints · milestone {index + 1}: {m.title}
      </h1>
      {offered.length > 1 && onMilestone && (
        <label className="milestone-pick">
          Milestone{' '}
          <select value={m.id} onChange={(e) => onMilestone(e.target.value)}>
            {offered.map((i) => {
              const x = ms[i]!;
              const passed = milestoneProgress(lp, x.id).passed;
              return (
                <option key={x.id} value={x.id}>
                  {i + 1} · {x.title}
                  {passed ? ' ✓' : ' (current)'}
                </option>
              );
            })}
          </select>
        </label>
      )}
      <p className="dim">
        Hints are written for this milestone. The ones about a test that fails, or an assembler
        message you got, come first. Each one gives a little more away.
      </p>
      <HintLadder
        exercise={m.exercise}
        step="make"
        ep={ep}
        results={results ?? []}
        codes={codes}
        act={act}
        onReveal={(i) => act(revealMilestoneHint(m.id, i))}
      />
      <h2>Reference solution · milestone {index + 1}</h2>
      {!solutionUnlocked(ep) ? (
        <p className="dim">
          🔒 Unlocks after {SOLUTION_AFTER_ATTEMPTS} test runs of this milestone ({ep.attempts} so
          far). It is the whole program up to this milestone, so try the hints first.
        </p>
      ) : !ep.solutionSeen ? (
        <div className="ladder">
          <button type="button" className="btn" onClick={() => act(seeMilestoneSolution(m.id))}>
            Show the reference solution
          </button>
        </div>
      ) : (
        <SolutionFileList files={Object.entries(milestoneSolutionFiles(lesson, m))} />
      )}
      <h2>Ask elsewhere</h2>
      <CopyForAi
        lesson={lesson}
        step="make"
        milestone={m.id}
        code={filesFor(lesson, lp, 'make')}
        ep={ep}
        response={response}
        trace={trace}
      />
    </>
  );
}
