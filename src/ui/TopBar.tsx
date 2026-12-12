import { lessonComplete, reviewSession, type Lesson, type Progress } from '../course';
import { TopActionsSlot } from './export/ExportPrg';
import { routeHref, type Route } from './useHashRoute';
import { useNow } from './useNow';

interface Props {
  route: Route;
  lesson: Lesson | null;
  lessons: readonly Lesson[];
  progress: Progress;
}

export function TopBar({ route, lesson, lessons, progress }: Props) {
  const now = useNow();
  const complete = lessons.filter((l) => lessonComplete(l, progress.lessons[l.id])).length;
  const share = lessons.length ? (100 * complete) / lessons.length : 0;
  // Questions in the next review session (capped, so the number never grows into a chore).
  const due = reviewSession(lessons, progress, now).length;
  return (
    <header className="top">
      <a className="logo" href={routeHref.continue}>
        <i aria-hidden="true" />
        C64 ASSEMBLY WORKSHOP
      </a>
      <nav className="crumb" aria-label="Location">
        {route.page === 'map' ? (
          <b>Course map</b>
        ) : route.page === 'review' ? (
          <>
            <a href={routeHref.map}>Course map</a> &nbsp;›&nbsp; <b>Review</b>
          </>
        ) : lesson ? (
          <>
            <a href={routeHref.map}>Module {lesson.module}</a> &nbsp;›&nbsp;{' '}
            <b>
              {lesson.id} {lesson.title}
            </b>
          </>
        ) : (
          <b>No lessons</b>
        )}
      </nav>
      <div className="sp" />
      {/* Filled by the page on screen, e.g. the Workbench's "Export .prg" (T-072). */}
      <TopActionsSlot />
      <a
        className={`pill${due ? ' due' : ''}`}
        href={routeHref.review}
        title={due ? 'Start a short review' : 'Nothing to review right now'}
      >
        Review due <b>{due}</b>
      </a>
      <div className="bar" aria-hidden="true">
        <i style={{ width: `${share}%` }} />
      </div>
      <a className="crumb" href={route.page === 'lesson' ? routeHref.map : routeHref.continue}>
        {route.page === 'lesson' ? `${complete} / ${lessons.length} lessons` : 'Back to lesson'}
      </a>
    </header>
  );
}
