// The debugger's state on the UI side: breakpoints per file, the program that is in the C64
// (which can differ from the text in the editor), and what to show where the CPU is paused.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AssembleResult, ListingLine } from '../../assembler';
import type { MachineClient } from '../../runtime/client';
import { formatCondition, parseCondition, type BreakCondition } from '../../runtime/condition';
import type { TraceEntry as AiTraceEntry } from '../../course';
import type { TraceEntry } from '../../runtime/debug';
import type { MachineStatus, MemoryRange } from '../../runtime/protocol';
import { bytesAt, hex4 } from '../machine/format';
import { cycleLabel } from './cycles';
import { decode, formatInstruction, labelLookup, type LabelOf } from './disasm';
import type { DebugView, PausedNote } from './editorDebug';
import { changes, effectiveAddress, explain, KNOWN_ROUTINES, whereIs, type Peek } from './explain';

/** localStorage: `Record<scope, Breakpoints>`, one entry per lesson exercise ("2.4/run"). */
const STORAGE_KEY = 'debugger.breakpoints';
const ZERO_PAGE: MemoryRange = { addr: 0, length: 0x100 };
const STACK_PAGE: MemoryRange = { addr: 0x100, length: 0x100 };

export type Breakpoints = Record<string, number[]>;

/** The program that was last started, and the source text it was assembled from. */
export interface Launched {
  result: AssembleResult;
  files: Record<string, string>;
}

/** Where the CPU is when it is not on a line of the program in the C64. */
export interface OffSource {
  pc: number;
  /** "the KERNAL ROM" */
  where: string;
  /** The instruction there, disassembled. */
  instruction: string;
  /** What the routine at this address is, when it is a well-known entry point. */
  routine: string | null;
  /**
   * An interrupt vector points into the program (T-060), so its code runs again at the next
   * interrupt even after it returned. `label` is the program's name for the address, if any.
   */
  hook: { vector: number; address: number; label: string | null } | null;
}

const key = (file: string, line: number) => `${file}\n${line}`;

/** For each source line with code: its address. Label-only lines get the label's address. */
export function lineAddresses(listing: readonly ListingLine[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const l of listing) {
    if (l.address === null || l.value !== undefined) continue;
    const code = l.mnemonic !== undefined || l.bytes.length === 0;
    if (code && !out.has(key(l.file, l.line))) out.set(key(l.file, l.line), l.address);
  }
  return out;
}

/** Addresses of the instructions, for the worker's "run to source" and interrupt rule. */
export function instructionAddresses(listing: readonly ListingLine[]): number[] {
  return listing
    .filter((l) => l.mnemonic !== undefined && l.address !== null)
    .map((l) => l.address!);
}

/** Breakpoint addresses for the given lines, in the given assembly. */
export function breakpointAddresses(bps: Breakpoints, result: AssembleResult | null): number[] {
  if (!result) return [];
  const addrs = lineAddresses(result.listing);
  const out = new Set<number>();
  for (const [file, lines] of Object.entries(bps)) {
    for (const line of lines) {
      const a = addrs.get(key(file, line));
      if (a !== undefined) out.add(a);
    }
  }
  return [...out].sort((a, b) => a - b);
}

export function sameFiles(a: Record<string, string>, b: Record<string, string>): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

function loadAll(): Record<string, unknown> {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as unknown;
    if (raw && typeof raw === 'object' && !Array.isArray(raw))
      return raw as Record<string, unknown>;
  } catch {
    // ignore
  }
  return {};
}

function loadBreakpoints(scope: string): Breakpoints {
  const raw = loadAll()[scope];
  const out: Breakpoints = {};
  if (raw && typeof raw === 'object') {
    for (const [f, lines] of Object.entries(raw)) {
      if (Array.isArray(lines)) {
        out[f] = lines.filter((l): l is number => Number.isInteger(l) && (l as number) > 0);
      }
    }
  }
  return out;
}

function saveBreakpoints(scope: string, bps: Breakpoints): void {
  try {
    const all = loadAll();
    if (Object.values(bps).some((l) => l.length > 0)) all[scope] = bps;
    else delete all[scope];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Not persisting is fine.
  }
}

/** The debugger's trace as "Copy for AI chat" lists it (T-019): instructions only, with source lines. */
export function aiTraceEntries(
  trace: readonly TraceEntry[],
  program: AssembleResult,
  files: Record<string, string>,
  labelOf: LabelOf,
): AiTraceEntry[] {
  const out: AiTraceEntry[] = [];
  for (const t of trace) {
    if (t.kind === 'gap') continue;
    const loc = program.addressToLine.get(t.pc);
    const source =
      t.kind === 'insn' && loc && files[loc.file] !== undefined
        ? `${loc.file} line ${loc.line}`
        : undefined;
    out.push({
      pc: t.pc,
      instruction:
        t.kind === 'irq'
          ? 'interrupt taken here'
          : formatInstruction(decode(t.pc, t.bytes), labelOf),
      a: t.a,
      x: t.x,
      y: t.y,
      flags: t.flags,
      ...(source ? { source } : {}),
    });
  }
  return out;
}

