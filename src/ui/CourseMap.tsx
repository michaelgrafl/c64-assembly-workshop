// The course map (T-009): every planned module with the learner's progress, the review queue,
// which instructions and memory landmarks they have met, where they slow down, and export and
// import of their progress. Everything shown is computed from the lessons and stored progress by
// src/course/map.ts and review.ts.
import { useRef, useState } from 'react';
import { MNEMONICS } from '../assembler';
import {
  STEP_TITLES,
  continueLesson,
  exerciseName,
  exportFileName,
  exportProgress,
  importProgress,
  instructionCoverage,
  landmarkCoverage,
  lessonComplete,
  moduleViews,
  nextDueDay,
  reviewSession,
  slowSpots,
  type Coverage,
  type Lesson,
  type ModuleView,
  type Progress,
} from '../course';
import { Markdown } from './course/Markdown';
import { progressStore } from './course/progressStore';
import { lastSeen } from './reviewText';
import { routeHref } from './useHashRoute';
import { useNow } from './useNow';

const COVERAGE_TITLE: Record<Coverage, string> = {
  fluent: 'fluent',
  introduced: 'introduced',
  'not-yet': 'not yet',
};

const hex = (a: number) => '$' + a.toString(16).toUpperCase().padStart(4, '0');

function ModuleCard({ view, progress }: { view: ModuleView; progress: Progress }) {
  const { module, lessons, complete, status } = view;
  const badge =
    status === 'done'
      ? '✓ done'
      : status === 'unwritten'
        ? 'not yet written'
        : `● ${complete} / ${lessons.length}`;
  return (
    <section
      className={`mod ${status}${module.milestone ? ' mile' : ''}`}
      aria-label={module.milestone ? module.title : `Module ${module.id}: ${module.title}`}
      data-module={module.id}
      data-status={status}
    >
      <div className="no">{module.milestone ? '★' : `MODULE ${module.id}`}</div>
      <div className="st">{badge}</div>
      <h3>{module.title}</h3>
      <p>{module.summary}</p>
      {lessons.length > 0 && (
        <ul className="mod-lessons">
          {lessons.map((l) => {
            const lp = progress.lessons[l.id];
            const done = lessonComplete(l, lp);
            return (
              <li key={l.id} className={done ? 'ok' : lp ? 'on' : undefined}>
                <a
                  href={routeHref.lesson(l.id)}
                  title={
                    done
                      ? 'complete'
                      : lp
                        ? l.project
                          ? 'started'
                          : `at ${STEP_TITLES[lp.step]}`
                        : 'not started'
                  }
                >
                  <b>{l.id}</b> {l.title}
                </a>
                {l.project && (
                  <span className="proj-tag" title="A project: a brief and milestones with tests">
                    project ·{' '}
                    {l.project.milestones.filter((m) => lp?.milestones?.[m.id]?.passed).length} /{' '}
                    {l.project.milestones.length} milestones
                  </span>
                )}
                {done && <span aria-label="complete">✓</span>}
              </li>
            );
          })}
        </ul>
      )}
      <div className="proj">
        <b>Build:</b> {module.project}
      </div>
    </section>
  );
}

function ReviewQueue({ lessons, progress }: { lessons: Lesson[]; progress: Progress }) {
  const now = useNow();
  const session = reviewSession(lessons, progress, now);
  const next = nextDueDay(lessons, progress, now);
  return (
    <>
      <h2>
        Review queue · <span data-testid="review-due">{session.length}</span> due
      </h2>
      {session.length === 0 ? (
        <div className="card dim small">
          {next
            ? `Nothing due today. Next review: ${next}.`
            : 'Complete a lesson and its review questions join the queue.'}
        </div>
      ) : (
        <>
          {session.slice(0, 2).map((it) => (
            <div className="card" key={it.key}>
              <div className="meta">
                {it.lesson.id} {it.lesson.title} · {lastSeen(it, now)}
              </div>
              <div className="q">
                <Markdown text={it.question.question} inline />
              </div>
            </div>
          ))}
          <p className="ladder review-start">
            <a className="btn pri" href={routeHref.review}>
              Start review ({session.length}) →
            </a>
            <span className="dim small">A few minutes; skip any time.</span>
          </p>
        </>
      )}
    </>
  );
}

