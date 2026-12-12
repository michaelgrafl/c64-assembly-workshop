import { describeCheck, type CheckResult, type CheckSpec } from '../../checks';
import type { Exercise } from '../../course';

const ICON: Record<CheckResult['status'] | 'todo', string> = {
  pass: '✓',
  fail: '✗',
  skipped: '–',
  todo: '○',
};
const CLASS: Record<CheckResult['status'] | 'todo', string> = {
  pass: 'ok',
  fail: 'bad',
  skipped: 'todo',
  todo: 'todo',
};

interface Props {
  exercise: Exercise;
  /** Results of the latest check run, or null before the first. */
  results: readonly CheckResult[] | null;
  checking: boolean;
  /** How long the latest check run took on the check machine. */
  ms: number | null;
  error: string | null;
  /** The results were saved before a reload; the next run refreshes them. */
  stale: boolean;
}

/**
 * The exercise's checks: what each one requires, and after a run what happened. Checks of scripted
 * runs (T-070) follow in a list per run, under the run's title ("With the joystick held left").
 */
export function CheckList({ exercise, results, checking, ms, error, stale }: Props) {
  const passing = results?.filter((r) => r.status === 'pass').length ?? 0;
  const byId = new Map(results?.map((r) => [r.id, r]));
  const item = (c: CheckSpec) => {
    const r = byId.get(c.id);
    const status = r?.status ?? 'todo';
    const small = !r ? describeCheck(c) : r.status === 'pass' ? r.expected : r.detail;
    return (
      <li key={c.id} className={CLASS[status]} data-check={c.id} data-status={status}>
        <i aria-hidden="true">{ICON[status]}</i>
        <div>
          {c.title}
          <small>{small || (results ? '' : 'runs when you press Assemble & run')}</small>
        </div>
      </li>
    );
  };
  return (
    <>
      <h2>
        Checks
        {results && (
          <span className="count">
            {' '}
            · {passing} / {results.length} passing
          </span>
        )}
        {checking && <span className="count"> · checking…</span>}
        {!checking && ms !== null && (
          <span className="count" data-testid="check-time">
            {' '}
            · checked in {Math.max(1, Math.round(ms))} ms
          </span>
        )}
        {!checking && stale && <span className="count"> · from your last run</span>}
      </h2>
      {error && <p className="err">The checks could not run: {error}</p>}
      <ul className="checks" aria-label="Checks">
        {exercise.checks.map(item)}
      </ul>
      {exercise.runs?.map((run) => {
        const failed = run.checks.some((c) => byId.get(c.id)?.status === 'fail');
        return (
          <section key={run.id} className="check-run" data-run={run.id}>
            <h3 className={failed ? 'bad' : undefined}>{run.title}</h3>
            <ul className="checks" aria-label={run.title}>
              {run.checks.map(item)}
            </ul>
          </section>
        );
      })}
    </>
  );
}
