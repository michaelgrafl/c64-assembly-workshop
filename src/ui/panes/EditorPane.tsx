/** Placeholder for the editor pane. The CodeMirror editor is T-005. */
export function EditorPane() {
  return (
    <section className="pane" aria-label="Editor">
      <div className="tabs">
        <span className="on">main.asm</span>
        <span className="sp" />
        <button type="button" className="btn" disabled>
          ⟲ Reset to starter
        </button>
        <button type="button" className="btn pri" disabled>
          ▶ Assemble &amp; run <small>Ctrl+↵</small>
        </button>
      </div>
      <div className="ed">
        <div className="ln">
          <span className="n">1</span>
          <span className="com">; The editor arrives with T-005.</span>
        </div>
      </div>
      <div className="out">not assembled yet</div>
    </section>
  );
}
