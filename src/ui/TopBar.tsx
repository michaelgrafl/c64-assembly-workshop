import { lessonComplete, type Lesson, type Progress } from '../course';
import { routeHref, type Route } from './useHashRoute';

interface Props {
  route: Route;
  lesson: Lesson | null;
  lessons: readonly Lesson[];
  progress: Progress;
}

export function TopBar({ route, lesson, lessons, progress }: Props) {
  const complete = lessons.filter((l) => lessonComplete(l, progress.lessons[l.id])).length;
  const share = lessons.length ? (100 * complete) / lessons.length : 0;
  return (
    <header className="top">
      <a className="logo" href={routeHref.continue}>
        <i aria-hidden="true" />
        C64 ASSEMBLY WORKSHOP
      </a>
      <nav className="crumb" aria-label="Location">
        {route.page === 'map' ? (
          <b>Course map</b>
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
      <span className="pill">
        Review due <b>0</b>
      </span>
      <div className="bar" aria-hidden="true">
        <i style={{ width: `${share}%` }} />
      </div>
      <a className="crumb" href={route.page === 'map' ? routeHref.continue : routeHref.map}>
        {route.page === 'map' ? 'Back to lesson' : `${complete} / ${lessons.length} lessons`}
      </a>
    </header>
  );
}
