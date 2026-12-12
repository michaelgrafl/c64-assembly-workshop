// CodeMirror 6 editor for one project: one EditorState per file, so each tab keeps its own undo history.
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { setDiagnostics } from '@codemirror/lint';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { useEffect, useRef } from 'react';
import type { Diagnostic } from '../../assembler';
import {
  breakpointLines,
  cyclesGutter,
  debuggerExtension,
  lineNumberToggle,
  setBreakpointLines,
  setCodeLines,
  setDebugView,
  type DebugView,
} from '../debugger/editorDebug';
import { asm6502Highlight, asm6502Language } from './asm6502';
import { toLintDiagnostics } from './diagnostics';
import { registerInserter, type InsertResult } from './insert';
import { listingGutter, setListing } from './listingGutter';

interface Props {
  /** Name of the file being edited; switching it swaps the editor state. */
  file: string;
  /** The file's text. Used when the file is first shown, or when it changes from outside. */
  text: string;
  onChange: (file: string, text: string) => void;
  /** Gutter text per line, from listingLabels(). */
  listing: Map<number, string>;
  diagnostics: readonly Diagnostic[];
  /** Ctrl/Cmd+Enter. */
  onRun: () => void;
  /** Breakpoint lines of this file (1-based). */
  breakpoints?: readonly number[];
  /** The editor moved or toggled breakpoints in `file`. */
  onBreakpoints?: (file: string, lines: number[]) => void;
  /** Lines of this file that have code (null: unknown). */
  codeLines?: ReadonlySet<number> | null;
  /** The paused line, its note and the cycle counts. */
  debugView?: DebugView;
  /** A provided file the learner can read but not change (T-071). Breakpoints still work. */
  readOnly?: boolean;
}

/** Per editor view: whether the file shown is read-only. */
const readOnlyConf = new Compartment();
const readOnlyExt = (on: boolean): Extension => [
  EditorState.readOnly.of(on),
  EditorView.contentAttributes.of({ 'aria-readonly': String(on) }),
];

const NO_BREAKPOINTS: readonly number[] = [];
const NO_DEBUG_VIEW: DebugView = { line: null, note: null, cycles: new Map() };
const ignore = () => {};

const theme = EditorView.theme(
  {
    '&': { height: '100%', backgroundColor: 'var(--ed-bg)', color: 'var(--text)' },
    '.cm-scroller': { font: '13px/21px var(--mono)' },
    '.cm-content': { padding: '8px 0', caretColor: 'var(--text)' },
    '.cm-gutters': { backgroundColor: 'var(--ed-bg)', border: 'none', color: 'var(--ed-gutter)' },
    '.cm-lineNumbers .cm-gutterElement': { minWidth: '38px', padding: '0 10px 0 0' },
    '.cm-listing-gutter .cm-gutterElement': {
      color: 'var(--ed-addr)',
      fontSize: '11.5px',
      padding: '0 14px 0 0',
      whiteSpace: 'pre',
    },
    '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'rgba(255,255,255,0.03)' },
    '&.cm-focused .cm-cursor': { borderLeftColor: 'var(--text)' },
    '&.cm-focused .cm-selectionBackground, .cm-selectionBackground': {
      backgroundColor: 'var(--accent-bg) !important',
    },
    '.cm-tooltip': { backgroundColor: 'var(--panel2)', border: '1px solid var(--line)' },
    '.cm-diagnostic': { whiteSpace: 'pre-wrap', fontFamily: 'var(--sans)' },
  },
  { dark: true },
);

/**
 * Sets `--ed-gutters` on the editor to the gutters' width, so the paused note can fit what is left
 * of the editor's visible width beside them (T-024).
 */
const gutterWidth = EditorView.updateListener.of((u) => {
  if (!u.geometryChanged && !u.docChanged) return;
  u.view.requestMeasure({
    key: 'ed-gutters',
    read: (v) => v.dom.querySelector<HTMLElement>('.cm-gutters')?.offsetWidth ?? 0,
    write: (w, v) => v.dom.style.setProperty('--ed-gutters', `${w}px`),
  });
});

interface Callbacks {
  onChange: (file: string, text: string) => void;
  onRun: () => void;
  onBreakpoints: (file: string, lines: number[]) => void;
  /** The file the view shows now. */
  file: string;
}

function editorExtensions(cb: { current: Callbacks }): Extension[] {
  return [
    debuggerExtension((lines) => cb.current.onBreakpoints(cb.current.file, lines)),
    lineNumbers({ domEventHandlers: lineNumberToggle }),
    listingGutter(),
    cyclesGutter,
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    highlightActiveLine(),
    asm6502Language,
    asm6502Highlight,
    keymap.of([
      {
        key: 'Mod-Enter',
        run: () => {
          cb.current.onRun();
          return true;
        },
      },
      ...defaultKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) cb.current.onChange(cb.current.file, u.state.doc.toString());
    }),
    gutterWidth,
    readOnlyConf.of(readOnlyExt(false)),
    theme,
  ];
}

