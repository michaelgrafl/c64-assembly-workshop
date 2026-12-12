import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  CYCLES_PER_FRAME,
  FIRST_VISIBLE_LINE,
  LINES_PER_FRAME,
  SCREEN_HEIGHT,
} from '../../emulator';
import type { MachineStatus, MemoryRange } from '../../runtime/protocol';
import { HISTORY_MAX_MOVES } from '../../runtime/debug';
import type { DebuggerState } from '../debugger/useDebugger';
import { hex4 } from '../machine/format';
import { Registers } from '../machine/Registers';
import {
  keyModeLabel,
  keyModeNote,
  keyModeOptions,
  useKeyMode,
  type KeyMode,
} from '../machine/keyMode';
import { SoundControl } from '../machine/SoundControl';
import { Screen, type ScreenView } from '../machine/Screen';
import { audioOut, type MachineState } from '../machine/useMachine';
import {
  DEFAULT_SCREEN_WIDTH,
  MIN_TOOL_HEIGHT,
  fitScreenWidth,
  loadScreenWidth,
  minScreenWidth,
  saveScreenWidth,
  screenWidthAt,
} from '../machine/screenSize';
import { Splitter } from '../Splitter';
import { ToolTabs } from '../tools/ToolTabs';

export const SPEEDS = [0.25, 0.5, 1, 2, 4];

const GOAL_TEXT = {
  into: 'running the interrupt to its end',
  over: 'running the subroutine until it returns',
  source: 'running until the CPU reaches your code',
  return: 'running until your program’s last rts',
  out: 'running until this subroutine returns',
  step: 'stepping',
  frame: 'running a frame',
} as const;

/** One line that says what the machine is doing. */
export function machineSummary(s: MachineStatus | null): string {
  if (!s) return '';
  if (s.running && s.debug?.goal) return `${GOAL_TEXT[s.debug.goal]}… (❚❚ stops it)`;
  if (s.running) return s.fps ? `running · ${s.fps.toFixed(1)} fps` : 'running';
  const at = `$${hex4(s.cpu.pc)}`;
  switch (s.stop) {
    case 'breakpoint':
      return `breakpoint at ${at}`;
    case 'jam':
      return `CPU jammed at ${at} (reset to recover)`;
    default:
      return `paused at ${at}`;
  }
}

/** The program the C64 runs has started and not yet returned to BASIC: "To rts" can go on. */
export function canRunToReturn(s: MachineStatus | null): boolean {
  return !!s?.program && s.program.sp !== null && !s.program.returned;
}

/** What the last debugger move did, for the status line. */
export function lastMoveText(s: MachineStatus | null): string {
  const m = s && !s.running ? s.debug?.lastMove : null;
  if (!m) return '';
  const what = {
    into: 'step',
    step: 'step',
    over: 'over',
    source: 'run to your code',
    return: 'to rts',
    out: 'out',
    frame: 'frame',
  }[m.kind];
  const parts = [`${m.cycles.toLocaleString('en')} cycle${m.cycles === 1 ? '' : 's'}`];
  if (m.kind !== 'into' && m.kind !== 'step' && m.instructions) {
    parts.push(`${m.instructions.toLocaleString('en')} instructions`);
  }
  if (m.interrupts) parts.push(`${m.interrupts} interrupt${m.interrupts === 1 ? '' : 's'} ran too`);
  return `last ${what}: ${parts.join(', ')}`;
}

/**
 * Paused, where the raster beam is and which picture the screen shows (T-022), or '' while
 * running. The VIC-II draws the picture line by line; paused mid-frame it has drawn this frame's
 * lines above the beam and still shows the last frame's below it.
 */
export function pausedPictureText(s: MachineStatus | null, view: ScreenView): string {
  if (!s || s.running || !s.raster) return '';
  const line = s.raster.line;
  const row = line - FIRST_VISIBLE_LINE;
  const where =
    row < 0
      ? `line ${line}, above the visible picture`
      : row >= SCREEN_HEIGHT
        ? `line ${line}, below the visible picture`
        : `line ${line} of ${LINES_PER_FRAME}`;
  if (view === 'now') {
    return (
      `Paused with the beam at ${where}. The picture shows memory as it is now; ` +
      'the C64 draws what changed when its beam gets there.'
    );
  }
  if (row < 0 || row >= SCREEN_HEIGHT) {
    return `Paused with the beam at ${where}. What you see is the last picture the C64 drew.`;
  }
  return (
    `Paused with the beam at ${where}. What the C64 has drawn so far: ` +
    'above the line this frame, below it still the last one.'
  );
}