function SlowDown({ lessons, progress }: { lessons: Lesson[]; progress: Progress }) {
  const { exercises, questions } = slowSpots(lessons, progress);
  return (
    <>
      <h2>Where you slow down</h2>
      <div className="card small slow">
        {exercises.length === 0 && questions.length === 0 ? (
          <span className="dim">
            Nothing yet. This lists the exercises that took you the most check runs and the review
            questions you miss most often.
          </span>
        ) : (
          <>
            {exercises.length > 0 && (
              <ul aria-label="Exercises with the most check runs">
                {exercises.map((e) => (
                  <li key={`${e.lesson.id}-${e.step}`}>
                    <a href={routeHref.lesson(e.lesson.id)}>{exerciseName(e.lesson, e.step)}</a>:{' '}
                    {e.attempts} check runs{e.passed ? '' : ', not passed yet'}
                  </li>
                ))}
              </ul>
            )}
            {questions.length > 0 && (
              <ul aria-label="Review questions missed most often">
                {questions.map((q) => (
                  <li key={`${q.lesson.id}/${q.question.id}`}>
                    <Markdown text={q.question.question} inline />{' '}
                    <span className="dim">
                      ({q.lesson.id}): missed {q.wrong} of {q.wrong + q.right}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </>
  );
}

function ProgressFile({ progress }: { progress: Progress }) {
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const download = () => {
    const blob = new Blob([exportProgress(progress)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = exportFileName();
    a.click();
    URL.revokeObjectURL(a.href);
    setNote({ ok: true, text: `saved ${a.download}` });
  };

  const upload = async (f: File) => {
    try {
      const imported = importProgress(await f.text());
      const n = Object.keys(imported.lessons).length;
      if (
        !window.confirm(
          `Replace your progress in this browser with ${f.name} (${n} lesson${n === 1 ? '' : 's'})?`,
        )
      ) {
        return;
      }
      progressStore.set(imported);
      setNote({ ok: true, text: `imported ${f.name}` });
    } catch (e) {
      setNote({ ok: false, text: `${f.name}: ${(e as Error).message}` });
    }
  };

  return (
    <>
      <h2>Your progress</h2>
      <p className="dim small">
        Progress, code, notes and review answers are kept in this browser only. Export them to a
        file now and then; import the file to restore them here or in another browser.
      </p>
      <div className="ladder">
        <button type="button" className="btn" onClick={download}>
          Export progress
        </button>
        <button type="button" className="btn" onClick={() => file.current?.click()}>
          Import progress…
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Progress file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void upload(f);
          }}
        />
      </div>
      {note && <p className={note.ok ? 'ok' : 'err'}>{note.text}</p>}
      {progressStore.saveError && <p className="err">{progressStore.saveError}</p>}
      {progressStore.loadError && <p className="err">{progressStore.loadError}</p>}
    </>
  );
}

export function CourseMap({ lessons, progress }: { lessons: Lesson[]; progress: Progress }) {
  const next = continueLesson(lessons, progress);
  const modules = moduleViews(lessons, progress);
  const ops = instructionCoverage(lessons, progress, MNEMONICS);
  const met = ops.filter((o) => o.coverage !== 'not-yet').length;
  const untaught = ops.filter((o) => !o.lesson);
  const landmarks = landmarkCoverage(lessons, progress);

  return (
    <main className="map">
      <div className="map-left">
        <h1>
          From <span className="mono accent">LDA #$00</span> to Breakout
        </h1>
        <p className="intro">
          Eleven modules and a Pong milestone. Every module ends in something you can see or hear on
          the machine, and from module 5 on each project is a piece of the final game.{' '}
          <span className="dim">{lessons.length} lessons.</span>
        </p>
        {next && (
          <p>
            <a className="btn pri" href={routeHref.lesson(next.id)}>
              Continue: {next.id} {next.title} →
            </a>
          </p>
        )}
        <div className="mod-grid">
          {modules.map((v) => (
            <ModuleCard key={v.module.id} view={v} progress={progress} />
          ))}
        </div>
      </div>
      <aside className="map-right" aria-label="Review and coverage">
        <ReviewQueue lessons={lessons} progress={progress} />
        <h2>
          Instruction set · {met} of {ops.length}
        </h2>
        <div className="ops" role="list" aria-label="Instruction set">
          {ops.map((o) => (
            <span
              key={o.item}
              role="listitem"
              className={o.coverage}
              data-op={o.item}
              title={
                o.lesson
                  ? `${o.item}: ${COVERAGE_TITLE[o.coverage]} (lesson ${o.lesson.id})`
                  : `${o.item}: not in the course; see the Reference tab`
              }
            >
              {o.item.toUpperCase()}
            </span>
          ))}
        </div>
        <div className="leg">
          <span>
            <i className="fluent" />
            fluent
          </span>
          <span>
            <i className="introduced" />
            introduced
          </span>
          <span>
            <i className="not-yet" />
            not yet
          </span>
        </div>
        <p className="dim small rule">
          Introduced: you completed the lesson that teaches it. Fluent: you answered every review
          question of that lesson right twice in a row.
          {untaught.length > 0 &&
            ` The course does without ${untaught.length} of them (${untaught
              .map((o) => o.item.toUpperCase())
              .join(', ')}); the Reference tab beside every lesson explains those.`}
        </p>
        <h2>Memory landmarks</h2>
        <div className="ops mem" role="list" aria-label="Memory landmarks">
          {landmarks.map((m) => (
            <span
              key={m.item.address}
              role="listitem"
              className={m.coverage}
              data-address={hex(m.item.address)}
              title={`${hex(m.item.address)}: ${m.item.name}, ${COVERAGE_TITLE[m.coverage]}${m.lesson ? ` (lesson ${m.lesson.id})` : ''}`}
            >
              {hex(m.item.address)}
              <small>{m.item.name}</small>
            </span>
          ))}
        </div>
        <SlowDown lessons={lessons} progress={progress} />
        <ProgressFile progress={progress} />
      </aside>
    </main>
  );
}
