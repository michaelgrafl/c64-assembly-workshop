// The raster view and frame budget (T-076): what the CPU did in every cycle of the last frame,
// laid out as the beam draws it (63 cycles across, 312 lines down), how many of the frame's
// cycles the learner's code used, where it wrote video registers and where interrupts ran.
// The worker records only while this tab is open (recordFrames). docs/raster.md explains it.
import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  CYCLES_PER_FRAME,
  CYCLES_PER_LINE,
  FIRST_VISIBLE_LINE,
  LINES_PER_FRAME,
  SCREEN_HEIGHT,
  TAG_CALL,
  TAG_CLASS,
  TAG_IN_IRQ,
  TAG_IRQ,
  TAG_PART,
  TAG_SPRITE,
  TAG_STOLEN,
  TAG_WAIT,
  type FrameEvent,
  type FrameRecord,
} from '../../emulator';
import {
  frameBudget,
  irqLines,
  programMap,
  type Budget,
  type Part,
  type ProgramMap,
} from '../../runtime/frame-budget';
import { hex2, hex4 } from '../machine/format';
import type { ToolProps } from './kit';
import './RasterTool.css';

/** The display window with 25 text rows (RSEL=1): lines 51-250 (Bauer, VIC-II article, 3.4). */
export const TEXT_FIRST = 51;
export const TEXT_LAST = 250;
const PICTURE_LAST = FIRST_VISIBLE_LINE + SCREEN_HEIGHT - 1;

/** Part colours, in order; the 9th part takes the 1st colour again. */
export const PART_COLOURS = [
  '#9d92f5',
  '#9ad284',
  '#d9c96f',
  '#e58a7a',
  '#8fd0c4',
  '#d98fb8',
  '#e9b872',
  '#6c9ef5',
];
const CLASS_COLOURS: Record<string, string> = {
  call: '#cfd3e2', // ROM subroutines your code called
  wait: '#3b4a5e', // your idle wait
  irq: '#7d6a9a', // the KERNAL's interrupt handler
  stolen: '#555b70', // VIC-II, bad lines
  sprites: '#8a6f58', // VIC-II, sprite data
  other: '#262935', // BASIC, the KERNAL's own loop
};

const partColour = (id: number) => PART_COLOURS[(id - 1) % PART_COLOURS.length]!;

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 0xff, n & 0xff];
}

/** RGBA per tag (256 entries). */
let tagTable: Uint32Array | null = null;
function tagColours(): Uint32Array {
  if (tagTable) return tagTable;
  const table = new Uint32Array(256);
  const pack = ([r, g, b]: [number, number, number]) => (255 << 24) | (b << 16) | (g << 8) | r; // little-endian RGBA
  for (let tag = 0; tag < 256; tag++) {
    const c = tag & TAG_CLASS;
    let hex = CLASS_COLOURS.other!;
    if (c >= TAG_PART) hex = partColour(c - TAG_PART + 1);
    else if (c === TAG_CALL) hex = CLASS_COLOURS.call!;
    else if (c === TAG_WAIT) hex = CLASS_COLOURS.wait!;
    else if (c === TAG_IRQ) hex = CLASS_COLOURS.irq!;
    else if (c === TAG_STOLEN) hex = CLASS_COLOURS.stolen!;
    else if (c === TAG_SPRITE) hex = CLASS_COLOURS.sprites!;
    table[tag] = pack(rgb(hex));
  }
  tagTable = table;
  return table;
}

/** The same colours at 40%, over the pane's background: the frame before, below the beam (T-124). */
let dimTable: Uint32Array | null = null;
function dimColours(): Uint32Array {
  if (dimTable) return dimTable;
  const bg = rgb(CLASS_COLOURS.other!);
  dimTable = tagColours().map((c) => {
    const mix = (shift: number, to: number) =>
      Math.round(((c >> shift) & 0xff) * 0.4 + to * 0.6) << shift;
    return ((255 << 24) | mix(16, bg[2]) | mix(8, bg[1]) | mix(0, bg[0])) >>> 0;
  });
  return dimTable;
}

