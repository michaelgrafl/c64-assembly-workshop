import { useEffect } from 'react';
import { continueLesson, openLesson } from '../course';
import { courseLessons, progressStore, useProgress } from './course/progressStore';
import { CourseMap } from './CourseMap';
import { ReviewPage } from './ReviewPage';
import { TopBar } from './TopBar';
import { useHashRoute } from './useHashRoute';
import { Workbench } from './Workbench';

export function App() {
  const route = useHashRoute();
  const progress = useProgress();
  const { lessons, error } = courseLessons();
  const lesson =
    route.page === 'lesson'
      ? (lessons.find((l) => l.id === route.lesson) ?? continueLesson(lessons, progress))
      : null;

  // The lesson on screen is the one to continue with next time.
  useEffect(() => {
    if (lesson && progressStore.get().current !== lesson.id) {
      progressStore.update((p) => openLesson(p, lesson));
    }
  }, [lesson]);

  return (
    <div className="app">
      <TopBar route={route} lesson={lesson} lessons={lessons} progress={progress} />
      {error && (
        <div className="err banner" role="alert">
          The lessons could not be loaded: {error}
        </div>
      )}
      {route.page === 'map' ? (
        <CourseMap lessons={lessons} progress={progress} />
      ) : route.page === 'review' ? (
        <ReviewPage lessons={lessons} progress={progress} />
      ) : (
        <Workbench lesson={lesson} />
      )}
    </div>
  );
}
