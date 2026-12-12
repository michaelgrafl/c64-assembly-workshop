import { useEffect, useMemo, useState } from 'react';
import {
  CYCLES_PER_FRAME,
  FIRST_VISIBLE_LINE,
  LINES_PER_FRAME,
  SCREEN_HEIGHT,
} from '../../emulator';
import type { MachineStatus, MemoryRange } from '../../runtime/protocol';
import { HISTORY_MAX_MOVES } from '../../runtime/debug';
import { TraceView } from '../debugger/TraceView';
import type { DebuggerState } from '../debugger/useDebugger';
import { bytesAt, hex4, parseAddress } from '../machine/format';
import { BYTES_PER_ROW, MemoryView } from '../machine/MemoryView';
import { Registers } from '../machine/Registers';
import { Screen, type KeyMode, type ScreenView } from '../machine/Screen';
import { StackView } from '../machine/StackView';
import type { MachineState } from '../machine/useMachine';
import { WatchList, type Watch } from '../machine/WatchList';

export const SPEEDS = [0.25, 0.5, 1, 2, 4];
const MEMORY_ROWS = 16;
const STACK: MemoryRange = { addr: 0x0100, length: 0x100 };
const PRESETS: [string, number][] = [
  ['$0400 screen', 0x0400],
  ['$D800 colour RAM', 0xd800],
  ['$0000 zero page', 0x0000],
  ['$0100 stack', 0x0100],
  ['$D000 VIC-II', 0xd000],
];
const WATCH_KEY = 'workbench.watches';
type Tab = 'memory' | 'watch' | 'stack' | 'trace';

const GOAL_TEXT = {
  into: 'running the interrupt to its end',
  over: 'running the subroutine until it returns',
  source: 'running until the CPU reaches your code',
  return: 'running until your program’s last rts',
  step: 'stepping',
  frame: 'running a frame',
} as const;

function loadWatches(): Watch[] {
  try {
    const w = JSON.parse(localStorage.getItem(WATCH_KEY) ?? 'null') as Watch[] | null;
    if (Array.isArray(w) && w.every((x) => typeof x.addr === 'number')) return w;
  } catch {
    // ignore
  }
  return [
    { addr: 0xd020, name: 'border colour' },
    { addr: 0xd021, name: 'background colour' },
  ];
}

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

interface Props {
  machine: MachineState;
  labels: Record<string, number>;
  debug?: DebuggerState;
}