/** Names of the VIC-II registers a lesson is likely to write (Bauer 3.2, register list). */
const VIC_NAMES: Record<number, string> = {
  0x11: 'control 1, raster bit 8',
  0x12: 'raster line',
  0x15: 'sprites on',
  0x16: 'control 2',
  0x18: 'memory pointers',
  0x19: 'interrupt latch',
  0x1a: 'interrupts enabled',
  0x20: 'border colour',
  0x21: 'background colour',
};
export const vicName = (reg: number) =>
  VIC_NAMES[reg] ?? (reg < 0x10 ? `sprite ${reg >> 1} ${reg & 1 ? 'y' : 'x'}` : '');

const fmt = (n: number) => n.toLocaleString('en').replace(/,/g, ' ');

/** Lines on which the program's own code ran, as runs: [[first, last], …]. */
export function ownLines(tags: Uint8Array): [number, number][] {
  const runs: [number, number][] = [];
  for (let line = 0; line < LINES_PER_FRAME; line++) {
    let own = false;
    for (let c = 0; c < CYCLES_PER_LINE && !own; c++) {
      own = (tags[line * CYCLES_PER_LINE + c]! & TAG_CLASS) >= TAG_PART;
    }
    if (!own) continue;
    const last = runs.at(-1);
    if (last && last[1] === line - 1) last[1] = line;
    else runs.push([line, line]);
  }
  return runs;
}

/** "Your code uses 504 of 19 656 cycles (2.6%)" and the like. */
export function budgetText(b: Budget): string {
  const pct = (100 * b.used) / b.total;
  return `your code uses ${fmt(b.used)} of ${fmt(b.total)} cycles (${pct < 10 ? pct.toFixed(1) : Math.round(pct)}%)`;
}

interface Segment {
  key: string;
  label: string;
  title: string;
  cycles: number;
  colour: string;
  hatched?: boolean;
}

function segments(b: Budget, parts: Part[]): Segment[] {
  const out: Segment[] = [];
  for (const p of parts) {
    const n = b.parts.get(p.id) ?? 0;
    if (n) {
      out.push({
        key: `p${p.id}`,
        label: p.name,
        title: `${p.name} (${p.file}): ${fmt(n)} cycles of your code`,
        cycles: n,
        colour: partColour(p.id),
      });
    }
  }
  // Parts the program map does not know (recorded with another program's map).
  for (const [id, n] of b.parts) {
    if (!parts.some((p) => p.id === id)) {
      out.push({
        key: `p${id}`,
        label: `part ${id}`,
        title: '',
        cycles: n,
        colour: partColour(id),
      });
    }
  }
  if (b.calls) {
    out.push({
      key: 'call',
      label: 'ROM calls',
      title: `${fmt(b.calls)} cycles in subroutines outside your program that it called with jsr (counted as your code)`,
      cycles: b.calls,
      colour: CLASS_COLOURS.call!,
      hatched: true,
    });
  }
  return out;
}

function rest(b: Budget): Segment[] {
  return [
    {
      key: 'wait',
      label: 'waiting',
      title: `${fmt(b.wait)} cycles in your wait loops: idle time, not work`,
      cycles: b.wait,
      colour: CLASS_COLOURS.wait!,
    },
    {
      key: 'irq',
      label: 'KERNAL interrupt',
      title: `${fmt(b.irq)} cycles in the KERNAL's interrupt handler`,
      cycles: b.irq,
      colour: CLASS_COLOURS.irq!,
    },
    {
      key: 'stolen',
      label: 'bad lines',
      title: `${fmt(b.stolen)} cycles in which the VIC-II held the CPU to fetch a row of characters (bad lines)`,
      cycles: b.stolen,
      colour: CLASS_COLOURS.stolen!,
    },
    {
      key: 'sprites',
      label: 'sprites',
      title: `${fmt(b.sprites)} cycles in which the VIC-II held the CPU to fetch sprite data`,
      cycles: b.sprites,
      colour: CLASS_COLOURS.sprites!,
    },
    {
      key: 'other',
      label: 'other',
      title: `${fmt(b.other)} cycles of BASIC or the KERNAL that your program did not call`,
      cycles: b.other,
      colour: CLASS_COLOURS.other!,
    },
  ].filter((s) => s.cycles > 0);
}

