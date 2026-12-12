// @vitest-environment jsdom
// The editor's file tabs (T-071): the entry file and library files cannot be renamed or deleted,
// library files are read-only, and new names are checked before they are used.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { assemble } from '../../assembler';
import { removeFile, renameFile, validFileName, type Project } from '../project';
import { EditorPane } from './EditorPane';

afterEach(cleanup);
beforeAll(() => {
  const empty = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  Range.prototype.getClientRects ??= empty;
  Range.prototype.getBoundingClientRect ??= () => new DOMRect();
});

const project: Project = {
  files: { 'main.asm': '* = $0810\n rts\n', 'ball.asm': '; ball\n', 'names.asm': 'X = 1\n' },
  active: 'main.asm',
  readOnly: ['names.asm'],
};

function renderPane(p: Project = project) {
  const props = {
    onText: vi.fn(),
    onSelect: vi.fn(),
    onAddFile: vi.fn(),
    onRemoveFile: vi.fn(),
    onRenameFile: vi.fn(),
  };
  render(
    <EditorPane
      project={p}
      assembly={{ result: assemble(p.files, 'main.asm'), ms: 1 }}
      {...props}
      onResetToStarter={() => {}}
      onAssembleRun={() => {}}
      canRun
      runNote={null}
    />,
  );
  return props;
}

describe('file tabs', () => {
  it('lists the files, the library marked read-only, and offers delete only for other files', () => {
    renderPane();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'main.asm',
      'ball.asm',
      'names.asm read-only',
    ]);
    expect(screen.queryByRole('button', { name: 'Delete main.asm' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete names.asm' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete ball.asm' })).toBeTruthy();
    // Rename is offered on the open tab only.
    expect(screen.queryByRole('button', { name: 'Rename ball.asm' })).toBeNull();
  });

  it('shows a library file read-only', () => {
    renderPane({ ...project, active: 'names.asm' });
    expect(document.querySelector('.cm-content')!.getAttribute('aria-readonly')).toBe('true');
  });

  it('renames with a checked name, and refuses a name in use', () => {
    const props = renderPane({ ...project, active: 'ball.asm' });
    fireEvent.click(screen.getByRole('button', { name: 'Rename ball.asm' }));
    const input = screen.getByRole('textbox', { name: 'New name for ball.asm' });
    fireEvent.change(input, { target: { value: 'names.asm' } });
    fireEvent.submit(input);
    expect(props.onRenameFile).not.toHaveBeenCalled();
    expect(screen.getByText('names.asm already exists')).toBeTruthy();
    fireEvent.change(input, { target: { value: 'paddle.asm' } });
    fireEvent.submit(input);
    expect(props.onRenameFile).toHaveBeenCalledWith('ball.asm', 'paddle.asm');
  });

  it('adds a file with a valid name only', () => {
    const props = renderPane();
    fireEvent.click(screen.getByRole('button', { name: 'Add a file' }));
    const input = screen.getByRole('textbox', { name: 'New file name' });
    fireEvent.change(input, { target: { value: 'bad name' } });
    fireEvent.submit(input);
    expect(props.onAddFile).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'sub/irq.asm' } });
    fireEvent.submit(input);
    expect(props.onAddFile).toHaveBeenCalledWith('sub/irq.asm');
  });
});

describe('project helpers', () => {
  it('renames in place and removes, keeping the tab order', () => {
    const files = { 'a.asm': '1', 'b.asm': '2', 'c.asm': '3' };
    expect(Object.keys(renameFile(files, 'b.asm', 'z.asm'))).toEqual(['a.asm', 'z.asm', 'c.asm']);
    expect(Object.keys(removeFile(files, 'b.asm'))).toEqual(['a.asm', 'c.asm']);
    expect(validFileName('/x.asm', files)).toMatch(/^Use letters/);
    expect(validFileName('x.ASM', files)).toMatch(/^Use letters/);
    expect(validFileName(' d.asm ', files)).toBeNull();
  });
});
