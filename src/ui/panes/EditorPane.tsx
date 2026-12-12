import { useMemo, useState } from 'react';
import type { AssembleResult } from '../../assembler';
import type { DebugView } from '../debugger/editorDebug';
import type { OffSource } from '../debugger/useDebugger';
import { CodeEditor } from '../editor/CodeEditor';
import { listingLabels } from '../editor/listingGutter';
import { hex4 } from '../machine/format';
import { entryFile, validFileName, type Project } from '../project';

/** Diagnostics listed under the editor; the rest are still underlined in the text. */
const MAX_LISTED = 4;

export interface Assembly {
  result: AssembleResult;
  ms: number;
}

interface Props {
  project: Project;
  assembly: Assembly;
  onText: (file: string, text: string) => void;
  onSelect: (file: string) => void;
  onAddFile: (file: string) => void;
  onRemoveFile: (file: string) => void;
  onResetToStarter: () => void;
  onAssembleRun: () => void;
  canRun: boolean;
  /** Show the "+" button that adds a file (default true). Lessons have one file per exercise. */
  canAddFiles?: boolean;
  /** What happened at the last Assemble & run (e.g. "SYS 2064"), or a problem starting it. */
  runNote: string | null;
  debug?: EditorDebug;
}

/** What the debugger shows in the editor pane. */
export interface EditorDebug {
  breakpoints: readonly number[];
  onBreakpoints: (file: string, lines: number[]) => void;
  codeLines: ReadonlySet<number> | null;
  view: DebugView;
  /** "paused at $0824" while paused, else null. */
  pausedAt: string | null;
  /** Paused somewhere without a line of the program in the C64. */
  offSource: OffSource | null;
  /** The editor text differs from the program in the C64. */
  stale: boolean;
  /** No program has been started since the page loaded. */
  nothingLaunched: boolean;
  onRunToSource: () => void;
  /** A move is running towards its goal in real time. */
  busy: boolean;
}

function DebugBar({ d }: { d: EditorDebug }) {
  if (d.stale && d.pausedAt) {
    return (
      <div className="dbgbar" role="status">
        <b>The C64 runs the code as it was at the last Assemble &amp; run.</b> You have changed it
        since, so no line is highlighted. Assemble &amp; run again to debug the new code.
      </div>
    );
  }
  const o = d.offSource;
  if (!o) return null;
  const at = '$' + o.pc.toString(16).toUpperCase().padStart(4, '0');
  return (
    <div className="dbgbar" role="status" data-testid="off-source">
      <b>
        Paused in {o.where} at {at}
      </b>
      {o.routine ? ` (${o.routine})` : ''}: <code>{o.instruction}</code>.{' '}
      {d.nothingLaunched
        ? 'No program of yours is running yet: Assemble & run starts it.'
        : 'No line of your code is here.'}
      {!d.nothingLaunched && (
        <button
          type="button"
          className="btn"
          disabled={d.busy}
          title="Run until the CPU reaches an instruction of your program (interrupts and ROM routines run at full speed until then)"
          onClick={d.onRunToSource}
        >
          ⤴ Run to my code
        </button>
      )}
    </div>
  );
}

/** The summary line under the editor. */
export function assemblySummary({ result, ms }: Assembly): { ok: boolean; text: string } {
  const errors = result.diagnostics.filter((d) => d.severity === 'error');
  const warnings = result.diagnostics.length - errors.length;
  if (!result.ok) {
    const first = errors[0];
    return {
      ok: false,
      text:
        `${errors.length} error${errors.length === 1 ? '' : 's'}` +
        (first ? ` · ${first.file}:${first.line}: ${first.message}` : ''),
    };
  }
  const bytes = result.segments.reduce((n, s) => n + s.bytes.length, 0);
  const segs = result.segments;
  const range = segs.length
    ? ` · $${hex4(segs[0]!.start)}–$${hex4(segs.at(-1)!.start + segs.at(-1)!.bytes.length - 1)}`
    : '';
  return {
    ok: true,
    text:
      `in ${Math.max(1, Math.round(ms))} ms · ${bytes} byte${bytes === 1 ? '' : 's'}${range}` +
      (warnings ? ` · ${warnings} warning${warnings === 1 ? '' : 's'}` : ''),
  };
}