/** The paused note for the instruction at the PC. `when`: the breakpoints' condition (T-040). */
export function pausedNote(
  status: MachineStatus,
  peek: Peek,
  labelOf: LabelOf,
  atStart: boolean,
  when: BreakCondition | null = null,
): PausedNote {
  const cpu = status.cpu;
  const d = decode(cpu.pc, status.debug.next);
  const parts: string[] = [];
  const moved = status.debug.lastMove ? changes(cpu, status.baseCpu) : [];
  if (moved.length) parts.push(`Changed: ${moved.join(', ')}.`);
  if (!atStart) {
    parts.push(
      `The CPU is at ${'$' + hex4(cpu.pc)}, in the middle of this line's bytes: it is running an operand as code.`,
    );
  }
  parts.push(`Next: ${explain(d, cpu, peek, labelOf)}`);
  const title =
    status.stop === 'breakpoint'
      ? when
        ? `Breakpoint, ${formatCondition(when)}.`
        : 'Breakpoint.'
      : status.stop === 'entry'
        ? 'Your program starts here.'
        : status.stop === 'jam'
          ? 'The CPU has jammed here.'
          : 'Paused here.';
  return { title, text: parts.join(' ') };
}

interface Options {
  client: MachineClient | null;
  ready: boolean;
  status: MachineStatus | null;
  files: Record<string, string>;
  /** The live assembly of the editor text. */
  assembly: AssembleResult;
  /** Show this file in the editor (to follow the CPU into an included file). */
  onSelect: (file: string) => void;
  active: string;
  /** Breakpoints are kept per scope (a lesson exercise, e.g. "2.4/run"): lessons reuse file names. */
  scope: string;
}

