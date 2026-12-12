// Quiz questions at the end of a step's text (lesson.quiz, docs/lesson-format.md "Questions").
// One question at a time: each is judged as soon as it is answered, with its explanation; a wrong
// answer can be tried again, or the answer shown. Answers are kept in progress (`quiz`).
import { useEffect, useRef, useState } from 'react';
import {
  answerQuiz,
  answerText,
  quizSettled,
  readNumber,
  revealQuiz,
  setQuizInput,
  type Lesson,
  type LessonProgress,
  type LessonUpdate,
  type Question,
  type QuizAnswer,
} from '../../course';
import { Markdown } from './Markdown';

interface Props {
  lesson: Lesson;
  questions: Question[];
  lp: LessonProgress;
  act: (f: LessonUpdate) => void;
}

/** Why `input` cannot be judged yet (it is not written the way the question asks), or null. */
export function inputProblem(q: Question, input: string): string | null {
  if (input.trim() === '') return 'Write an answer first.';
  const a = q.answer;
  if (a.kind !== 'number' || readNumber(input, a.notation) !== null) return null;
  switch (a.notation) {
    case 'hex':
      return 'Answer in hex: digits 0–9 and A–F, with or without the $.';
    case 'decimal':
      return 'Answer in decimal: digits 0–9 only.';
    case 'binary':
      return 'Answer in binary: digits 0 and 1, with or without the %.';
    default:
      return 'Write a number: 40, $28 or %101000.';
  }
}

function placeholder(q: Question): string {
  const a = q.answer;
  if (a.kind !== 'number') return '';
  return a.notation === 'hex' ? '$..' : a.notation === 'binary' ? '%........' : '..';
}

export function Quiz({ lesson, questions, lp, act }: Props) {
  const settled = questions.filter((q) => quizSettled(lp, q.id)).length;
  const current = questions.find((q) => !quizSettled(lp, q.id));
  const shown = current ? questions.slice(0, questions.indexOf(current) + 1) : questions;

  // Focus the next question once the learner settles one, but not when the step opens: the
  // questions sit below the text, and jumping there would skip the reading.
  const [settledAtStart] = useState(settled);
  const focusNext = settled > settledAtStart;

  return (
    <div className="call q quiz" aria-label="Questions">
      <h3>
        Questions{' '}
        <span className="dim small">
          {settled} / {questions.length} answered
        </span>
      </h3>
      {shown.map((q, i) => (
        <QuizItem
          key={q.id}
          lesson={lesson}
          q={q}
          n={i + 1}
          a={lp.quiz?.[q.id]}
          act={act}
          focus={focusNext && q === current}
        />
      ))}
    </div>
  );
}

function QuizItem({
  lesson,
  q,
  n,
  a,
  act,
  focus,
}: {
  lesson: Lesson;
  q: Question;
  n: number;
  a: QuizAnswer | undefined;
  act: (f: LessonUpdate) => void;
  focus: boolean;
}) {
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const firstChoice = useRef<HTMLButtonElement>(null);
  const settled = a !== undefined && (a.right || a.revealed);
  const wrong = a !== undefined && a.tries > 0 && !a.right;

  useEffect(() => {
    if (focus) (input.current ?? firstChoice.current)?.focus();
  }, [focus]);

  const submit = (text: string) => {
    const p = inputProblem(q, text);
    setProblem(p);
    if (!p) act(answerQuiz(lesson, q, text));
  };

  const verdict = settled ? (a.right ? 'ok' : 'shown') : wrong ? 'bad' : 'open';
  return (
    <div className={`quizq ${verdict}`} data-question={q.id} data-verdict={verdict}>
      <div className="quizask">
        <span className="dim">{n}.</span> <Markdown text={q.question} inline />
      </div>
      {q.answer.kind === 'choice' ? (
        <div className="ladder choices" role="group" aria-label={`Choices: ${q.question}`}>
          {q.answer.choices.map((c, i) => {
            const picked = a?.answer === c && a.tries > 0;
            const isRight = settled && i === (q.answer as { correct: number }).correct;
            return (
              <button
                key={c}
                ref={i === 0 ? firstChoice : undefined}
                type="button"
                className={`btn choice${isRight ? ' ok' : picked && !a.right ? ' bad' : ''}`}
                disabled={settled || (picked && !a.right)}
                aria-pressed={picked}
                onClick={() => submit(c)}
              >
                <Markdown text={c} inline />
              </button>
            );
          })}
        </div>
      ) : (
        <form
          className="ladder"
          onSubmit={(e) => {
            e.preventDefault();
            submit(a?.answer ?? '');
          }}
        >
          <input
            ref={input}
            className={`inp quizinp${settled ? (a.right ? ' ok' : '') : wrong ? ' bad' : ''}`}
            aria-label={`Answer: ${q.question}`}
            value={a?.answer ?? ''}
            disabled={settled}
            placeholder={placeholder(q)}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              setProblem(null);
              act(setQuizInput(q.id, e.target.value));
            }}
          />
          {!settled && (
            <button type="submit" className="btn">
              Check
            </button>
          )}
          {settled && a.right && <span className="ok">✓</span>}
        </form>
      )}
      {problem && !settled && <div className="dim small">{problem}</div>}
      {wrong && !settled && (
        <div className="ladder quizwrong">
          <span className="err small">✗ Not quite. Try again,</span>
          <button type="button" className="linkbtn" onClick={() => act(revealQuiz(lesson, q.id))}>
            or show the answer
          </button>
        </div>
      )}
      {settled && (
        <div className="explain">
          {a.right ? (
            <p className="ok small">✓ Right{a.tries > 1 ? ` (on try ${a.tries})` : ''}.</p>
          ) : (
            <p className="small">
              The answer is <span className="inp ok">{answerText(q)}</span>
            </p>
          )}
          {q.explain && <Markdown text={q.explain} />}
        </div>
      )}
    </div>
  );
}