export function MachinePane({ machine, labels, debug }: Props) {
  const { client, status, phase, error } = machine;
  const [tab, setTab] = useState<Tab>('memory');
  const [memAddr, setMemAddr] = useState(0x0400);
  const [memInput, setMemInput] = useState('$0400');
  const [memError, setMemError] = useState(false);
  const [watches, setWatches] = useState<Watch[]>(loadWatches);
  const [keyMode, setKeyMode] = useState<KeyMode>('keyboard');
  const [view, setView] = useState<ScreenView>('now');

  useEffect(() => {
    try {
      localStorage.setItem(WATCH_KEY, JSON.stringify(watches));
    } catch {
      // ignore
    }
  }, [watches]);

  // Ask the worker for exactly the memory the views show, read with every status.
  const memLength = Math.min(MEMORY_ROWS * BYTES_PER_ROW, 0x10000 - memAddr);
  const debugRanges = debug?.ranges;
  const ranges = useMemo<MemoryRange[]>(
    () => [
      { addr: memAddr, length: memLength },
      STACK,
      ...watches.map((w) => ({ addr: w.addr, length: 1 })),
      ...(debugRanges ?? []),
    ],
    [memAddr, memLength, watches, debugRanges],
  );
  useEffect(() => {
    if (client && phase === 'ready') void client.call({ op: 'watch', ranges });
  }, [client, phase, ranges]);

  const ready = phase === 'ready' && !!client;
  const running = !!status?.running;
  const call = (p: Promise<unknown> | undefined) => void p?.catch(() => {});
  const speed = status?.speed ?? 1;
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 1;

  const mem = bytesAt(status, memAddr, memLength);
  const stack = bytesAt(status, STACK.addr, STACK.length);
  const watchValues = watches.map((w) => {
    const b = bytesAt(status, w.addr, 1);
    return b ? { value: b.bytes[0]!, changed: b.changed[0] === 1 } : null;
  });

  const goTo = (input: string) => {
    setMemInput(input);
    const a = parseAddress(input.split(' ')[0]!, labels);
    setMemError(a === null);
    if (a !== null) setMemAddr(a & 0xfff0);
  };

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
      : 'C64 screen. Focus it to type on the C64 keyboard or use the joystick.';

  return (
    <section className="pane" aria-label="C64">
      <div className="tabs">
        <span className="on">C64</span>
        <span className="sp" />
        <span className="pill">PAL · 50 Hz</span>
      </div>
      <div className="c64">
        <Screen
          client={ready ? client : null}
          keyMode={keyMode}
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
      {pictureText && (
        <div className="beamnote" data-testid="paused-picture">
          <span>{pictureText}</span>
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
                `Undo the last Step, Over, Frame or Run to my code (${status?.debug.back ?? 0} ` +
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
        <span className="sp" />
        <span>
          Speed{' '}
          <button
            type="button"
            className="btn"
            disabled={!ready}
            title="Change the speed (sound plays at 100% only)"
            onClick={() => call(client?.call({ op: 'setSpeed', speed: nextSpeed }))}
          >
            {Math.round(speed * 100)}%
          </button>
        </span>
        <label title="What your keys do while the C64 screen has focus">
          Keys{' '}
          <select value={keyMode} onChange={(e) => setKeyMode(e.target.value as KeyMode)}>
            <option value="keyboard">C64 keyboard</option>
            <option value="joystick">Joystick 2 (arrows, space)</option>
          </select>
        </label>
      </div>
      <Registers cpu={status?.cpu ?? null} base={running ? null : (status?.baseCpu ?? null)} />
      <div className="tabs subtabs" role="tablist" aria-label="Machine views">
        {(
          (debug ? ['memory', 'watch', 'stack', 'trace'] : ['memory', 'watch', 'stack']) as Tab[]
        ).map((t) => (
          <span key={t} className={tab === t ? 'on' : undefined}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === t}
              className="tabbtn"
              onClick={() => setTab(t)}
            >
              {t[0]!.toUpperCase() + t.slice(1)}
            </button>
          </span>
        ))}
        <span className="sp" />
        {tab === 'memory' && (
          <form
            className="memgo"
            onSubmit={(e) => {
              e.preventDefault();
              goTo(memInput);
            }}
          >
            <input
              aria-label="Memory address or label"
              aria-invalid={memError}
              list="mem-presets"
              value={memInput}
              onChange={(e) => {
                const v = e.target.value;
                if (PRESETS.some(([name]) => name === v)) goTo(v);
                else setMemInput(v);
              }}
              onBlur={() => goTo(memInput)}
            />
            <datalist id="mem-presets">
              {PRESETS.map(([name]) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </form>
        )}
      </div>
      {tab === 'memory' && (
        <MemoryView
          addr={memAddr}
          rows={Math.ceil(memLength / BYTES_PER_ROW)}
          bytes={mem?.bytes ?? null}
          changed={mem?.changed ?? null}
        />
      )}
      {tab === 'watch' && (
        <WatchList watches={watches} onChange={setWatches} labels={labels} values={watchValues} />
      )}
      {tab === 'trace' && debug && (
        <TraceView
          client={ready ? client : null}
          status={status}
          labelOf={debug.labelOf}
          program={debug.program}
        />
      )}
      {tab === 'stack' && (
        <StackView
          sp={status?.cpu.sp ?? null}
          page={stack?.bytes ?? null}
          changed={stack?.changed ?? null}
        />
      )}
    </section>
  );
}