export function useDebugger(opts: Options) {
  const { client, ready, status, files, assembly, onSelect, active, scope } = opts;
  const [breakpoints, setAllBreakpoints] = useState<Breakpoints>(() => loadBreakpoints(scope));
  const [launched, setLaunched] = useState<Launched | null>(null);

  /**
   * "Stop at breakpoints only when", as typed (T-040, ADR-0017). Applies to every breakpoint of
   * the exercise; not kept across exercises or reloads, so a forgotten condition cannot silently
   * keep breakpoints from stopping later.
   */
  const [whenText, setWhenText] = useState('');
  const whenParsed = useMemo(() => parseCondition(whenText), [whenText]);
  const when = whenParsed.ok ? whenParsed.condition : null;
  const whenError = whenParsed.ok ? null : whenParsed.error;

  // Another exercise: its own breakpoints. (State adjusted while rendering, not in an effect.)
  const [shownScope, setShownScope] = useState(scope);
  if (shownScope !== scope) {
    setShownScope(scope);
    setAllBreakpoints(loadBreakpoints(scope));
    setWhenText('');
  }

  useEffect(() => saveBreakpoints(shownScope, breakpoints), [shownScope, breakpoints]);

  const setBreakpoints = useCallback((file: string, lines: number[]) => {
    setAllBreakpoints((b) => {
      const old = b[file] ?? [];
      if (old.length === lines.length && old.every((l, i) => l === lines[i])) return b;
      return { ...b, [file]: lines };
    });
  }, []);

  const stale = !!launched && !sameFiles(launched.files, files);
  /** The assembly that line numbers in the editor refer to, for breakpoints. */
  const mapping = launched && !stale ? launched.result : assembly.ok ? assembly : null;
  const addrs = useMemo(() => breakpointAddresses(breakpoints, mapping), [breakpoints, mapping]);
  const addrsKey = addrs.join(',');
  const whenKey = when ? formatCondition(when) : '';
  useEffect(() => {
    if (client && ready) void client.call({ op: 'setBreakpoints', addrs, when }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, ready, addrsKey, whenKey]);

  /** Call right before `launch`: the worker learns the new program's lines and breakpoints. */
  const prepareLaunch = useCallback(
    (result: AssembleResult, launchedFiles: Record<string, string>) => {
      setLaunched({ result, files: launchedFiles });
      if (!client) return;
      void client.call({ op: 'setSource', addrs: instructionAddresses(result.listing) });
      void client.call({
        op: 'setBreakpoints',
        addrs: breakpointAddresses(breakpoints, result),
        when,
      });
    },
    [client, breakpoints, when],
  );

  const program = launched && !stale ? launched.result : null;
  const labelOf = useMemo(() => labelLookup(program?.labels ?? {}), [program]);
  const paused = status && !status.running ? status : null;
  const pc = paused?.cpu.pc ?? null;
  // Only lines of the learner's files count: the BASIC stub (STUB_FILE) is not shown.
  const rawLoc = pc !== null && program ? (program.addressToLine.get(pc) ?? null) : null;
  const loc = rawLoc && launched?.files[rawLoc.file] !== undefined ? rawLoc : null;
  const peek = useCallback<Peek>(
    (addr) => bytesAt(paused, addr & 0xffff, 1)?.bytes[0] ?? null,
    [paused],
  );

  // Follow the CPU into another file when it stops there.
  const lastPc = useRef<number | null>(null);
  useEffect(() => {
    if (pc === lastPc.current) return;
    lastPc.current = pc;
    if (loc && loc.file !== active) onSelect(loc.file);
  }, [pc, loc, active, onSelect]);

  const lineInfo = useMemo(() => {
    if (!program || !loc || pc === null) return null;
    const atStart = program.listing.some(
      (l) => l.file === loc.file && l.line === loc.line && l.address === pc && l.mnemonic,
    );
    return { file: loc.file, line: loc.line, atStart };
  }, [program, loc, pc]);

  const note = useMemo(
    () => (paused && lineInfo ? pausedNote(paused, peek, labelOf, lineInfo.atStart, when) : null),
    [paused, lineInfo, peek, labelOf, when],
  );

  // Cycle counts per line of each file, from the editor's live assembly (they describe the text).
  const cycles = useMemo(() => {
    const out = new Map<string, Map<number, { text: string; title: string }>>();
    for (const l of assembly.listing) {
      if (!l.mnemonic || l.address === null || l.bytes.length === 0) continue;
      const c = cycleLabel(decode(l.address, l.bytes));
      if (!c) continue;
      if (!out.has(l.file)) out.set(l.file, new Map());
      out.get(l.file)!.set(l.line, c);
    }
    return out;
  }, [assembly]);

  const editorView = useCallback(
    (file: string): DebugView => ({
      line: lineInfo && lineInfo.file === file ? lineInfo.line : null,
      note: lineInfo && lineInfo.file === file ? note : null,
      cycles: cycles.get(file) ?? new Map(),
    }),
    [lineInfo, note, cycles],
  );

  /** Lines of each file that have code, so breakpoints elsewhere show as never stopping. */
  const codeLines = useMemo(() => {
    const out = new Map<string, Set<number>>();
    if (!mapping) return out;
    for (const k of lineAddresses(mapping.listing).keys()) {
      const [file, line] = k.split('\n');
      if (!out.has(file!)) out.set(file!, new Set());
      out.get(file!)!.add(Number(line));
    }
    return out;
  }, [mapping]);

  const hook = program ? (paused?.program?.hook ?? null) : null;
  const offSource = useMemo<OffSource | null>(() => {
    if (!paused || loc) return null;
    const cpu = paused.cpu;
    const d = decode(cpu.pc, paused.debug.next);
    return {
      pc: cpu.pc,
      where: whereIs(cpu.pc, peek(0x01)),
      instruction: formatInstruction(d),
      routine: KNOWN_ROUTINES[cpu.pc] ?? null,
      hook: hook ? { ...hook, label: labelOf(hook.address) } : null,
    };
  }, [paused, loc, peek, hook, labelOf]);

  // Memory the notes need: zero page (pointers, $01), the stack (rts), and the operand's byte.
  // (A primitive dependency, so a new status with the same operand does not re-send `watch`.)
  const ea = paused
    ? effectiveAddress(decode(paused.cpu.pc, paused.debug.next), paused.cpu, peek)
    : null;
  const eaAddr = ea && ea.addr >= 0x200 ? ea.addr : null;
  const ranges = useMemo<MemoryRange[]>(
    () =>
      eaAddr === null
        ? [ZERO_PAGE, STACK_PAGE]
        : [ZERO_PAGE, STACK_PAGE, { addr: eaAddr, length: 1 }],
    [eaAddr],
  );

  // The trace for "Copy for AI chat", while the program in the C64 is the one in the editor.
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const traceVersion = status?.debug.traceVersion;
  const running = !!status?.running;
  useEffect(() => {
    if (!client || running || !program || traceVersion === undefined) return;
    let live = true;
    client
      .call({ op: 'trace' })
      .then((t) => live && setTrace(t))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client, running, program, traceVersion]);
  const launchedFiles = launched?.files;
  const aiTrace = useMemo(
    () =>
      program && launchedFiles && trace.length > 0
        ? aiTraceEntries(trace, program, launchedFiles, labelOf)
        : null,
    [program, launchedFiles, trace, labelOf],
  );

  const act = useCallback(
    (op: 'stepInto' | 'stepOver' | 'stepOut' | 'runToSource' | 'runToReturn' | 'stepBack') => {
      void client?.call({ op }).catch(() => {});
    },
    [client],
  );

  return {
    breakpoints,
    setBreakpoints,
    whenText,
    setWhenText,
    when,
    whenError,
    prepareLaunch,
    launched,
    stale,
    editorView,
    codeLines,
    offSource,
    ranges,
    labelOf,
    program,
    aiTrace,
    act,
  };
}

export type DebuggerState = ReturnType<typeof useDebugger>;
