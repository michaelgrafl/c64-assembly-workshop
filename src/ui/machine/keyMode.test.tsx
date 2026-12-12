// @vitest-environment jsdom
// T-066: the Keys menu of the C64 pane: set by the exercise, remembered per exercise, and keys
// reach the joysticks only while the C64 screen has focus.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadCourse } from '../../course';
import { loadFixtures } from '../../course/fixtures';
import { JOY_DOWN, JOY_FIRE, JOY_LEFT, JOY_RIGHT, JOY_UP } from '../../emulator';
import type { MachineClient } from '../../runtime/client';
import { MachinePane, type ExerciseKeys } from '../panes/MachinePane';
import { Workbench } from '../Workbench';
import {
  KEY_CHOICES_STORAGE,
  joystickKey,
  keyModeNote,
  loadKeyChoice,
  saveKeyChoice,
} from './keyMode';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const key = (k: string, code = '', metaKey = false) => ({ key: k, code, metaKey });

describe('joystickKey', () => {
  it('sends nothing to a joystick with the C64 keyboard', () => {
    expect(joystickKey('keyboard', key('ArrowUp', 'ArrowUp'), false)).toBeNull();
    expect(joystickKey('keyboard', key(' ', 'Space'), false)).toBeNull();
  });

  it('joystick: arrows and space or Ctrl move joystick 2, other keys type', () => {
    expect(joystickKey('joystick', key('ArrowUp'), false)).toEqual({ port: 2, bit: JOY_UP });
    expect(joystickKey('joystick', key('ArrowDown'), false)).toEqual({ port: 2, bit: JOY_DOWN });
    expect(joystickKey('joystick', key('ArrowLeft'), false)).toEqual({ port: 2, bit: JOY_LEFT });
    expect(joystickKey('joystick', key('ArrowRight'), false)).toEqual({ port: 2, bit: JOY_RIGHT });
    expect(joystickKey('joystick', key(' ', 'Space'), false)).toEqual({ port: 2, bit: JOY_FIRE });
    expect(joystickKey('joystick', key('Control', 'ControlLeft'), false)).toEqual({
      port: 2,
      bit: JOY_FIRE,
    });
    expect(joystickKey('joystick', key('w', 'KeyW'), false)).toBeNull();
    expect(joystickKey('joystick', key('ArrowUp', 'ArrowUp', true), false)).toBeNull();
  });

  it('joystick, when the program reads the SPACE key: SPACE types, Ctrl is fire', () => {
    expect(joystickKey('joystick', key(' ', 'Space'), true)).toBeNull();
    expect(joystickKey('joystick', key('Control', 'ControlRight'), true)).toEqual({
      port: 2,
      bit: JOY_FIRE,
    });
  });

  it('two joysticks: W A S D and left Shift move joystick 1, arrows and right Shift joystick 2', () => {
    const two = (k: string, code: string) => joystickKey('two-joysticks', key(k, code), false);
    expect(two('w', 'KeyW')).toEqual({ port: 1, bit: JOY_UP });
    expect(two('S', 'KeyS')).toEqual({ port: 1, bit: JOY_DOWN });
    expect(two('q', 'KeyA')).toEqual({ port: 1, bit: JOY_LEFT }); // AZERTY: the key where A is
    expect(two('d', 'KeyD')).toEqual({ port: 1, bit: JOY_RIGHT });
    expect(two('Shift', 'ShiftLeft')).toEqual({ port: 1, bit: JOY_FIRE });
    expect(two('ArrowLeft', 'ArrowLeft')).toEqual({ port: 2, bit: JOY_LEFT });
    expect(two('Shift', 'ShiftRight')).toEqual({ port: 2, bit: JOY_FIRE });
    // No Ctrl (Ctrl+W closes the tab), and SPACE types.
    expect(two('Control', 'ControlLeft')).toBeNull();
    expect(two(' ', 'Space')).toBeNull();
  });

  it('a note says the keys and how to get the keyboard back', () => {
    expect(keyModeNote('keyboard', false)).toBe('');
    expect(keyModeNote('joystick', false)).toMatch(/^Joystick 2: arrows, space for fire\./);
    expect(keyModeNote('joystick', true)).toMatch(/arrows, Ctrl for fire/);
    for (const mode of ['joystick', 'two-joysticks'] as const) {
      expect(keyModeNote(mode, false)).toMatch(/Keys menu: C64 keyboard/);
    }
  });
});

describe('remembered choices', () => {
  it('keeps only choices that differ from the exercise', () => {
    saveKeyChoice('5.1/run', 'keyboard', 'joystick');
    saveKeyChoice('2.3/run', 'joystick', 'keyboard');
    expect(loadKeyChoice('5.1/run')).toBe('keyboard');
    expect(loadKeyChoice('2.3/run')).toBe('joystick');
    saveKeyChoice('5.1/run', 'joystick', 'joystick');
    expect(loadKeyChoice('5.1/run')).toBeNull();
    expect(JSON.parse(localStorage.getItem(KEY_CHOICES_STORAGE)!)).toEqual({
      '2.3/run': 'joystick',
    });
  });

  it('ignores damaged storage', () => {
    localStorage.setItem(KEY_CHOICES_STORAGE, '{"5.1/run": "piano", "5.2/run": "joystick"');
    expect(loadKeyChoice('5.2/run')).toBeNull();
    localStorage.setItem(KEY_CHOICES_STORAGE, '{"5.1/run": "piano", "5.2/run": "joystick"}');
    expect(loadKeyChoice('5.1/run')).toBeNull();
    expect(loadKeyChoice('5.2/run')).toBe('joystick');
  });
});

const keysMenu = () => screen.getByLabelText('Keys') as HTMLSelectElement;

