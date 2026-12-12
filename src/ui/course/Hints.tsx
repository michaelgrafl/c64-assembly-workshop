import type { CheckResult } from '../../checks';
import {
  SOLUTION_AFTER_ATTEMPTS,
  applicableHints,
  nextHint,
  revealHint,
  seeSolution,
  solutionOthers,
  solutionUnlocked,
  type Exercise,
  type ExerciseProgress,
  type ExerciseStep,
  type Hint,
  type Lesson,
  type LessonUpdate,
} from '../../course';
import { Markdown } from './Markdown';

interface LadderProps {
  exercise: Exercise;
  step: ExerciseStep;
  ep: ExerciseProgress;
  /** Results of the latest check run (empty before the first). */
  results: readonly CheckResult[];
  /** Assembler diagnostic codes of the latest check run. */
  codes: readonly string[];
  act: (f: LessonUpdate) => void;
  /** In the Lesson tab: only the latest hint, and a link to the Hints tab for the others. */
  compact?: boolean;
  onMore?: () => void;
  /** T-073: reveal hint `index` some other way (a project's milestone) instead of `revealHint`. */
  onReveal?: (index: number) => void;
}

function hintFor(e: Exercise, h: Hint): string {
  if (h.check) {
    const checks = [...e.checks, ...(e.runs ?? []).flatMap((r) => r.checks)];
    const title = checks.find((c) => c.id === h.check)?.title ?? h.check;
    return `about “${title}”`;
  }
  if (h.diagnostic) return `about the assembler message (${h.diagnostic})`;
  return 'general';
}

/** Hints revealed one at a time, the most specific first (hintsFor order). */
export function HintLadder({
  exercise,
  step,
  ep,
  results,
  codes,
  act,
  compact,
  onMore,
  onReveal,
}: LadderProps) {
  const applicable = new Set(applicableHints(exercise, results, codes));
  const next = nextHint(exercise, ep, results, codes);
  const revealed = ep.hints.filter((i) => exercise.hints[i]);
  const shown = compact ? revealed.slice(-1) : revealed;
  const left = [...applicable].filter((i) => !ep.hints.includes(i)).length;
  return (
    <div className="hints" aria-label="Hints">
      {shown.map((i) => {
        const h = exercise.hints[i]!;
        const stale = !applicable.has(i);
        return (
          <div key={i} className={stale ? 'msg t stale' : 'msg t'} data-hint={i}>
            <small>
              Hint {revealed.indexOf(i) + 1} · {hintFor(exercise, h)}
              {stale && ' · no longer applies'}
            </small>
            <Markdown text={h.text} />
          </div>
        );
      })}
      <div className="ladder">
        <button
          type="button"
          className="btn"
          disabled={next === null}
          onClick={() => next !== null && (onReveal ? onReveal(next) : act(revealHint(step, next)))}
        >
          {next === null
            ? revealed.length
              ? 'No more hints for now'
              : 'No hints for now'
            : revealed.length
              ? `Another hint (${left} left)`
              : `Show a hint (${left})`}
        </button>
        {compact && revealed.length > 1 && onMore && (
          <button type="button" className="chip" onClick={onMore}>
            All {revealed.length} hints
          </button>
        )}
        {compact && step !== 'run' && <SolutionChip ep={ep} onOpen={onMore} />}
      </div>
    </div>
  );
}

function SolutionChip({ ep, onOpen }: { ep: ExerciseProgress; onOpen?: () => void }) {
  if (!solutionUnlocked(ep)) {
    return (
      <span className="chip lock">
        🔒 Reference solution · after {SOLUTION_AFTER_ATTEMPTS} attempts ({ep.attempts} so far)
      </span>
    );
  }
  return (
    <button type="button" className="chip" onClick={onOpen}>
      Reference solution
    </button>
  );
}

/** Reference solution files, each under its name (T-071; a project's milestone, T-073). */
export function SolutionFileList({ files }: { files: [string, string][] }) {
  return (
    <>
      {files.map(([name, text]) => (
        <div key={name}>
          <h3>
            <code>{name}</code>
          </h3>
          <pre className="solution" aria-label={`Reference solution: ${name}`}>
            {text}
          </pre>
        </div>
      ))}
    </>
  );
}

/** The solution's files under the learner's file names, entry first (T-071). */
function SolutionFiles({ lesson, step }: { lesson: Lesson; step: ExerciseStep }) {
  const e = lesson.exercises[step]!;
  const others = Object.entries(solutionOthers(lesson, e));
  if (others.length === 0) {
    return (
      <pre className="solution" aria-label="Reference solution">
        {lesson.files[e.solution]}
      </pre>
    );
  }
  return <SolutionFileList files={[[e.starter, lesson.files[e.solution] ?? ''], ...others]} />;
}

/** The reference solution, unlocked after a few attempts (or once the exercise passed). */
export function SolutionPanel({
  lesson,
  step,
  ep,
  act,
}: {
  lesson: Lesson;
  step: ExerciseStep;
  ep: ExerciseProgress;
  act: (f: LessonUpdate) => void;
}) {
  const e = lesson.exercises[step];
  if (!e || step === 'run') return null;
  return (
    <>
      <h2>Reference solution</h2>
      {!solutionUnlocked(ep) ? (
        <p className="dim">
          🔒 Unlocks after {SOLUTION_AFTER_ATTEMPTS} attempts ({ep.attempts} so far). Try the hints
          first: working it out yourself is what makes it stick.
        </p>
      ) : !ep.solutionSeen ? (
        <div className="ladder">
          <button type="button" className="btn" onClick={() => act(seeSolution(step))}>
            Show the reference solution
          </button>
        </div>
      ) : (
        <SolutionFiles lesson={lesson} step={step} />
      )}
    </>
  );
}
