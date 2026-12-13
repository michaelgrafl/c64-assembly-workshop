// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { assemble } from '../../assembler';
import { STARTER } from '../project';
import { CodeEditor } from './CodeEditor';
import { listingLabels } from './listingGutter';

afterEach(cleanup);

// jsdom has no layout; CodeMirror measures text ranges for the selection layer.
beforeAll(() => {
  const empty = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getClientRects ??= empty;
  Range.prototype.getBoundingClientRect ??= () => new DOMRect();
});

const ROW = STARTER.files['row.asm']!;

describe('listingLabels', () => {
  it('gives address and bytes for the lesson 2.3 program', () => {
    const labels = listingLabels(assemble({ 'row.asm': ROW }, 'row.asm').listing, 'row.asm');
    expect(Object.fromEntries(labels)).toEqual({
      4: '0810  A2 00',
      5: '0812  A9 51',
      6: '0814  9D 00 04',
      7: '0817  E8',
      8: '0818  E0 28',
      9: '081A  D0 F6',
      10: '081C  60',
    });
  });

  it('elides long data, shows a lone label address, skips constants and other files', () => {
    const files = {
      'main.asm': '* = $c000\nWIDTH = 40\ntable:\n.byte 1, 2, 3, 4, 5\n.include "lib.asm"\n',
      'lib.asm': 'rts\n',
    };
    const r = assemble(files, 'main.asm');
    expect(r.ok).toBe(true);
    expect(Object.fromEntries(listingLabels(r.listing, 'main.asm'))).toEqual({
      3: 'C000',
      4: 'C000  01 02 03 …',
    });
    expect(Object.fromEntries(listingLabels(r.listing, 'lib.asm'))).toEqual({ 1: 'C005  60' });
  });
});

describe('CodeEditor gutter', () => {
  const props = {
    onChange: vi.fn(),
    onRun: vi.fn(),
    diagnostics: [],
  };

  it('shows the listing next to the source lines', async () => {
    const listing = listingLabels(assemble({ 'row.asm': ROW }, 'row.asm').listing, 'row.asm');
    const { container } = render(
      <CodeEditor {...props} file="row.asm" text={ROW} listing={listing} />,
    );
    await waitFor(() => {
      const gutter = container.querySelector('.cm-listing-gutter');
      expect(gutter?.textContent).toContain('0814  9D 00 04');
    });
    // Each marker sits on its source line: same order as the line numbers 4-10.
    const cells = [
      ...container.querySelectorAll<HTMLElement>('.cm-listing-gutter .cm-gutterElement'),
    ]
      .filter((e) => e.style.visibility !== 'hidden') // the width spacer
      .map((e) => e.textContent)
      .filter((t) => t && /^[0-9A-F]{4}/.test(t));
    expect(cells).toEqual([...listing.values()]);
  });

  it('puts the bytes in a span of their own and in the title, for a narrow editor (T-064)', async () => {
    const listing = new Map([
      [1, 'C000'],
      [2, '0814  9D 00 04'],
    ]);
    const { container } = render(
      <CodeEditor {...props} file="main.asm" text={'table:\n sta $0400,x\n'} listing={listing} />,
    );
    await waitFor(() => expect(container.querySelector('.cm-bytes')).not.toBeNull());
    const marks = [...container.querySelectorAll<HTMLElement>('.cm-listing-gutter span[title]')];
    const shown = marks.filter(
      (m) => m.closest<HTMLElement>('.cm-gutterElement')!.style.visibility !== 'hidden',
    );
    expect(
      shown.map((m) => [
        m.title,
        m.querySelector('.cm-addr')?.textContent,
        m.querySelector('.cm-bytes')?.textContent ?? null,
      ]),
    ).toEqual([
      ['$C000', 'C000', null],
      ['$0814: 9D 00 04', '0814', '  9D 00 04'],
    ]);
  });

  it('underlines errors from the assembler', async () => {
    const src = '* = $c000\n lda #$100\n';
    const r = assemble({ 'main.asm': src }, 'main.asm');
    expect(r.ok).toBe(false);
    const { container } = render(
      <CodeEditor
        {...props}
        file="main.asm"
        text={src}
        listing={new Map()}
        diagnostics={r.diagnostics}
      />,
    );
    await waitFor(() => expect(container.querySelector('.cm-lintRange-error')).not.toBeNull());
  });

  it('runs on Ctrl+Enter', () => {
    const onRun = vi.fn();
    const { container } = render(
      <CodeEditor {...props} onRun={onRun} file="row.asm" text={ROW} listing={new Map()} />,
    );
    const content = container.querySelector('.cm-content')!;
    content.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
    );
    expect(onRun).toHaveBeenCalledOnce();
  });
});