describe('the Keys menu when a lesson opens', () => {
  it('an exercise with keys: joystick opens with joystick 2', () => {
    const lesson = loadFixtures().find((l) => l.id === '5.90')!;
    render(<Workbench lesson={lesson} />);
    expect(keysMenu().value).toBe('joystick');
    expect(keysMenu().className).toBe('on');
    expect(screen.getByTestId('key-note').textContent).toMatch(/^Joystick 2: arrows, space/);
  });

  it('a lesson without it opens with the C64 keyboard and no note', () => {
    const lesson = loadCourse().find((l) => l.id === '2.3')!;
    render(<Workbench lesson={lesson} />);
    expect(keysMenu().value).toBe('keyboard');
    expect(screen.queryByTestId('key-note')).toBeNull();
  });
});

function fakeClient() {
  const call = vi.fn<(req: { op: string }) => Promise<unknown>>(() => Promise.resolve({}));
  const client = {
    lastFrame: null,
    call,
    run: () => Promise.resolve(),
    onFrame: () => () => {},
    onStatus: () => () => {},
    read: () => Promise.resolve(new Uint8Array()),
  } as unknown as MachineClient;
  const joystick = () =>
    call.mock.calls.map((c) => c[0]).filter((r) => r.op === 'setJoystick') as unknown as {
      port: number;
      mask: number;
    }[];
  return { client, call, joystick };
}

function pane(keys: ExerciseKeys) {
  const fake = fakeClient();
  const machine = { client: fake.client, phase: 'ready' as const, error: null, status: null };
  const r = render(
    <>
      <textarea aria-label="Editor" />
      <MachinePane machine={machine} labels={{}} keys={keys} />
    </>,
  );
  const shown = (k: ExerciseKeys) =>
    r.rerender(
      <>
        <textarea aria-label="Editor" />
        <MachinePane machine={machine} labels={{}} keys={k} />
      </>,
    );
  return { ...fake, shown };
}

const JOY_EXERCISE: ExerciseKeys = { scope: '5.90/run', mode: 'joystick', spaceIsKey: false };

describe('keys and the joysticks', () => {
  it('reach joystick 2 only while the C64 screen has focus', () => {
    const { joystick } = pane(JOY_EXERCISE);
    const editor = screen.getByLabelText('Editor');
    editor.focus();
    fireEvent.keyDown(editor, { key: 'ArrowUp', code: 'ArrowUp' });
    fireEvent.keyDown(editor, { key: ' ', code: 'Space' });
    expect(joystick()).toEqual([]);

    const scr = screen.getByRole('img', { name: /C64 screen/ });
    scr.focus();
    fireEvent.keyDown(scr, { key: 'ArrowUp', code: 'ArrowUp' });
    fireEvent.keyDown(scr, { key: ' ', code: 'Space' });
    fireEvent.keyUp(scr, { key: 'ArrowUp', code: 'ArrowUp' });
    expect(joystick()).toEqual([
      { op: 'setJoystick', port: 2, mask: JOY_UP },
      { op: 'setJoystick', port: 2, mask: JOY_UP | JOY_FIRE },
      { op: 'setJoystick', port: 2, mask: JOY_FIRE },
    ]);
    // Leaving the screen lets go of the joystick.
    fireEvent.blur(scr);
    expect(joystick().at(-1)).toEqual({ op: 'setJoystick', port: 2, mask: 0 });
  });

  it('two joysticks: W A S D moves joystick 1, the arrows joystick 2', () => {
    const { joystick } = pane({ ...JOY_EXERCISE, mode: 'two-joysticks' });
    const scr = screen.getByRole('img', { name: /C64 screen/ });
    fireEvent.keyDown(scr, { key: 'w', code: 'KeyW' });
    fireEvent.keyDown(scr, { key: 'ArrowDown', code: 'ArrowDown' });
    expect(joystick()).toEqual([
      { op: 'setJoystick', port: 1, mask: JOY_UP },
      { op: 'setJoystick', port: 2, mask: JOY_DOWN },
    ]);
    expect(screen.getByTestId('key-note').textContent).toMatch(/reads joystick 1 as keys too/);
  });

  it('the learner can switch back to the keyboard, and the choice is remembered', () => {
    const { joystick, call, shown } = pane(JOY_EXERCISE);
    fireEvent.change(keysMenu(), { target: { value: 'keyboard' } });
    expect(keysMenu().value).toBe('keyboard');
    expect(screen.queryByTestId('key-note')).toBeNull();
    const scr = screen.getByRole('img', { name: /C64 screen/ });
    fireEvent.keyDown(scr, { key: 'ArrowUp', code: 'ArrowUp' });
    expect(joystick()).toEqual([]);
    expect(call.mock.calls.map((c) => c[0].op)).toContain('keyDown');

    // Another exercise opens with its own setting; coming back finds the learner's choice.
    act(() => shown({ scope: '2.3/run', mode: 'keyboard', spaceIsKey: false }));
    expect(keysMenu().value).toBe('keyboard');
    act(() => shown({ scope: '5.91/run', mode: 'joystick', spaceIsKey: false }));
    expect(keysMenu().value).toBe('joystick');
    act(() => shown(JOY_EXERCISE));
    expect(keysMenu().value).toBe('keyboard');
  });

  it('when the program reads SPACE, the menu and the note say Ctrl is fire', () => {
    pane({ ...JOY_EXERCISE, spaceIsKey: true });
    const options = [...keysMenu().options].map((o) => o.textContent);
    expect(options).toEqual([
      'C64 keyboard',
      'Joystick 2 (arrows, Ctrl)',
      'Joysticks 1 and 2 (WASD, arrows)',
    ]);
    expect(screen.getByTestId('key-note').textContent).toMatch(/arrows, Ctrl for fire/);
  });
});
