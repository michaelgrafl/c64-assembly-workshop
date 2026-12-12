import { routeHref, type Route } from './useHashRoute';

export function TopBar({ route }: { route: Route }) {
  return (
    <header className="top">
      <a className="logo" href={routeHref.workbench}>
        <i aria-hidden="true" />
        C64 ASSEMBLY WORKSHOP
      </a>
      <nav className="crumb" aria-label="Location">
        {route === 'map' ? (
          <b>Course map</b>
        ) : (
          <>
            No lesson loaded &nbsp;›&nbsp; <b>Workbench</b>
          </>
        )}
      </nav>
      <div className="sp" />
      <span className="pill">
        Review due <b>0</b>
      </span>
      <div className="bar" aria-hidden="true">
        <i style={{ width: '0%' }} />
      </div>
      <a className="crumb" href={route === 'map' ? routeHref.workbench : routeHref.map}>
        {route === 'map' ? 'Back to lesson' : '0 / 42 lessons'}
      </a>
    </header>
  );
}
