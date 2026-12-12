// The course map page. Until T-009 builds the real map, it lists the lessons with their progress
// and holds export and import of the learner's progress.
import { useRef, useState } from 'react';
import {
  STEP_TITLES,
  continueLesson,
  exportFileName,
  exportProgress,
  importProgress,
  lessonComplete,
  type Lesson,
  type Progress,
} from '../course';
import { progressStore } from './course/progressStore';
import { routeHref } from './useHashRoute';

function status(lesson: Lesson, progress: Progress): string {
  const lp = progress.lessons[lesson.id];
  if (lessonComplete(lesson, lp)) return 'complete';
  if (!lp) return 'not started';
  return `at ${STEP_TITLES[lp.step]}`;
}

export function CourseMap({ lessons, progress }: { lessons: Lesson[]; progress: Progress }) {
  const file = useRef<HTMLInputElement>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const next = continueLesson(lessons, progress);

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
    <main className="map">
      <h1>Course map</h1>
      <p className="dim">
        The full map with modules, the review queue and the instructions you have met comes later.
        For now: every lesson, and where you are in it.
      </p>
      {next && (
        <p>
          <a className="btn pri" href={routeHref.lesson(next.id)}>
            Continue: {next.id} {next.title} →
          </a>
        </p>
      )}
      <h2>Lessons</h2>
      <ul className="lessons" aria-label="Lessons">
        {lessons.map((l) => {
          const s = status(l, progress);
          return (
            <li key={l.id} className={s === 'complete' ? 'ok' : undefined}>
              <a href={routeHref.lesson(l.id)}>
                <b>{l.id}</b> {l.title}
              </a>
              <span className="dim">{s === 'complete' ? '✓ complete' : s}</span>
            </li>
          );
        })}
      </ul>
      <h2>Your progress</h2>
      <p className="dim">
        Progress, code and notes are kept in this browser only. Export them to a file now and then;
        import the file to restore them here or in another browser.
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
    </main>
  );
}