/** What the CPU did in one cycle, in words (for the map's hover line). */
export function tagText(tag: number, parts: Part[]): string {
  const c = tag & TAG_CLASS;
  const inIrq = tag & TAG_IN_IRQ ? ', in an interrupt' : '';
  if (c >= TAG_PART) {
    const p = parts.find((q) => q.id === c - TAG_PART + 1);
    return `your code (${p?.name ?? 'part ' + (c - TAG_PART + 1)})${inIrq}`;
  }
  if (c === TAG_CALL) return `a ROM subroutine your code called${inIrq}`;
  if (c === TAG_WAIT) return `your wait loop${inIrq}`;
  if (c === TAG_IRQ) return 'the KERNAL’s interrupt handler';
  if (c === TAG_STOLEN) return `the VIC-II held the CPU for a bad line${inIrq}`;
  if (c === TAG_SPRITE) return `the VIC-II held the CPU for sprite data${inIrq}`;
  return 'BASIC or the KERNAL';
}

/**
 * What caused an interrupt, from $D019 as it was when the CPU took it (T-141). Bit 7 is set only
 * while the VIC-II itself pulls the IRQ line, that is while a latched source is enabled in $D01A
 * (Bauer, "The MOS 6567/6569 video controller (VIC-II)", 3.12); bit 0 alone is set at the compare
 * line in every frame, enabled or not. With bit 7 clear the request came from the only other
 * source on the IRQ line of a plain C64, CIA 1 (its timer, for the KERNAL's 60 Hz interrupt).
 * Measured in src/runtime/frame-budget.test.ts.
 */
export function irqName(latch: number): string {
  if (!(latch & 0x80)) return 'CIA 1 interrupt';
  return latch & 1 ? 'raster interrupt' : 'VIC-II interrupt';
}

function eventText(e: FrameEvent, labelOf: (a: number) => string | null): string {
  if (e.kind === 'write') {
    const name = vicName(e.reg);
    return `$D0${hex2(e.reg)} ← $${hex2(e.value)}${name ? ` (${name})` : ''}`;
  }
  if (e.kind === 'irq') {
    return `${irqName(e.latch)} → $${hex4(e.handler)}`;
  }
  const to = labelOf(e.to);
  return `rti → $${hex4(e.to)}${to ? ` (${to})` : ''}`;
}

const MAP_W = CYCLES_PER_LINE * 3; // CSS px

