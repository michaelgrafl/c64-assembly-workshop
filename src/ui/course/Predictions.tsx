import {
  formatAnswer,
  lockPredictions,
  parseGuess,
  setGuess,
  type Lesson,
  type LessonProgress,
  type LessonUpdate,
  type Measured,
} from '../../course';
import { Markdown } from './Markdown';

interface Props {
  lesson: Lesson;
  lp: LessonProgress;
  /** The machine's values from the latest run of the Run program this session, or null. */
  measured: Measured[] | null;
  act: (f: LessonUpdate) => void;
}

/**
 * The learner's guesses, locked in before the machine's values are shown. After a run, each
 * guess is shown next to the machine's value, with the lesson's explanation.
 */
export function Predictions({ lesson, lp, measured, act }: Props) {
  const allLocked = lesson.predictions.every((p) => lp.predictions[p.id]?.locked);
  const anyBad = lesson.predictions.some((p) => {
    const a = lp.predictions[p.id];
    return a && !a.locked && a.guess.trim() !== '' && parseGuess(a.guess) === null;
  });
  return (
    <div className="call q" aria-label="Predictions">
      <h3>{allLocked && measured ? 'Your predictions vs. the machine' : 'Your predictions'}</h3>
      {lesson.predictions.map((p) => {
        const a = lp.predictions[p.id];
        const locked = a?.locked === true;
        const m = locked ? measured?.find((x) => x.id === p.id) : undefined;
        const guess = a ? parseGuess(a.guess) : null;
        const right = m?.actual !== null && m?.actual !== undefined && guess === m.actual;
        return (
          <div key={p.id} className="pred" data-prediction={p.id}>
            <label>
              <Markdown text={p.question} inline />{' '}
              <input
                className={`inp${m && m.actual !== null ? (right ? ' ok' : ' bad') : ''}`}
                aria-label={`Prediction: ${p.question}`}
                value={a?.guess ?? ''}
                disabled={locked}
                placeholder={p.format === 'hex' ? '$..' : '..'}
                onChange={(e) => act(setGuess(p.id, e.target.value))}
                onKeyDown={(e) => e.key === 'Enter' && act(lockPredictions(lesson))}
              />
            </label>
            {m && m.actual !== null && (
              <span className="verdict">
                {right ? (
                  ' ✓'
                ) : (
                  <>
                    {' '}
                    → actual <span className="inp ok">{formatAnswer(p, m.actual)}</span>
                  </>
                )}
              </span>
            )}
            {m && m.actual === null && <span className="dim"> could not measure: {m.problem}</span>}
            {m && m.actual !== null && p.explain && (
              <div className="explain">
                <Markdown text={p.explain} />
              </div>
            )}
          </div>
        );
      })}
      {!allLocked ? (
        <div className="ladder">
          <button type="button" className="btn" onClick={() => act(lockPredictions(lesson))}>
            Lock in my answers
          </button>
          <span className="dim small">
            {anyBad
              ? 'Write a number: 40, $28 or %101.'
              : 'Answer before you run: the machine’s values appear after the run.'}
          </span>
        </div>
      ) : (
        !measured && (
          <p className="dim small">
            Locked in. Press Assemble &amp; run to see what the machine says.
          </p>
        )
      )}
    </div>
  );
}
