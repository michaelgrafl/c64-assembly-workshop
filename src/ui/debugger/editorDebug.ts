// The debugger inside the CodeMirror editor: a breakpoint gutter, the paused line, the "paused
// here" note under it and the cycle count at the end of each instruction line.
import {
  RangeSet,
  RangeSetBuilder,
  StateEffect,
  StateField,
  type EditorState,
  type Extension,
} from '@codemirror/state';
import {
  Decoration,
  EditorView,
  gutter,
  gutterLineClass,
  GutterMarker,
  keymap,
  WidgetType,
  type DecorationSet,
} from '@codemirror/view';

// ---------------------------------------------------------------------------------------------
// Breakpoints: stored as positions, so they move with the text when lines are added above them.

class BreakpointMarker extends GutterMarker {
  constructor(readonly live: boolean) {
    super();
  }
  eq(other: GutterMarker) {
    return other instanceof BreakpointMarker && other.live === this.live;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = this.live ? 'cm-bp' : 'cm-bp dead';
    el.textContent = '●';
    el.title = this.live
      ? 'Breakpoint: the C64 stops before this line runs (click to remove)'
      : 'This line has no instruction, so this breakpoint never stops (click to remove)';
    return el;
  }
}
const LIVE = new BreakpointMarker(true);
const DEAD = new BreakpointMarker(false);

/** Toggle the breakpoint on the line that starts at `pos`. */
export const toggleBreakpoint = StateEffect.define<number>();
/** Replace all breakpoints with these 1-based lines. */
export const setBreakpointLines = StateEffect.define<readonly number[]>();
/** Lines (1-based) that have an instruction, so their breakpoints can stop (null: unknown). */
export const setCodeLines = StateEffect.define<ReadonlySet<number> | null>();

const codeLinesField = StateField.define<ReadonlySet<number> | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setCodeLines)) v = e.value;
    return v;
  },
});

export const breakpointField = StateField.define<RangeSet<BreakpointMarker>>({
  create: () => RangeSet.empty,
  update(set, tr) {
    const relevant = tr.effects.some((e) => e.is(toggleBreakpoint) || e.is(setBreakpointLines));
    if (!tr.docChanged && !relevant) return set;
    set = set.map(tr.changes);
    for (const e of tr.effects) {
      if (e.is(toggleBreakpoint)) {
        let has = false;
        set.between(e.value, e.value, () => {
          has = true;
        });
        set = has
          ? set.update({ filter: (from) => from !== e.value })
          : set.update({ add: [LIVE.range(e.value)] });
      } else if (e.is(setBreakpointLines)) {
        const doc = tr.state.doc;
        const lines = [...new Set(e.value)]
          .filter((l) => l >= 1 && l <= doc.lines)
          .sort((a, b) => a - b);
        set = RangeSet.of(lines.map((l) => LIVE.range(doc.line(l).from)));
      }
    }
    // Several breakpoints on one line (after joining lines) become one.
    const seen = new Set<number>();
    return set.update({
      filter: (from) => {
        const line = tr.state.doc.lineAt(from).number;
        if (seen.has(line)) return false;
        seen.add(line);
        return true;
      },
    });
  },
});

/** 1-based lines that have a breakpoint, in order. */
export function breakpointLines(state: EditorState): number[] {
  const out: number[] = [];
  const iter = state.field(breakpointField).iter();
  for (; iter.value; iter.next()) out.push(state.doc.lineAt(iter.from).number);
  return out;
}

function toggleAt(view: EditorView, pos: number): boolean {
  view.dispatch({ effects: toggleBreakpoint.of(view.state.doc.lineAt(pos).from) });
  return true;
}

const breakpointGutter = gutter({
  class: 'cm-bp-gutter',
  markers: (view) => {
    const code = view.state.field(codeLinesField);
    const b = new RangeSetBuilder<GutterMarker>();
    const iter = view.state.field(breakpointField).iter();
    for (; iter.value; iter.next()) {
      const live = !code || code.has(view.state.doc.lineAt(iter.from).number);
      b.add(iter.from, iter.from, live ? LIVE : DEAD);
    }
    return b.finish();
  },
  initialSpacer: () => LIVE,
  domEventHandlers: {
    mousedown: (view, line) => toggleAt(view, line.from),
  },
});

// ---------------------------------------------------------------------------------------------
// The paused line, its note and the cycle counts.

export interface PausedNote {
  /** "Paused here." / "Breakpoint." */
  title: string;
  text: string;
}

