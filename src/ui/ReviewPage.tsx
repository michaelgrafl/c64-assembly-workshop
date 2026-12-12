// A review session (T-009): up to SESSION_SIZE due questions from the review banks of completed
// lessons, one at a time. Each answer is judged by checkAnswer and recorded (recordReview), which
// reschedules the question. "Skip" leaves a question as it is; "End review" stops at any time.
import { useState } from 'react';
import {
  BOX_INTERVALS,
  answerText,
  checkAnswer,
  nextDueDay,
  recordReview,
  reviewSession,
  type Lesson,
  type Progress,
  type ReviewItem,
} from '../course';
import { Markdown } from './course/Markdown';
import { progressStore } from './course/progressStore';
import { lastSeen } from './reviewText';
import { routeHref } from './useHashRoute';
import { useNow } from './useNow';

type Outcome = 'right' | 'wrong' | 'skipped';

/** "in 2 days" for the box an answer moves a question to. */
function comesBack(item: ReviewItem, right: boolean): string {
  if (!right) return 'It comes back tomorrow.';
  const box = Math.min((item.card?.box ?? 1) + 1, BOX_INTERVALS.length);
  return `It comes back in ${BOX_INTERVALS[box - 1]} days.`;
}

export function ReviewPage({ lessons, progress }: { lessons: Lesson[]; progress: Progress }) {
  // The session is fixed when the page opens; answers reschedule questions but do not reshuffle it.
  const now = useNow();
  const [items] = useState(() => reviewSession(lessons, progress, now));
  const [index, setIndex] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [input, setInput] = useState('');
  const [judged, setJudged] = useState<{ right: boolean; given: string } | null>(null);
  const [ended, setEnded] = useState(false);

  if (items.length === 0) {
    const next = nextDueDay(lessons, progress, now);
    return (
      <main className="review">
        <h1>Review</h1>
        <p>
          {next
            ? `Nothing is due today. The next questions are due on ${next}.`
            : 'Nothing to review yet. Questions from a lesson join the review queue when you complete it.'}
        </p>
        <p className="ladder">
          <a className="btn pri" href={routeHref.continue}>
            Continue the lesson →
          </a>
          <a className="btn" href={routeHref.map}>
            Course map
          </a>
        </p>
      </main>
    );
  }

  const item = items[index];
  if (ended || !item) {
    const right = outcomes.filter((o) => o === 'right').length;
    const wrong = outcomes.filter((o) => o === 'wrong').length;
    const skipped = items.length - right - wrong;
    return (
      <main className="review">
        <h1>Review done</h1>
        <p data-testid="review-summary">
          {right} right, {wrong} to repeat tomorrow
          {skipped ? `, ${skipped} skipped (still due)` : ''}.
        </p>
        <p className="ladder">
          <a className="btn pri" href={routeHref.continue}>
            Continue the lesson →
          </a>
          <a className="btn" href={routeHref.map}>
            Course map
          </a>
        </p>
      </main>
    );
  }

  const q = item.question;
  const advance = (o: Outcome) => {
    setOutcomes((xs) => [...xs, o]);
    setIndex((i) => i + 1);
    setInput('');
    setJudged(null);
  };
  const submit = (given: string) => {
    if (judged || given.trim() === '') return;
    const right = checkAnswer(q, given);
    progressStore.update((p) => recordReview(p, item.key, right, Date.now()));
    setJudged({ right, given });
  };

  return (
    <main className="review">
      <div className="review-head">
        <h1>Review</h1>
        <span className="dim" aria-label="Question number">
          {index + 1} of {items.length}
        </span>
        <div className="sp" />
        <button type="button" className="btn" onClick={() => setEnded(true)}>
          End review
        </button>
      </div>
      <ol className="review-dots" aria-hidden="true">
        {items.map((it, i) => (
          <li key={it.key} className={outcomes[i] ?? (i === index ? 'on' : '')} />
        ))}
      </ol>
      <section className="card review-card" aria-label="Review question" data-review={item.key}>
        <div className="meta">
          From <a href={routeHref.lesson(item.lesson.id)}>{item.lesson.id}</a> {item.lesson.title} ·{' '}
          {lastSeen(item, now)}
        </div>
        <div className="q">
          <Markdown text={q.question} />
        </div>
        {q.answer.kind === 'choice' ? (
          <div className="choices" role="group" aria-label="Choices">
            {q.answer.choices.map((c) => {
              const state = !judged
                ? ''
                : c === answerText(q)
                  ? ' right'
                  : c === judged.given
                    ? ' wrong'
                    : '';
              return (
                <button
                  key={c}
                  type="button"
                  className={`btn${state}`}
                  disabled={judged !== null}
                  onClick={() => submit(c)}
                >
                  <Markdown text={c} inline />
                </button>
              );
            })}
          </div>
        ) : (
          <form
            className="answer"
            onSubmit={(e) => {
              e.preventDefault();
              submit(input);
            }}
          >
            <input
              aria-label="Your answer"
              value={input}
              disabled={judged !== null}
              autoFocus
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                q.answer.kind === 'number' && q.answer.notation
                  ? `a number in ${q.answer.notation}`
                  : 'your answer'
              }
            />
            <button type="submit" className="btn pri" disabled={judged !== null || !input.trim()}>
              Check
            </button>
          </form>
        )}
        {judged && (
          <div className={`verdict ${judged.right ? 'ok' : 'err'}`} role="status">
            <b>{judged.right ? '✓ Right.' : `✗ Not quite. The answer is ${answerText(q)}.`}</b>{' '}
            <span className="dim">{comesBack(item, judged.right)}</span>
            {q.explain && <Markdown text={q.explain} />}
          </div>
        )}
      </section>
      <p className="ladder">
        {judged ? (
          <button
            type="button"
            className="btn pri"
            autoFocus
            onClick={() => advance(judged.right ? 'right' : 'wrong')}
          >
            {index + 1 < items.length ? 'Next question →' : 'Finish'}
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => advance('skipped')}>
            Skip
          </button>
        )}
      </p>
    </main>
  );
}