export function EditorPane(props: Props) {
  const { project, assembly } = props;
  const file = project.active;
  const listing = useMemo(() => {
    const labels = listingLabels(assembly.result.listing, file);
    // The listing is best effort on error: don't show guessed bytes on a line with an error.
    for (const d of assembly.result.diagnostics) {
      if (d.file === file && d.severity === 'error') labels.delete(d.line);
    }
    return labels;
  }, [assembly, file]);
  const [adding, setAdding] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);
  const summary = assemblySummary(assembly);
  const entry = entryFile(project);

  const commitAdd = () => {
    if (adding === null) return;
    const err = validFileName(adding, project.files);
    if (err) return setAddError(err);
    props.onAddFile(adding.trim());
    setAdding(null);
    setAddError(null);
  };

  return (
    <section className="pane" aria-label="Editor">
      <div className="tabs" role="tablist" aria-label="Files">
        {Object.keys(project.files).map((f) => (
          <span key={f} className={f === file ? 'on' : undefined}>
            <button
              type="button"
              role="tab"
              aria-selected={f === file}
              className="tabbtn"
              onClick={() => props.onSelect(f)}
            >
              {f}
            </button>
            {f !== entry && (
              <button
                type="button"
                className="linkbtn"
                aria-label={`Close ${f}`}
                title="Remove this file"
                onClick={() => {
                  if (window.confirm(`Remove ${f}? Its text is deleted.`)) props.onRemoveFile(f);
                }}
              >
                ×
              </button>
            )}
          </span>
        ))}
        {props.canAddFiles === false ? null : adding === null ? (
          <button
            type="button"
            className="linkbtn addfile"
            aria-label="Add a file"
            title="Add a file (use it with .include)"
            onClick={() => setAdding('')}
          >
            +
          </button>
        ) : (
          <form
            className="newfile"
            onSubmit={(e) => {
              e.preventDefault();
              commitAdd();
            }}
          >
            <input
              autoFocus
              aria-label="New file name"
              placeholder="name.asm"
              value={adding}
              onChange={(e) => setAdding(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setAdding(null);
                  setAddError(null);
                }
              }}
              onBlur={() => {
                if (!adding) setAdding(null);
              }}
            />
          </form>
        )}
        <span className="sp" />
        {props.debug?.pausedAt && (
          <span className="pill paused" data-testid="paused-pill">
            ❚❚ {props.debug.pausedAt}
          </span>
        )}
        <button type="button" className="btn" onClick={props.onResetToStarter}>
          ⟲ Reset to starter
        </button>
        <button
          type="button"
          className="btn pri"
          onClick={props.onAssembleRun}
          disabled={!props.canRun}
          title="Assemble all files and run the program on the C64 (Ctrl+Enter)"
        >
          ▶ Assemble &amp; run <small>Ctrl+↵</small>
        </button>
      </div>
      {props.debug && <DebugBar d={props.debug} />}
      <CodeEditor
        file={file}
        text={project.files[file] ?? ''}
        onChange={props.onText}
        listing={listing}
        diagnostics={assembly.result.diagnostics}
        onRun={props.onAssembleRun}
        breakpoints={props.debug?.breakpoints}
        onBreakpoints={props.debug?.onBreakpoints}
        codeLines={props.debug?.codeLines}
        debugView={props.debug?.view}
      />
      <div className="out" role="status" aria-label="Assembler output">
        {addError && <div className="err">{addError}</div>}
        {summary.ok ? <b>✓ assembled</b> : <u>✗</u>} {summary.text}
        {props.runNote && ` · ${props.runNote}`}
        {assembly.result.diagnostics.slice(0, MAX_LISTED).map((d, i) => (
          <div key={i} className={d.severity === 'error' ? 'diag err' : 'diag warn'}>
            {d.file}:{d.line}:{d.column} {d.message}
            {d.hint && <span className="hint"> {d.hint}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