export function RasterTool({ client, status, debug }: ToolProps) {
  const program = debug?.program ?? null;
  const pm: ProgramMap = useMemo(() => programMap(program), [program]);
  const [record, setRecord] = useState<FrameRecord | null>(null);
  const [hover, setHover] = useState<{ line: number; cycle: number } | null>(null);

  // Recording on while the tab is open, with this program's map; off when it closes.
  useEffect(() => {
    if (!client) return;
    void client.call({ op: 'recordFrames', map: pm.map.slice() }).catch(() => {});
    return () => {
      void client.call({ op: 'recordFrames', map: null }).catch(() => {});
    };
  }, [client, pm]);

  // A new frame: fetch it, one request at a time, and again if more frames ended meanwhile.
  const serial = status?.frameSerial ?? null;
  const latest = useRef(serial);
  const fetched = useRef<number | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    latest.current = serial;
    if (!client || busy.current) return;
    busy.current = true;
    const pull = () => {
      const want = latest.current;
      if (!mounted.current || !want || want === fetched.current) {
        busy.current = false;
        return;
      }
      fetched.current = want;
      client
        .call({ op: 'lastFrame' })
        .then((r) => {
          if (mounted.current) setRecord(r);
        })
        .catch(() => {})
        .finally(pull);
    };
    pull();
  }, [client, serial]);

  // T-124: while paused, the frame being recorded up to the beam, over the one before. Fetched
  // again whenever the CPU has moved (a step, a run to a breakpoint).
  const paused = !!status && !status.running;
  const cycles = status?.cpu.cycles ?? null;
  const [fetchedCurrent, setCurrent] = useState<{ at: number; record: FrameRecord } | null>(null);
  useEffect(() => {
    if (!client || !paused || cycles === null) return;
    let live = true;
    client
      .call({ op: 'currentFrame' })
      .then((r) => {
        if (live && r) setCurrent({ at: cycles, record: r });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client, paused, cycles]);
  // One fetched for another moment (before a step, or an earlier pause) is not shown.
  const current = paused && fetchedCurrent?.at === cycles ? fetchedCurrent.record : null;
  /** What the map shows: this frame so far while paused, else the last whole frame. */
  const shown = current ?? record;

  const budget = useMemo(() => (record ? frameBudget(record) : null), [record]);
  const lines = useMemo(() => (record ? irqLines(record) : []), [record]);
  const runs = useMemo(() => (record ? ownLines(record.tags) : []), [record]);
  const labelOf = debug?.labelOf ?? (() => null);

  // The map: one pixel per cycle, scaled to the canvas.
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext?.('2d');
    if (!el || !ctx) return;
    const src = document.createElement('canvas');
    src.width = CYCLES_PER_LINE;
    src.height = LINES_PER_FRAME;
    const sctx = src.getContext('2d');
    if (!sctx) return;
    const colours = tagColours();
    const img = sctx.createImageData(CYCLES_PER_LINE, LINES_PER_FRAME);
    const px = new Uint32Array(img.data.buffer);
    if (shown) {
      const upTo = shown.upTo ?? CYCLES_PER_FRAME;
      const dim = dimColours();
      for (let i = 0; i < CYCLES_PER_FRAME; i++)
        px[i] = (i < upTo ? colours : dim)[shown.tags[i]!]!;
    } else px.fill(colours[0]!);
    sctx.putImageData(img, 0, 0);
    const rect = el.getBoundingClientRect();
    const dpr = globalThis.devicePixelRatio || 1;
    el.width = Math.max(1, Math.round(rect.width * dpr));
    el.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(src, 0, 0, el.width, el.height);
  }, [shown]);

  const onMove = (e: MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const line = Math.floor(((e.clientY - r.top) / r.height) * LINES_PER_FRAME);
    const cycle = Math.floor(((e.clientX - r.left) / r.width) * CYCLES_PER_LINE);
    if (line >= 0 && line < LINES_PER_FRAME && cycle >= 0 && cycle < CYCLES_PER_LINE) {
      setHover({ line, cycle });
    } else setHover(null);
  };

  const y = (line: number) => `${((line + 0.5) / LINES_PER_FRAME) * 100}%`;
  const x = (cycle: number) => `${((cycle + 0.5) / CYCLES_PER_LINE) * 100}%`;
  const beam = status && !status.running ? status.raster.line : null;
  const writes = shown?.events.filter((e) => e.kind === 'write') ?? [];
  const irqs = shown?.events.filter((e) => e.kind === 'irq') ?? [];
  const segs = budget ? segments(budget, pm.parts) : [];
  const others = budget ? rest(budget) : [];
  const counted = record
    ? [...record.counts]
        .filter(([, n]) => n > 0)
        .map(([addr, n]) => ({ addr, n, name: pm.labels.get(addr) ?? `$${hex4(addr)}` }))
    : [];

  return (
    <div
      className="raster"
      aria-label="Raster view and frame budget"
      data-frame={record?.frame ?? 0}
      data-upto={current?.upTo ?? ''}
    >
      <div className="rmap">
        <div className="raxis" aria-hidden="true">
          {[0, TEXT_FIRST, 100, 150, 200, TEXT_LAST, LINES_PER_FRAME - 1].map((l) => (
            <span key={l} style={{ top: y(l) }}>
              {l}
            </span>
          ))}
          <i
            className="band picture"
            style={{ top: y(FIRST_VISIBLE_LINE), bottom: `calc(100% - ${y(PICTURE_LAST)})` }}
            title={`The picture in the app: lines ${FIRST_VISIBLE_LINE}-${PICTURE_LAST}`}
          />
          <i
            className="band text"
            style={{ top: y(TEXT_FIRST), bottom: `calc(100% - ${y(TEXT_LAST)})` }}
            title={`The 25 text rows (display window): lines ${TEXT_FIRST}-${TEXT_LAST}`}
          />
        </div>
        <div
          className="rcanvas"
          style={{ width: MAP_W }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          data-testid="raster-map"
        >
          <canvas ref={canvas} aria-label="What the CPU did in each cycle of the last frame" />
          {[...new Set(lines.filter((l) => l.enabled).map((l) => l.line))]
            .filter((line) => line < LINES_PER_FRAME)
            .map((line) => ({ line }))
            .map((l) => (
              <div
                key={`irq${l.line}`}
                className="rline irqline"
                style={{ top: y(l.line) }}
                title={`Raster interrupt line ${l.line} ($D012 = $${hex2(l.line & 0xff)}, $D011 bit 7 = ${l.line >> 8})`}
              />
            ))}
          {beam !== null && (
            <div className="rline beam" style={{ top: y(beam) }} title={`The beam: line ${beam}`} />
          )}
          {irqs.map((e, i) => (
            <b
              key={`i${i}`}
              className="rmark irq"
              style={{ top: y(e.line) }}
              title={`line ${e.line}: ${eventText(e, labelOf)}`}
            />
          ))}
          {writes.map((e, i) => (
            <b
              key={`w${i}`}
              className="rmark write"
              style={{ top: y(e.line), left: x(e.cycle) }}
              title={`line ${e.line}, cycle ${e.cycle}: ${eventText(e, labelOf)}`}
            />
          ))}
        </div>
      </div>
      <div className="rside">
        <div className="rhead" data-testid="frame-budget">
          <b>Frame budget</b> ·{' '}
          {budget ? budgetText(budget) : record === null ? 'waiting for a whole frame…' : ''}
        </div>
        <div className="rbar" role="img" aria-label="Frame budget by part">
          {budget &&
            [...segs, ...others].map((s) => (
              <span
                key={s.key}
                className={s.hatched ? 'hatched' : undefined}
                style={{ flexGrow: s.cycles, background: s.colour }}
                title={s.title}
              />
            ))}
        </div>
        <ul className="rlegend">
          {segs.map((s) => (
            <li key={s.key} title={s.title}>
              <i className={s.hatched ? 'hatched' : undefined} style={{ background: s.colour }} />
              {s.label} {fmt(s.cycles)}
            </li>
          ))}
          {others.map((s) => (
            <li key={s.key} className="dim" title={s.title}>
              <i style={{ background: s.colour }} />
              {s.label} {fmt(s.cycles)}
            </li>
          ))}
        </ul>
        {!program && (
          <p className="rnote">Assemble &amp; run to see your program’s share by label.</p>
        )}
        <div className="rlist" data-testid="raster-events">
          {current && (
            <div className="rnote" data-testid="raster-paused">
              Paused: the map shows this frame up to the beam, and below it, dimmed, the frame
              before. The budget and this list are the last whole frame’s.
            </div>
          )}
          {hover && shown && (
            <div className="rhover">
              line {hover.line}, cycle {hover.cycle}:{' '}
              {tagText(shown.tags[hover.line * CYCLES_PER_LINE + hover.cycle]!, pm.parts)}
              {shown.upTo !== undefined && hover.line * CYCLES_PER_LINE + hover.cycle >= shown.upTo
                ? ' (the frame before)'
                : ''}
            </div>
          )}
          {runs.length > 0 && (
            <div>
              your code ran on line{runs.length > 1 || runs[0]![0] !== runs[0]![1] ? 's' : ''}{' '}
              {runs
                .slice(0, 4)
                .map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`))
                .join(', ')}
              {runs.length > 4 ? ', …' : ''}
            </div>
          )}
          {lines
            .filter((l) => l.enabled)
            .slice(-2)
            .map((l, i) => (
              <div key={`l${i}`} className="irqtext">
                raster interrupt at line {l.line}
                {l.from >= 0 ? ` (set on line ${l.from})` : ''}
              </div>
            ))}
          {counted.length > 0 && (
            <div title="How many times the instruction at each label ran in the frame">
              ran:{' '}
              {counted
                .slice(0, 6)
                .map((c) => `${c.name} ${fmt(c.n)}×`)
                .join(', ')}
            </div>
          )}
          {record?.events.slice(0, 40).map((e, i) => (
            <div key={i} className={`ev ${e.kind}`}>
              <span>line {e.line}</span> {eventText(e, labelOf)}
            </div>
          ))}
          {record && record.events.length > 40 && (
            <div className="dim">and {record.events.length - 40 + record.lostEvents} more</div>
          )}
        </div>
      </div>
    </div>
  );
}
