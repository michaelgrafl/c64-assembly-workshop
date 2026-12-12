import { CourseMap } from './CourseMap';
import { TopBar } from './TopBar';
import { useHashRoute } from './useHashRoute';
import { Workbench } from './Workbench';

export function App() {
  const route = useHashRoute();
  return (
    <div className="app">
      <TopBar route={route} />
      {route === 'map' ? <CourseMap /> : <Workbench />}
    </div>
  );
}