/** Horizontal room the screen leaves in the pane (its margins). */
const SCREEN_MARGIN = 36;

/**
 * The screen's width (T-095): the learner's choice from the splitter above the tools, shown no
 * wider than the pane and no taller than leaves the open tool MIN_TOOL_HEIGHT.
 */
function useScreenWidth(pane: RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(loadScreenWidth);
  // The widest the screen may be and still leave the tool its minimum height. The screen's and
  // the tool's heights add up to the same whatever the screen's size, so this does not move when
  // the screen does.
  const [tallest, setTallest] = useState(Infinity);
  const raw = useRef(width);

  useEffect(() => saveScreenWidth(width), [width]);

  useEffect(() => {
    const el = pane.current;
    const screen = el?.querySelector<HTMLElement>('.c64');
    const tool = el?.querySelector<HTMLElement>('.toolpanel');
    if (!el || !screen || !tool || typeof ResizeObserver === 'undefined') return;
    const measure = () =>
      setTallest(screenWidthAt(screen.offsetHeight + tool.offsetHeight - MIN_TOOL_HEIGHT));
    const ro = new ResizeObserver(measure);
    ro.observe(screen);
    ro.observe(tool);
    measure();
    return () => ro.disconnect();
  }, [pane]);

  const dpr = () => globalThis.devicePixelRatio || 1;
  const shown = Math.max(Math.min(width, tallest), minScreenWidth(dpr()));
  const limits = () => ({
    dpr: dpr(),
    max: Math.min(tallest, (pane.current?.clientWidth ?? Infinity) - SCREEN_MARGIN),
  });

  const onDrag = (dy: number) => {
    const lim = limits();
    // Go on from what is on screen, so a drag acts at once even when a limit holds the screen.
    if (fitScreenWidth(raw.current, lim) !== shown) raw.current = shown;
    const min = minScreenWidth(lim.dpr);
    raw.current = Math.min(Math.max(raw.current + screenWidthAt(dy), min), Math.max(min, lim.max));
    setWidth(fitScreenWidth(raw.current, lim));
  };
  const onReset = () => {
    raw.current = DEFAULT_SCREEN_WIDTH;
    setWidth(DEFAULT_SCREEN_WIDTH);
  };
  return { shown, onDrag, onReset };
}

/** What the open exercise says about the keys (T-066). */
export interface ExerciseKeys {
  /** The exercise, e.g. "5.1/run": the learner's choice is remembered per exercise. */
  scope: string;
  /** The Keys menu's setting when the exercise opens. */
  mode: KeyMode;
  /** The program reads the SPACE key: SPACE is not fire. */
  spaceIsKey: boolean;
}

const NO_EXERCISE: ExerciseKeys = { scope: '', mode: 'keyboard', spaceIsKey: false };

interface Props {
  machine: MachineState;
  labels: Record<string, number>;
  debug?: DebuggerState;
  keys?: ExerciseKeys;
}

