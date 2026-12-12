import { useMemo, useState } from 'react';
import type { AssembleResult } from '../../assembler';
import { STUB_FILE } from '../../checks';
import type { DebugView } from '../debugger/editorDebug';
import type { OffSource } from '../debugger/useDebugger';
import { CodeEditor } from '../editor/CodeEditor';
import { listingLabels } from '../editor/listingGutter';
import { hex4 } from '../machine/format';
import { entryFile, removeFile, validFileName, type Project } from '../project';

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
  /** Rename a file the learner may change (T-071). */
  onRenameFile?: (from: string, to: string) => void;
  onResetToStarter: () => void;
  onAssembleRun: () => void;
  /** Assemble, start the program and pause on its first instruction (T-041). */
  onAssembleStep?: () => void;
  canRun: boolean;
  /**
   * The learner may add, rename and delete files (default true). False for the scratchpad of a
   * lesson with nothing to run, which is one file.
   */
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
  /** The program in the C64 has finished: its last rts returned to BASIC (T-041). */
  returned: boolean;
  onRunToSource: () => void;
  /** A move is running towards its goal in real time. */
  busy: boolean;
}

/** "IRQ vector ($0314)": what the vectors in ProgramHook are (runtime/host.ts, HOOK_VECTORS). */
export function vectorName(vector: number): string {
  const name =
    vector === 0x0314 || vector === 0xfffe
      ? 'IRQ vector'
      : vector === 0x0318 || vector === 0xfffa
        ? 'NMI vector'
        : 'vector';
  return `${name} ($${hex4(vector)})`;
}

function DebugBar({ d, onAssembleStep }: { d: EditorDebug; onAssembleStep?: () => void }) {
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
        : d.returned && o.hook
          ? `Your program has returned to BASIC, but the ${vectorName(o.hook.vector)} still ` +
            `points to your code at $${hex4(o.hook.address)}${o.hook.label ? ` (${o.hook.label})` : ''}, ` +
            'so it runs again at the next interrupt.'
          : d.returned
            ? 'Your program has finished: its last rts returned to BASIC, and nothing runs your code again until you start it.'
            : 'No line of your code is here.'}
      {d.returned && onAssembleStep && (
        <button
          type="button"
          className="btn"
          title="Assemble, start the program and pause on its first instruction"
          onClick={onAssembleStep}
        >
          ❚▶ Assemble &amp; step
        </button>
      )}
      {!d.nothingLaunched && (!d.returned || o.hook) && (
        <button
          type="button"
          className="btn"
          disabled={d.busy}
          title={
            d.returned
              ? 'Run until the CPU reaches an instruction of your program: your interrupt handler, at the next interrupt (❚❚ stops it if none comes)'
              : 'Run until the CPU reaches an instruction of your program (interrupts and ROM routines run at full speed until then)'
          }
          onClick={d.onRunToSource}
        >
          ⤴ Run to my code
        </button>
      )}
    </div>
  );
}

/**
 * Bytes and address range of the learner's own code. A lesson program is assembled behind its
 * generated BASIC stub (ADR-0011, `STUB_FILE`), whose bytes are left out: lesson 2.3 reads
 * "13 bytes · $0810–$081C", not the 25 bytes from $0801 of the whole PRG.
 */
