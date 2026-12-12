const STEPS = ['Recall', 'Learn', 'Predict', 'Run', 'Modify', 'Make'];
const TABS = ['Lesson', 'Hints', 'Reference', 'Notes'];

/** Placeholder for the course pane. The real one is T-007. */
export function CoursePane() {
  return (
    <section className="pane" aria-label="Course">
      <div className="tabs" role="tablist">
        {TABS.map((t, i) => (
          <span key={t} className={i === 0 ? 'on' : undefined}>
            {t}
          </span>
        ))}
      </div>
      <div className="body">
        <div className="steps">
          {STEPS.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <h1>No lesson loaded</h1>
        <p>
          Lessons appear here: the text, a prediction to make before you run the code, the checks
          that decide whether your program does what it should, and hints.
        </p>
        <h2>Checks</h2>
        <ul className="checks">
          <li className="todo">
            <i>○</i>
            <div>
              No checks yet
              <small>they arrive with the lesson format (T-004)</small>
            </div>
          </li>
        </ul>
      </div>
    </section>
  );
}