export function CodeEditor(props: Props) {
  const { file, text, onChange, listing, diagnostics, onRun, readOnly = false } = props;
  const { onBreakpoints = ignore, breakpoints = NO_BREAKPOINTS, codeLines = null } = props;
  const debugView = props.debugView ?? NO_DEBUG_VIEW;
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const callbacks = useRef<Callbacks>({ onChange, onRun, onBreakpoints, file });
  const pausedLine = useRef<number | null>(null);
  /** Editor state of each file not on screen, so switching tabs keeps undo history. */
  const states = useRef(new Map<string, EditorState>());
  const extensions = useRef<Extension[] | null>(null);

  useEffect(() => {
    callbacks.current.onChange = onChange;
    callbacks.current.onRun = onRun;
    callbacks.current.onBreakpoints = onBreakpoints;
  });

  // Create the view once; switch files, or take text that changed from outside (Reset to starter).
  useEffect(() => {
    extensions.current ??= editorExtensions(callbacks);
    const stateFor = (name: string, content: string) => {
      const saved = states.current.get(name);
      if (saved && saved.doc.toString() === content) return saved;
      return EditorState.create({ doc: content, extensions: extensions.current! });
    };
    const v = view.current;
    if (!v) {
      callbacks.current.file = file;
      view.current = new EditorView({ parent: host.current!, state: stateFor(file, text) });
    } else if (callbacks.current.file !== file) {
      states.current.set(callbacks.current.file, v.state);
      callbacks.current.file = file;
      v.setState(stateFor(file, text));
    } else if (v.state.doc.toString() !== text) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: text } });
    }
  }, [file, text]);

  // Read-only follows the file shown (its saved state may have been made for another setting).
  useEffect(() => {
    const v = view.current;
    if (!v || v.state.readOnly === readOnly) return;
    v.dispatch({ effects: readOnlyConf.reconfigure(readOnlyExt(readOnly)) });
  }, [readOnly, file]);

  useEffect(
    () => () => {
      view.current?.destroy();
      view.current = null;
    },
    [],
  );

  // Tools in the C64 pane insert text at the cursor (T-074, ./insert.ts).
  useEffect(() => registerInserter((t) => insertLines(view.current, t)), []);

  // Gutter and squiggles follow the latest assembly.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch(setDiagnostics(v.state, toLintDiagnostics(diagnostics, file, v.state.doc)));
    v.dispatch({ effects: setListing.of(listing) });
  }, [listing, diagnostics, file]);

  // Breakpoints come from the app (they persist); the editor reports when it moves them.
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    const cur = breakpointLines(v.state);
    if (cur.length !== breakpoints.length || cur.some((l, i) => l !== breakpoints[i])) {
      v.dispatch({ effects: setBreakpointLines.of(breakpoints) });
    }
  }, [breakpoints, file]);

  useEffect(() => {
    const v = view.current;
    if (!v) return;
    v.dispatch({ effects: [setCodeLines.of(codeLines), setDebugView.of(debugView)] });
    const line = debugView.line;
    if (line !== null && line !== pausedLine.current && line <= v.state.doc.lines) {
      v.dispatch({
        effects: EditorView.scrollIntoView(v.state.doc.line(line).from, {
          y: 'nearest',
          yMargin: 80,
        }),
      });
    }
    pausedLine.current = line;
  }, [debugView, codeLines, file]);

  return <div className="ed" ref={host} data-file={file} />;
}

/** Insert whole lines at the cursor without splitting a line, select them and focus (./insert.ts). */
export function insertLines(v: EditorView | null, text: string): InsertResult {
  if (!v) return 'no-editor';
  if (v.state.readOnly) return 'read-only';
  const lines = text.endsWith('\n') ? text : text + '\n';
  const head = v.state.selection.main.head;
  const line = v.state.doc.lineAt(head);
  let from: number;
  let insert: string;
  if (head === line.from) {
    from = line.from;
    insert = lines;
  } else if (line.number < v.state.doc.lines) {
    from = line.to + 1;
    insert = lines;
  } else {
    from = line.to;
    insert = '\n' + lines.replace(/\n$/, '');
  }
  const start = insert.startsWith('\n') ? from + 1 : from;
  v.dispatch({
    changes: { from, insert },
    selection: { anchor: start, head: from + insert.length },
    scrollIntoView: true,
    userEvent: 'input.paste',
  });
  v.focus();
  return 'inserted';
}
