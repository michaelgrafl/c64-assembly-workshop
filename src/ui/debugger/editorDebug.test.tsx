// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { assemble } from '../../assembler';
import type { CpuState } from '../../emulator';
import type { MachineStatus } from '../../runtime/protocol';
import { CodeEditor } from '../editor/CodeEditor';
import { labelLookup } from './disasm';
import {
  breakpointLines,
  debuggerExtension,
  setBreakpointLines,
  setDebugView,
  toggleBreakpoint,
} from './editorDebug';
import {
  breakpointAddresses,
  instructionAddresses,
  lineAddresses,
  pausedNote,
  sameFiles,
} from './useDebugger';

afterEach(cleanup);
beforeAll(() => {
  const empty = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getClientRects ??= empty;
  Range.prototype.getBoundingClientRect ??= () => new DOMRect();
});

const COLOUR = `; 2.4
        * = $0810
        ldx #40
colour: lda #$01
        sta $d800,x
        dex
        bne colour
        rts
`;

function view(doc: string, onBreakpoints = vi.fn()) {
  const v = new EditorView({
    state: EditorState.create({ doc, extensions: debuggerExtension(onBreakpoints) }),
    parent: document.body,
  });
  return { v, onBreakpoints };
}

describe('breakpoints in the editor', () => {
  it('toggle, follow edits above them, and report every change', () => {
    const { v, onBreakpoints } = view(COLOUR);
    v.dispatch({ effects: toggleBreakpoint.of(v.state.doc.line(7).from) });
    expect(breakpointLines(v.state)).toEqual([7]);
    expect(onBreakpoints).toHaveBeenLastCalledWith([7]);
    // A new line above moves the breakpoint down with its line.
    v.dispatch({ changes: { from: 0, insert: '; new\n' } });
    expect(breakpointLines(v.state)).toEqual([8]);
    expect(onBreakpoints).toHaveBeenLastCalledWith([8]);
    v.dispatch({ effects: toggleBreakpoint.of(v.state.doc.line(8).from) });
    expect(breakpointLines(v.state)).toEqual([]);
    v.dispatch({ effects: setBreakpointLines.of([3, 1, 3, 99]) });
    expect(breakpointLines(v.state)).toEqual([1, 3]);
    v.destroy();
  });

  it('shows the paused line and its note, and drops them when the text changes', () => {
    const { v } = view(COLOUR);
    v.dispatch({
      effects: setDebugView.of({
        line: 7,
        note: { title: 'Paused here.', text: 'Next: Z = 1 → the branch is not taken.' },
        cycles: new Map([[7, { text: '3/2', title: '' }]]),
      }),
    });
    expect(v.dom.querySelector('.cm-paused-line')?.textContent).toContain('bne colour');
    expect(v.dom.querySelector('.cm-paused-note')?.textContent).toBe(
      'Paused here. Next: Z = 1 → the branch is not taken.',
    );
    v.dispatch({ changes: { from: 0, insert: 'x' } });
    expect(v.dom.querySelector('.cm-paused-line')).toBeNull();
    expect(v.dom.querySelector('.cm-paused-note')).toBeNull();
    v.destroy();
  });
});

describe('CodeEditor with breakpoints from the app', () => {
  it('shows them and reports a toggle', async () => {
    const onBreakpoints = vi.fn();
    const { container } = render(
      <CodeEditor
        file="row.asm"
        text={COLOUR}
        listing={new Map()}
        diagnostics={[]}
        onChange={vi.fn()}
        onRun={vi.fn()}
        breakpoints={[7]}
        onBreakpoints={onBreakpoints}
      />,
    );
    await waitFor(() => expect(container.querySelectorAll('.cm-bp').length).toBeGreaterThan(1));
    expect(onBreakpoints).toHaveBeenCalledWith('row.asm', [7]);
  });
});

describe('source lines and addresses', () => {
  const r = assemble({ 'row.asm': COLOUR }, 'row.asm');

  it('maps lines with code (and label lines) to addresses', () => {
    const a = lineAddresses(r.listing);
    expect(a.get('row.asm\n3')).toBe(0x0810);
    expect(a.get('row.asm\n7')).toBe(0x0818); // bne colour
    expect(a.has('row.asm\n1')).toBe(false); // comment
    expect(breakpointAddresses({ 'row.asm': [7, 1, 8] }, r)).toEqual([0x0818, 0x081a]);
    expect(instructionAddresses(r.listing)).toEqual([
      0x0810, 0x0812, 0x0814, 0x0817, 0x0818, 0x081a,
    ]);
  });

  it('notices edited files', () => {
    expect(sameFiles({ a: '1' }, { a: '1' })).toBe(true);
    expect(sameFiles({ a: '1' }, { a: '2' })).toBe(false);
    expect(sameFiles({ a: '1' }, { a: '1', b: '' })).toBe(false);
  });

  it('writes the lesson 2.4 note as in the mockup', () => {
    const cpu: CpuState = {
      a: 1,
      x: 0,
      y: 0,
      sp: 0xf7,
      pc: 0x0818,
      flags: 0x33,
      cycles: 100,
      atBoundary: true,
    };
    const status = {
      running: false,
      stop: 'step',
      cpu,
      baseCpu: { ...cpu, pc: 0x0817, x: 1, flags: 0x31, cycles: 98 },
      debug: {
        next: new Uint8Array([0xd0, 0xf9, 0x60]),
        back: 1,
        goal: null,
        traceVersion: 1,
        lastMove: { kind: 'into', stop: 'step', cycles: 2, instructions: 1, interrupts: 0 },
      },
    } as unknown as MachineStatus;
    const note = pausedNote(status, () => null, labelLookup(r.labels), true);
    expect(note).toEqual({
      title: 'Paused here.',
      text: 'Changed: X = $00, Z = 1. Next: Z = 1 → the branch is not taken: the CPU goes on at $081A.',
    });
    expect(
      pausedNote(
        { ...status, stop: 'breakpoint' },
        () => null,
        () => null,
        true,
      ).title,
    ).toBe('Breakpoint.');
    // T-040: a breakpoint that stopped because its condition held says which.
    expect(
      pausedNote(
        { ...status, stop: 'breakpoint' },
        () => null,
        () => null,
        true,
        {
          register: 'x',
          op: '=',
          value: 0x27,
        },
      ).title,
    ).toBe('Breakpoint, X = $27.');
  });
});