export function MachinePane({ machine, labels, debug, keys = NO_EXERCISE }: Props) {
  const { client, status, phase, error } = machine;
  const [keyMode, setKeyMode] = useKeyMode(keys.scope, keys.mode);
  const keyNote = keyModeNote(keyMode, keys.spaceIsKey);
  const [view, setView] = useState<ScreenView>('now');
  const [noteOpen, setNoteOpen] = useState(false);
  const pane = useRef<HTMLElement>(null);
  const screenSize = useScreenWidth(pane);

  // Ask the worker for exactly the memory the views show, read with every status: what the
  // debugger's notes need and what the open tool needs (nothing for the tools that are closed).
  const [toolRanges, setToolRanges] = useState<readonly MemoryRange[]>([]);
  const debugRanges = debug?.ranges;
  const ranges = useMemo<MemoryRange[]>(
    () => [...toolRanges, ...(debugRanges ?? [])],
    [toolRanges, debugRanges],
  );
  useEffect(() => {
    if (client && phase === 'ready') void client.call({ op: 'watch', ranges });
  }, [client, phase, ranges]);

  const ready = phase === 'ready' && !!client;
  const running = !!status?.running;
  const call = (p: Promise<unknown> | undefined) => void p?.catch(() => {});
  const speed = status?.speed ?? 1;
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;

  const pictureText = ready ? pausedPictureText(status, view) : '';
  const rasterRow =
    status && !running && status.raster ? status.raster.line - FIRST_VISIBLE_LINE : -1;
  const beamRow =
    pictureText && view === 'beam' && rasterRow >= 0 && rasterRow < SCREEN_HEIGHT
      ? rasterRow
      : null;

  const screenLabel =
    phase === 'failed'
      ? 'C64 screen (the emulator could not start)'
      : keyMode === 'keyboard'
        ? 'C64 screen. Focus it to type on the C64 keyboard.'
        : `C64 screen. Focus it to use the joystick: ${keyModeLabel(keyMode, keys.spaceIsKey)}.`;

  // Speed, sound and keys, in the pane's header where they take no height of their own (T-095).
  // The Sound control (T-077) took the place of the "PAL · 50 Hz" pill, which the Speed button's
  // title now says, so that the header stays one row at the default width.
  const settings = (
    <span className="machset">
      <span>
        Speed{' '}
        <button
          type="button"
          className="btn"
          disabled={!ready}
          title="Change the speed. 100% is a PAL C64's own speed, 50 frames a second; sound plays at 100% only"
          onClick={() => call(client?.call({ op: 'setSpeed', speed: nextSpeed }))}
        >
          {Math.round(speed * 100)}%
        </button>
      </span>
      <SoundControl audio={audioOut} />
      <label
        title={
          'What your keys do while the C64 screen has focus' +
          (keyNote ? `. ${keyNote}` : ' (an exercise may switch it to the joystick)')
        }
      >
        Keys{' '}
        <select
          value={keyMode}
          className={keyMode === 'keyboard' ? undefined : 'on'}
          onChange={(e) => setKeyMode(e.target.value as KeyMode)}
        >
          {keyModeOptions(keys.spaceIsKey).map((o) => (
            <option key={o.mode} value={o.mode}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    </span>
  );
  // Paused, one line in the status line: where the beam is (all of it on a click) and the switch
  // between the two pictures (T-022, T-095).
  const beamNote = (
    <div className={'beamnote' + (noteOpen ? ' open' : '')} data-testid="paused-picture">
      <button
        type="button"
        className="notetext"
        aria-expanded={noteOpen}
        title={noteOpen ? undefined : pictureText}
        onClick={() => setNoteOpen(!noteOpen)}
      >
        {pictureText}
      </button>
      <button
        type="button"
        className="btn"
        aria-pressed={view === 'beam'}
        title="Switch between the picture drawn from memory as it is now and what the C64's beam has drawn so far"
        onClick={() => setView(view === 'now' ? 'beam' : 'now')}
      >
        {view === 'now' ? 'Show the beam' : 'Show memory now'}
      </button>
    </div>
  );

  return (
    <section className="pane" aria-label="C64" ref={pane}>
      <div className="tabs c64head">
        <span className="on">C64</span>
        <span className="sp" />
        {settings}
      </div>
      <div
        className="c64"
        style={{ width: `min(${screenSize.shown}px, 100% - ${SCREEN_MARGIN}px)` }}
      >
        <Screen
          client={ready ? client : null}
          keyMode={keyMode}
          spaceIsKey={keys.spaceIsKey}
          label={screenLabel}
          view={running ? 'now' : view}
        />
        {beamRow !== null && (
          <div
            className="beam"
            data-testid="beam-line"
            style={{ top: `${((beamRow + 0.5) / SCREEN_HEIGHT) * 100}%` }}
            aria-hidden="true"
          />
        )}
        {phase !== 'ready' && (
          <div className={'c64msg' + (phase === 'failed' ? ' bad' : '')} role="alert">
            {phase === 'failed' ? error : 'Starting the C64…'}
          </div>
        )}
      </div>
      {keyNote && (
        <div className="keynote" data-testid="key-note">
          {keyNote}
        </div>
      )}
      <div className="trans" aria-label="Transport">
        <button
          type="button"
          className="btn"
          disabled={!ready || running}
          aria-label="Run"
          title="Run (from where it is paused, at the speed set below)"
          onClick={() => call(client?.run())}
        >
          ▶
        </button>
        <button
          type="button"
          className="btn"
          disabled={!ready || !running}
          aria-label="Pause"
          onClick={() => call(client?.pause())}
        >
          ❚❚
        </button>
        <button
          type="button"
          className="btn"
          disabled={!ready}
          title="Run one instruction of your program (an interrupt that comes up runs in one go)"
          onClick={() => (debug ? debug.act('stepInto') : call(client?.step()))}
        >
          Step
        </button>
        {debug && (
          <>
            <button
              type="button"
              className="btn"
              disabled={!ready}
              title="Like Step, but a jsr runs its whole subroutine and stops after it"
              onClick={() => debug.act('stepOver')}
            >
              Over
            </button>
            <button
              type="button"
              className="btn"
              disabled={!ready || running}
              title="Finish this subroutine: run until its rts returns, and stop after the jsr"
              onClick={() => debug.act('stepOut')}
            >
              Out
            </button>
            <button
              type="button"
              className="btn"
              disabled={!ready || running || !canRunToReturn(status)}
              title="Run until your program's last rts (the one that returns to BASIC) is next, and pause there"
              onClick={() => debug.act('runToReturn')}
            >
              To rts
            </button>
            <button
              type="button"
              className="btn"
              disabled={!ready || running || !status?.debug.back}
              title={
                `Undo the last Step, Over, Out, Frame or Run to my code (${status?.debug.back ?? 0} ` +
                `can be undone, at most ${HISTORY_MAX_MOVES}). Running, Assemble & run, Reset, ` +
                'typing on the C64 and changing memory start a new history.'
              }
              onClick={() => debug.act('stepBack')}
            >
              ◀ Back{status?.debug.back ? ` (${status.debug.back})` : ''}
            </button>
          </>
        )}
        <button
          type="button"
          className="btn"
          disabled={!ready}
          title={`Step frame: run to the start of the next frame (${CYCLES_PER_FRAME} cycles)`}
          onClick={() => call(client?.stepFrame())}
        >
          Frame
        </button>
        <button
          type="button"
          className="btn"
          disabled={!ready}
          title="Power-cycle the C64"
          onClick={() => call(client?.reset())}
        >
          ↺ Reset
        </button>
      </div>
      {debug && (
        <div className="trans when">
          <label
            htmlFor="bp-when"
            title="Leave it empty and a breakpoint stops every time the CPU gets there"
          >
            Stop at breakpoints only when
          </label>
          <input
            id="bp-when"
            className={debug.when ? 'on' : undefined}
            value={debug.whenText}
            placeholder="e.g. x = $27"
            spellCheck={false}
            autoComplete="off"
            aria-invalid={debug.whenError ? true : undefined}
            aria-describedby={debug.whenError ? 'bp-when-error' : undefined}
            title="A register (A, X or Y), a comparison (=, <>, <, >, <=, >=) and a number. Empty: stop every time."
            onChange={(e) => debug.setWhenText(e.target.value)}
          />
          {debug.whenError && (
            <span id="bp-when-error" className="bad" role="alert">
              {debug.whenError}
            </span>
          )}
        </div>
      )}
      <div className="trans status">
        <span aria-live="polite" data-testid="machine-summary">
          {machineSummary(status)}
        </span>
        {lastMoveText(status) && (
          <span
            data-testid="last-move"
            title="Cycles measured by the emulator, including any the VIC-II stole"
          >
            · {lastMoveText(status)}
          </span>
        )}
        {pictureText && beamNote}
      </div>
      <Registers cpu={status?.cpu ?? null} base={running ? null : (status?.baseCpu ?? null)} />
      <Splitter
        label="Resize C64 screen"
        orientation="horizontal"
        onDrag={screenSize.onDrag}
        onReset={screenSize.onReset}
      />
      <ToolTabs
        client={ready ? client : null}
        status={status}
        running={running}
        labels={labels}
        debug={debug ?? null}
        onRanges={setToolRanges}
      />
    </section>
  );
}