export interface DebugView {
  /** 1-based line the CPU is paused on, in this file; null if it is not on a line of it. */
  line: number | null;
  note: PausedNote | null;
  /** Cycle text per 1-based line ("3/2"), with its explanation. */
  cycles: ReadonlyMap<number, { text: string; title: string }>;
}

export const setDebugView = StateEffect.define<DebugView>();

class NoteWidget extends WidgetType {
  constructor(readonly note: PausedNote) {
    super();
  }
  eq(other: NoteWidget) {
    return other.note.title === this.note.title && other.note.text === this.note.text;
  }
  toDOM() {
    const el = document.createElement('div');
    el.className = 'cm-paused-note';
    el.setAttribute('role', 'note');
    el.setAttribute('data-testid', 'paused-note');
    const b = document.createElement('b');
    b.textContent = this.note.title;
    el.append(b, ' ', this.note.text);
    return el;
  }
  ignoreEvent() {
    return false;
  }
}

/** Cycle counts in their own gutter column, so they stay visible however long the lines are. */
class CyclesMarker extends GutterMarker {
  constructor(
    readonly text: string,
    readonly title: string,
  ) {
    super();
  }
  eq(other: GutterMarker) {
    return other instanceof CyclesMarker && other.text === this.text && other.title === this.title;
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = 'cm-cycles';
    el.textContent = this.text;
    el.title = this.title;
    return el;
  }
}

const pausedLine = Decoration.line({ class: 'cm-paused-line' });

interface DebugState {
  view: DebugView;
  deco: DecorationSet;
}

function decorate(state: EditorState, v: DebugView): DecorationSet {
  const doc = state.doc;
  const ranges = [];
  if (v.line !== null && v.line >= 1 && v.line <= doc.lines) {
    const l = doc.line(v.line);
    ranges.push(pausedLine.range(l.from));
    if (v.note) {
      ranges.push(
        Decoration.widget({ widget: new NoteWidget(v.note), block: true, side: 1 }).range(l.to),
      );
    }
  }
  return Decoration.set(ranges, true);
}

const EMPTY: DebugView = { line: null, note: null, cycles: new Map() };

const debugField = StateField.define<DebugState>({
  create: () => ({ view: EMPTY, deco: Decoration.none }),
  update(s, tr) {
    let next = s;
    for (const e of tr.effects) {
      if (e.is(setDebugView)) next = { view: e.value, deco: decorate(tr.state, e.value) };
    }
    // Text edited while paused: the numbers no longer belong to the lines, so drop them until
    // the next assembly says what the lines are.
    if (next === s && tr.docChanged) return { view: EMPTY, deco: Decoration.none };
    return next;
  },
  provide: (f) => EditorView.decorations.from(f, (s) => s.deco),
});

/** Add after the listing gutter. */
export const cyclesGutter = gutter({
  class: 'cm-cycles-gutter',
  markers: (view) => {
    const doc = view.state.doc;
    const cycles = [...view.state.field(debugField).view.cycles]
      .filter(([l]) => l >= 1 && l <= doc.lines)
      .sort((a, b) => a[0] - b[0]);
    return RangeSet.of(
      cycles.map(([l, c]) => new CyclesMarker(c.text, c.title).range(doc.line(l).from)),
    );
  },
  initialSpacer: () => new CyclesMarker('3/2', ''),
});

class PausedGutterMarker extends GutterMarker {
  elementClass = 'cm-paused-gutter';
}
const PAUSED_GUTTER = new PausedGutterMarker();

const pausedGutterClass = gutterLineClass.compute([debugField], (state) => {
  const line = state.field(debugField).view.line;
  if (line === null || line < 1 || line > state.doc.lines) return RangeSet.empty;
  return RangeSet.of([PAUSED_GUTTER.range(state.doc.line(line).from)]);
});

/** Toggle the breakpoint on a clicked line number, too. */
export const lineNumberToggle = {
  mousedown: (view: EditorView, line: { from: number }) => toggleAt(view, line.from),
};

/** Breakpoints, the paused line and cycle counts. `onBreakpoints` hears every change. */
export function debuggerExtension(onBreakpoints: (lines: number[]) => void): Extension {
  return [
    breakpointField,
    codeLinesField,
    breakpointGutter,
    debugField,
    pausedGutterClass,
    keymap.of([
      {
        key: 'F9',
        run: (view) => toggleAt(view, view.state.selection.main.head),
      },
    ]),
    EditorView.updateListener.of((u) => {
      if (u.startState.field(breakpointField) !== u.state.field(breakpointField)) {
        onBreakpoints(breakpointLines(u.state));
      }
    }),
  ];
}