function ownBytes(result: AssembleResult): { bytes: number; start: number; end: number } {
  if (!result.listing.some((l) => l.file === STUB_FILE)) {
    const segs = result.segments;
    const last = segs.at(-1);
    if (!last) return { bytes: 0, start: 0, end: -1 };
    return {
      bytes: segs.reduce((n, s) => n + s.bytes.length, 0),
      start: segs[0]!.start,
      end: last.start + last.bytes.length - 1,
    };
  }
  let bytes = 0;
  let start = Infinity;
  let end = -1;
  for (const l of result.listing) {
    if (l.file === STUB_FILE || l.address === null || l.bytes.length === 0) continue;
    bytes += l.bytes.length;
    start = Math.min(start, l.address);
    end = Math.max(end, l.address + l.bytes.length - 1);
  }
  return bytes ? { bytes, start, end } : { bytes: 0, start: 0, end: -1 };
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
  const { bytes, start, end } = ownBytes(result);
  const range = end >= start ? ` · $${hex4(start)}–$${hex4(end)}` : '';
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
  /** The file being renamed and the name typed so far. */
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const summary = assemblySummary(assembly);
  const entry = entryFile(project);
  const readOnly = new Set(project.readOnly ?? []);
  /** The learner's own files other than the entry can be renamed and deleted. */
  const changeable = (f: string) => props.canAddFiles !== false && f !== entry && !readOnly.has(f);

  const commitAdd = () => {
    if (adding === null) return;
    const err = validFileName(adding, project.files);
    if (err) return setAddError(err);
    props.onAddFile(adding.trim());
    setAdding(null);
    setAddError(null);
  };

  const commitRename = () => {
    if (!renaming) return;
    const to = renaming.to.trim();
    if (to === renaming.from) {
      setRenaming(null);
      return setAddError(null);
    }
    const err = validFileName(to, removeFile(project.files, renaming.from));
    if (err) return setAddError(err);
    props.onRenameFile?.(renaming.from, to);
    setRenaming(null);
    setAddError(null);
  };
  const cancelRename = () => {
    setRenaming(null);
    setAddError(null);
  };

  return (
    <section className="pane" aria-label="Editor">
      <div className="tabs edhead" role="tablist" aria-label="Files">
        {Object.keys(project.files).map((f) => (
          <span
            key={f}
            className={
              [f === file ? 'on' : '', readOnly.has(f) ? 'ro' : ''].join(' ').trim() || undefined
            }
          >
            {renaming?.from === f ? (
              <form
                className="newfile"
                onSubmit={(e) => {
                  e.preventDefault();
                  commitRename();
                }}
              >
                <input
                  autoFocus
                  aria-label={`New name for ${f}`}
                  value={renaming.to}
                  onChange={(e) => setRenaming({ from: f, to: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') cancelRename();
                  }}
                  onBlur={commitRename}
                />
              </form>
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={f === file}
                className="tabbtn"
                title={
                  readOnly.has(f)
                    ? `${f} is provided by the course: you can read and .include it, not change it`
                    : changeable(f)
                      ? `${f} (double-click to rename)`
                      : f === entry && Object.keys(project.files).length > 1
                        ? `${f}: the program starts here`
                        : undefined
                }
                onClick={() => props.onSelect(f)}
                onDoubleClick={() => changeable(f) && setRenaming({ from: f, to: f })}
              >
                {f}
                {readOnly.has(f) && (
                  <small className="rotag" aria-label="(read-only)">
                    {' '}
                    read-only
                  </small>
                )}
              </button>
            )}
            {changeable(f) && f === file && renaming?.from !== f && props.onRenameFile && (
              <button
                type="button"
                className="linkbtn"
                aria-label={`Rename ${f}`}
                title="Rename this file (then change the .include that names it)"
                onClick={() => setRenaming({ from: f, to: f })}
              >
                ✎
              </button>
            )}
            {changeable(f) && renaming?.from !== f && (
              <button
                type="button"
                className="linkbtn"
                aria-label={`Delete ${f}`}
                title="Delete this file"
                onClick={() => {
                  if (window.confirm(`Delete ${f}? Its text is lost.`)) props.onRemoveFile(f);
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
        {/* In a narrow pane the buttons get a row of their own, paused or not (T-024). */}
        <div className="edacts">
          <button type="button" className="btn" onClick={props.onResetToStarter}>
            {/* "to starter" is hidden from sight in a narrow pane, but stays in the button's name. */}
            ⟲ Reset<span className="edlong"> to starter</span>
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
          {/* After the main button: when the actions wrap, this is the first to go to the next row. */}
          {props.onAssembleStep && (
            <button
              type="button"
              className="btn"
              onClick={props.onAssembleStep}
              disabled={!props.canRun}
              aria-label="Assemble & step"
              title="Assemble & step: start the program paused on its first instruction, then use Step on the C64"
            >
              ❚▶ Step
            </button>
          )}
        </div>
      </div>
      {props.debug && <DebugBar d={props.debug} onAssembleStep={props.onAssembleStep} />}
      <CodeEditor
        file={file}
        text={project.files[file] ?? ''}
        readOnly={readOnly.has(file)}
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
