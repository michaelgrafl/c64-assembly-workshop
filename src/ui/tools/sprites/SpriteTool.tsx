// The sprite editor (T-074): draw a sprite and get its bytes for the program, and see the 8 sprites
// the running program has. Three views, switched in the tab strip: Draw, Bytes, In the C64.
// The model (pixels, bytes, source, registers) is in ./model.ts; the drawings are saved in
// progress (`sprites`, src/course/progress.ts), so export and import carry them.
import {
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import {
  MAX_SPRITE_DRAWINGS,
  setSpriteDrawings,
  type Progress,
  type SpriteDrawing,
} from '../../../course';
import type { MachineStatus, MemoryRange } from '../../../runtime/protocol';
import { COLOUR_NAMES } from '../../../checks/format';
import { progressStore, useProgress } from '../../course/progressStore';
import { insertAtCursor } from '../../editor/insert';
import { bytesAt, hex2, hex4 } from '../../machine/format';
import { useToolState, useWatch, type ToolProps } from '../kit';
import {
  C64_COLOURS,
  CIA2_PORTS,
  SPRITE_BYTES,
  SPRITE_HEIGHT,
  VIC_REGS,
  blankSprite,
  colourOf,
  inverted,
  liveSprites,
  parseSpriteBytes,
  pixelAt,
  pixelsAcross,
  shifted,
  spriteSource,
  videoMemory,
  withPixel,
  type ByteFormat,
  type Direction,
  type LiveSprite,
  type SpriteColours,
  type SpriteData,
} from './model';

type View = 'draw' | 'bytes' | 'machine';
const VIEWS: [View, string, string][] = [
  ['draw', 'Draw', 'Draw a sprite'],
  ['bytes', 'Bytes', 'The bytes for your program, and pasting bytes in'],
  ['machine', 'In the C64', 'The 8 sprites as the C64 has them now'],
];

// ---- drawings in progress ---------------------------------------------------------------------

const toHex = (d: SpriteData) => Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) =>
  Array.from({ length: SPRITE_BYTES }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16) || 0);

/** A new drawing; blue background as the C64 starts up, white sprite, red and yellow. */
function newDrawing(name: string, bytes: SpriteData = blankSprite()): SpriteDrawing {
  return { name, multicolour: false, bytes: toHex(bytes), colours: [6, 2, 1, 7] };
}

const coloursOf = (d: SpriteDrawing): SpriteColours => ({
  background: d.colours[0],
  mc0: d.colours[1],
  sprite: d.colours[2],
  mc1: d.colours[3],
});

/** The learner's drawings, or one blank drawing that is saved with the first change. */
function drawingsIn(p: Progress): SpriteDrawing[] {
  return p.sprites?.length ? p.sprites : [newDrawing('sprite')];
}

function unusedName(list: readonly SpriteDrawing[], base: string): string {
  const names = new Set(list.map((d) => d.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base}${i}`)) return `${base}${i}`;
}

interface Undo {
  index: number;
  drawing: SpriteDrawing;
}

function useDrawings() {
  const progress = useProgress();
  const list = drawingsIn(progress);
  const [current, setCurrent] = useToolState('sprites.current', 0);
  const [undo, setUndo] = useToolState<Undo[]>('sprites.undo', []);
  const index = Math.min(current, list.length - 1);
  const drawing = list[index]!;

  const save = (next: SpriteDrawing[]) => progressStore.update((p) => setSpriteDrawings(p, next));
  /** Change the current drawing; `undoable` keeps the state before it for Undo. */
  const change = (patch: Partial<SpriteDrawing>, undoable = true) => {
    const latest = drawingsIn(progressStore.get());
    const before = latest[index] ?? drawing;
    if (undoable) setUndo((u) => [...u.slice(-49), { index, drawing: before }]);
    save(latest.map((d, i) => (i === index ? { ...before, ...patch } : d)));
  };
  const add = (d: SpriteDrawing) => {
    const latest = drawingsIn(progressStore.get());
    if (latest.length >= MAX_SPRITE_DRAWINGS) return false;
    save([...latest, d]);
    setCurrent(latest.length);
    return true;
  };
  const remove = () => {
    const latest = drawingsIn(progressStore.get());
    setUndo((u) => [...u.slice(-49), { index: -1, drawing: latest[index]! }]);
    const next = latest.filter((_, i) => i !== index);
    save(next.length ? next : [newDrawing('sprite')]);
    setCurrent(Math.max(0, index - 1));
  };
  const undoLast = () => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo(undo.slice(0, -1));
    const latest = drawingsIn(progressStore.get());
    if (last.index === -1) {
      save([...latest, last.drawing]);
      setCurrent(latest.length);
    } else if (last.index < latest.length) {
      save(latest.map((d, i) => (i === last.index ? last.drawing : d)));
      setCurrent(last.index);
    }
  };
  return {
    list,
    index,
    drawing,
    bytes: fromHex(drawing.bytes),
    /** The current drawing's bytes as saved now (changes are saved synchronously). */
    latest: () => fromHex((drawingsIn(progressStore.get())[index] ?? drawing).bytes),
    select: setCurrent,
    change,
    add,
    remove,
    canUndo: undo.length > 0,
    undoLast,
  };
}

type Drawings = ReturnType<typeof useDrawings>;

// ---- the tool ---------------------------------------------------------------------------------

export function SpriteTool({ status }: ToolProps) {
  const [view, setView] = useToolState<View>('sprites.view', 'draw');
  const [message, setMessage] = useToolState('sprites.message', '');
  const drawings = useDrawings();

  const source = (format: ByteFormat) =>
    spriteSource(drawings.drawing.name, drawings.bytes, drawings.drawing.multicolour, format);
  const output = {
    copy: (format: ByteFormat) => {
      const text = source(format);
      const done = () => setMessage('Copied. Paste it into your program.');
      if (!navigator.clipboard) {
        setMessage('The browser does not allow copying here: use the Bytes view.');
        return;
      }
      navigator.clipboard
        .writeText(text)
        .then(done, () =>
          setMessage('The browser did not allow copying: select the text in the Bytes view.'),
        );
    },
    insert: (format: ByteFormat) => {
      const r = insertAtCursor(source(format));
      setMessage(
        r === 'inserted'
          ? 'Inserted into the editor at the cursor.'
          : r === 'read-only'
            ? 'The file open in the editor is read-only: open one of your own files.'
            : 'There is no editor to insert into.',
      );
    },
  };

  // The views' switch, at the start of each view's first row (not in the tab strip: with it
  // there the tabs would wrap to a second row whenever this tool is open).
  const head = (
    <span className="segmented" role="group" aria-label="Sprite editor view">
      {VIEWS.map(([id, label, title]) => (
        <button
          key={id}
          type="button"
          className="btn"
          aria-pressed={view === id}
          title={title}
          onClick={() => {
            setView(id);
            setMessage('');
          }}
        >
          {label}
        </button>
      ))}
    </span>
  );

  return (
    <div className="sprites">
      {view !== 'machine' && (
        <div className="spritehead">
          {head}
          <DrawingPicker d={drawings} />
        </div>
      )}
      {view === 'draw' && <DrawView d={drawings} output={output} message={message} />}
      {view === 'bytes' && (
        <BytesView d={drawings} output={output} message={message} setMessage={setMessage} />
      )}
      {view === 'machine' && (
        <MachineView
          head={head}
          status={status}
          onEdit={(s, bytes, colours) => {
            const name = unusedName(drawings.list, `sprite${s.n}`);
            const d = { ...newDrawing(name, bytes), multicolour: s.multicolour, colours };
            if (drawings.add(d)) {
              setView('draw');
              setMessage(`A copy of sprite ${s.n} from ${dollar(s.dataAddr ?? 0)}.`);
            }
          }}
        />
      )}
    </div>
  );
}

const dollar = (a: number) => `$${hex4(a)}`;

interface Output {
  copy: (format: ByteFormat) => void;
  insert: (format: ByteFormat) => void;
}

// ---- Draw -------------------------------------------------------------------------------------

/** What each pixel value is, by mode, named as the VIC-II names the colour source. */
function pens(
  multicolour: boolean,
): { value: number; bits: string; name: string; colour: number }[] {
  return multicolour
    ? [
        { value: 1, bits: '01', name: '$D025 multicolour 0', colour: 1 },
        { value: 2, bits: '10', name: 'sprite colour $D027+n', colour: 2 },
        { value: 3, bits: '11', name: '$D026 multicolour 1', colour: 3 },
        { value: 0, bits: '00', name: 'transparent', colour: 0 },
      ]
    : [
        { value: 1, bits: '1', name: 'sprite colour $D027+n', colour: 2 },
        { value: 0, bits: '0', name: 'transparent', colour: 0 },
      ];
}

const COLOUR_REG = ['$D021 background', '$D025', '$D027+n', '$D026'];

function DrawView({ d, output, message }: { d: Drawings; output: Output; message: string }) {
  const { drawing, bytes } = d;
  const mc = drawing.multicolour;
  const colours = coloursOf(drawing);
  const [pen, setPen] = useToolState('sprites.pen', 1);
  const [cursor, setCursor] = useToolState('sprites.cursor', { x: 0, y: 0 });
  const across = pixelsAcross(mc);
  const usePen = mc ? pen : Math.min(pen, 1);
  const stroke = useRef<number | null>(null);

  useEffect(() => {
    const end = () => (stroke.current = null);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, []);

  const paint = (x: number, y: number, value: number, undoable: boolean) => {
    // the store's bytes, not this render's: a stroke changes several pixels between renders
    const now = d.latest();
    if (pixelAt(now, mc, x, y) === value && !undoable) return;
    d.change({ bytes: toHex(withPixel(now, mc, x, y, value)) }, undoable);
  };
  /** Start a stroke: paint with the pen, or erase when the pixel already has the pen's value. */
  const begin = (x: number, y: number, erase: boolean) => {
    const value = erase || pixelAt(d.latest(), mc, x, y) === usePen ? 0 : usePen;
    stroke.current = value;
    paint(x, y, value, true);
  };

  const cellAt = (e: PointerEvent): { x: number; y: number } | null => {
    const el = document.elementFromPoint?.(e.clientX, e.clientY) as HTMLElement | null;
    const x = Number(el?.dataset.x);
    const y = Number(el?.dataset.y);
    return el?.dataset.x !== undefined && Number.isInteger(x) && Number.isInteger(y)
      ? { x, y }
      : null;
  };

  const onKey = (e: KeyboardEvent) => {
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      setCursor({
        x: Math.min(across - 1, Math.max(0, cursor.x + m[0])),
        y: Math.min(SPRITE_HEIGHT - 1, Math.max(0, cursor.y + m[1])),
      });
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      begin(Math.min(cursor.x, across - 1), cursor.y, false);
      stroke.current = null;
    }
  };

  const edit = (bytesNext: number[]) => d.change({ bytes: toHex(bytesNext) });
  const shift = (dir: Direction) => edit(shifted(bytes, mc, dir));

  return (
    <div className="spritedraw">
      <div className="spriteleft">
        <div
          className={'spritegrid' + (mc ? ' mc' : '')}
          role="application"
          tabIndex={0}
          aria-label={`Sprite grid, ${across} by ${SPRITE_HEIGHT} pixels. Arrow keys move, Space paints with the chosen colour or clears a pixel that has it.`}
          data-testid="sprite-grid"
          onKeyDown={onKey}
          onContextMenu={(e) => e.preventDefault()}
          onPointerMove={(e) => {
            if (stroke.current === null) return;
            const c = cellAt(e);
            if (c) paint(c.x, c.y, stroke.current, false);
          }}
        >
          {Array.from({ length: SPRITE_HEIGHT }, (_, y) =>
            Array.from({ length: across }, (_, x) => {
              const v = pixelAt(bytes, mc, x, y);
              return (
                <div
                  key={`${x},${y}`}
                  data-x={x}
                  data-y={y}
                  data-v={v}
                  className={
                    'px' + (v ? ' on' : '') + (cursor.x === x && cursor.y === y ? ' cur' : '')
                  }
                  style={{ background: C64_COLOURS[colourOf(v, mc, colours)] }}
                  onPointerDown={(e) => {
                    if (e.button !== 0 && e.button !== 2) return;
                    e.preventDefault();
                    (e.currentTarget.parentElement as HTMLElement | null)?.focus();
                    setCursor({ x, y });
                    begin(x, y, e.button === 2);
                  }}
                />
              );
            }),
          )}
        </div>
        <div className="spriteedits">
          <button
            type="button"
            className="btn"
            title="Clear every pixel"
            onClick={() => edit(blankSprite())}
          >
            Clear
          </button>
          <button
            type="button"
            className="btn"
            title="Flip every bit (in multicolour 00↔11, 01↔10)"
            onClick={() => edit(inverted(bytes))}
          >
            Invert
          </button>
          {(
            [
              ['left', '←'],
              ['right', '→'],
              ['up', '↑'],
              ['down', '↓'],
            ] as const
          ).map(([dir, arrow]) => (
            <button
              key={dir}
              type="button"
              className="btn"
              aria-label={`Shift ${dir}`}
              title={`Shift the picture ${dir} by one pixel (what falls off comes back on the other side)`}
              onClick={() => shift(dir)}
            >
              {arrow}
            </button>
          ))}
        </div>
      </div>
      <div className="spriteside">
        <div className="spritemode">
          <div className="segmented" role="group" aria-label="Mode">
            {[false, true].map((m) => (
              <button
                key={String(m)}
                type="button"
                className="btn"
                aria-pressed={mc === m}
                title={
                  m
                    ? 'Multicolour ($D01C bit n set): 12 double-wide pixels across, 3 colours'
                    : 'Hires ($D01C bit n clear): 24 pixels across, 1 colour'
                }
                onClick={() => d.change({ multicolour: m })}
              >
                {m ? 'Multicolour' : 'Hires'}
              </button>
            ))}
          </div>
          <button type="button" className="btn" disabled={!d.canUndo} onClick={d.undoLast}>
            Undo
          </button>
        </div>
        <fieldset className="pens">
          <legend>Pixel colour (bits: source)</legend>
          {pens(mc).map((p) => (
            <div key={p.value} className="pen">
              <label
                title={
                  p.value
                    ? `Draw ${p.bits}: ${p.name}`
                    : `Draw ${p.bits}: transparent, what is behind the sprite shows (here the background, $D021)`
                }
              >
                <input
                  type="radio"
                  name="sprite-pen"
                  checked={usePen === p.value}
                  onChange={() => setPen(p.value)}
                />
                <span
                  className="swatch"
                  style={{ background: C64_COLOURS[drawing.colours[p.colour]!] }}
                />
                <code>{p.bits}</code> {p.name}
              </label>
              <select
                aria-label={`Preview colour of ${COLOUR_REG[p.colour]}`}
                title="Only for the preview: your program sets this colour"
                value={drawing.colours[p.colour]}
                onChange={(e) => {
                  const c = [...drawing.colours] as SpriteDrawing['colours'];
                  c[p.colour] = Number(e.target.value);
                  d.change({ colours: c }, false);
                }}
              >
                {COLOUR_NAMES.map((name, i) => (
                  <option key={i} value={i}>
                    {i} {name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </fieldset>
        <div className="spriteout">
          <button
            type="button"
            className="btn"
            title="Copy the 64 bytes as 64tass source"
            onClick={() => output.copy('binary')}
          >
            Copy bytes
          </button>
          <button
            type="button"
            className="btn"
            title="Put the 64 bytes into the editor at the cursor, as 64tass source"
            onClick={() => output.insert('binary')}
          >
            Insert at cursor
          </button>
        </div>
        <p className="spritemsg" role="status">
          {message}
        </p>
      </div>
    </div>
  );
}

function DrawingPicker({ d }: { d: Drawings }) {
  return (
    <div className="spritepick">
      <select
        aria-label="Drawing"
        value={d.index}
        onChange={(e) => d.select(Number(e.target.value))}
      >
        {d.list.map((s, i) => (
          <option key={i} value={i}>
            {s.name || '(no name)'}
          </option>
        ))}
      </select>
      <input
        aria-label="Name of the drawing (the label in the source)"
        value={d.drawing.name}
        maxLength={40}
        spellCheck={false}
        onChange={(e) => d.change({ name: e.target.value }, false)}
      />
      <button
        type="button"
        className="btn"
        aria-label="New drawing"
        title="New drawing"
        disabled={d.list.length >= MAX_SPRITE_DRAWINGS}
        onClick={() => d.add(newDrawing(unusedName(d.list, 'sprite')))}
      >
        +
      </button>
      <button
        type="button"
        className="btn"
        aria-label="Delete drawing"
        title="Delete this drawing (Undo brings it back)"
        onClick={d.remove}
      >
        ✕
      </button>
    </div>
  );
}

// ---- Bytes ------------------------------------------------------------------------------------

function BytesView({
  d,
  output,
  message,
  setMessage,
}: {
  d: Drawings;
  output: Output;
  message: string;
  setMessage: (m: string) => void;
}) {
  const [format, setFormat] = useToolState<ByteFormat>('sprites.format', 'binary');
  /** What the learner typed or pasted; null shows the drawing's source. */
  const [typed, setTyped] = useToolState<string | null>('sprites.typed', null);
  const generated = spriteSource(d.drawing.name, d.bytes, d.drawing.multicolour, format);
  const text = typed ?? generated;

  const use = () => {
    const r = parseSpriteBytes(text);
    if ('error' in r) {
      setMessage(r.error);
      return;
    }
    d.change({ bytes: toHex(r.bytes) });
    setTyped(null);
    setMessage(
      `Read ${r.extra ? 64 : 63} bytes into "${d.drawing.name}"${r.extra ? ' (the 64th is padding)' : ''}.`,
    );
  };

  return (
    <div className="spritebytes">
      <textarea
        aria-label="The sprite's bytes as 64tass source; paste bytes here to edit them"
        spellCheck={false}
        value={text}
        onChange={(e) => setTyped(e.target.value)}
      />
      <div className="spriteout">
        <select
          aria-label="Number format"
          value={format}
          onChange={(e) => {
            setFormat(e.target.value as ByteFormat);
            setTyped(null);
          }}
        >
          <option value="binary">%binary</option>
          <option value="hex">$hex</option>
        </select>
        {typed === null ? (
          <>
            <button type="button" className="btn" onClick={() => output.copy(format)}>
              Copy
            </button>
            <button type="button" className="btn" onClick={() => output.insert(format)}>
              Insert at cursor
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="btn pri"
              title="Read 63 or 64 bytes from the text into this drawing"
              onClick={use}
            >
              Use these bytes
            </button>
            <button type="button" className="btn" onClick={() => setTyped(null)}>
              Back to the drawing’s bytes
            </button>
          </>
        )}
      </div>
      <p className="spritemsg" role="status">
        {message || (typed === null ? 'Paste a sprite’s bytes over this text to draw them.' : '')}
      </p>
    </div>
  );
}

// ---- In the C64 -------------------------------------------------------------------------------

/** The memory the live view reads: registers, ports, then the pointers and data they name. */
function useLiveMemory(status: MachineStatus | null) {
  const vic = bytesAt(status, VIC_REGS.addr, VIC_REGS.length)?.bytes ?? null;
  const cia = bytesAt(status, CIA2_PORTS.addr, CIA2_PORTS.length)?.bytes ?? null;
  const mem = vic && cia ? videoMemory(vic[0x18]!, cia[0]!, cia[2]!) : null;
  const pointers = mem ? (bytesAt(status, mem.pointers, 8)?.bytes ?? null) : null;
  const sprites = vic && mem ? liveSprites(vic, pointers, mem) : null;

  // Memoised by value: a new array would send `watch` again with every status.
  const key = [mem?.pointers, ...(sprites ?? []).map((s) => s.dataAddr)].join(',');
  const ranges = useMemo<MemoryRange[]>(() => {
    const [ptrs, ...data] = key.split(',').map((s) => (s === '' ? null : Number(s)));
    const r: MemoryRange[] = [VIC_REGS, CIA2_PORTS];
    if (ptrs != null) r.push({ addr: ptrs, length: 8 });
    for (const a of new Set(data)) if (a != null) r.push({ addr: a, length: 64 });
    return r;
  }, [key]);
  useWatch(ranges);

  const data = (s: LiveSprite) =>
    s.dataAddr === null ? null : (bytesAt(status, s.dataAddr, SPRITE_BYTES)?.bytes ?? null);
  return { vic, mem, sprites, data };
}

function MachineView({
  head,
  status,
  onEdit,
}: {
  head: ReactNode;
  status: MachineStatus | null;
  onEdit: (s: LiveSprite, bytes: number[], colours: SpriteDrawing['colours']) => void;
}) {
  const { vic, mem, sprites, data } = useLiveMemory(status);
  if (!vic || !mem || !sprites) {
    return (
      <div className="spritehead">
        {head}
        <span className="spritemsg">Reading the VIC-II… (the C64 must be started)</span>
      </div>
    );
  }
  const background = vic[0x21]! & 15;
  const mc0 = vic[0x25]! & 15;
  const mc1 = vic[0x26]! & 15;
  const swatch = (c: number, reg: string) => (
    <span className="swatched" title={`${reg}: ${c} ${COLOUR_NAMES[c]}`}>
      <span className="swatch" style={{ background: C64_COLOURS[c] }} />
      {reg}
    </span>
  );
  return (
    <div className="spritelive" data-testid="sprite-live">
      <div className="spritehead">
        {head}
        <span className="livehead">
          Screen {dollar(mem.screen)} · pointers {dollar(mem.pointers)}–{dollar(mem.pointers + 7)}
          {mem.bank ? ` · VIC bank ${dollar(mem.bank)}` : ''} {swatch(mc0, '$D025')}{' '}
          {swatch(mc1, '$D026')} {swatch(background, '$D021')}
        </span>
      </div>
      <div className="livegrid">
        {sprites.map((s) => {
          const bytes = data(s);
          const colours: SpriteColours = { background, mc0, sprite: s.colour, mc1 };
          return (
            <div
              key={s.n}
              className={'livesprite' + (s.enabled ? '' : ' off')}
              data-testid={`live-sprite-${s.n}`}
            >
              <div className="livetop">
                <button
                  type="button"
                  className="livepic"
                  disabled={!bytes}
                  aria-label={`Edit a copy of sprite ${s.n}`}
                  title={`Edit a copy of sprite ${s.n}'s picture in a new drawing${s.charRom ? '. The VIC-II reads this address from the character ROM, not the RAM shown here.' : ''}`}
                  onClick={() =>
                    bytes && onEdit(s, Array.from(bytes), [background, mc0, s.colour, mc1])
                  }
                >
                  {bytes ? (
                    <SpritePicture data={bytes} multicolour={s.multicolour} colours={colours} />
                  ) : (
                    <svg width="48" height="42" aria-hidden="true" />
                  )}
                </button>
                <div className="liveinfo">
                  <div title={`$D015 bit ${s.n}`}>
                    <b>#{s.n}</b> {s.enabled ? 'on' : 'off'}
                  </div>
                  <div
                    title={`$D01C bit ${s.n}; colour $D02${(7 + s.n).toString(16).toUpperCase()}`}
                  >
                    <span
                      className="swatch"
                      title={`$D02${(7 + s.n).toString(16).toUpperCase()}: ${s.colour} ${COLOUR_NAMES[s.colour]}`}
                      style={{ background: C64_COLOURS[s.colour] }}
                    />{' '}
                    {s.multicolour ? 'multi' : 'hires'}
                  </div>
                  {(s.expandX || s.expandY) && (
                    <div title="Expanded: $D01D (wide), $D017 (tall)">
                      ×2 {s.expandX ? 'W' : ''}
                      {s.expandY ? 'H' : ''}
                    </div>
                  )}
                </div>
              </div>
              <div className="livetext" title="$D000+2n, the 9th bit in $D010; $D001+2n">
                X {s.x} · Y {s.y}
              </div>
              <div className="livetext" title="Pointer × 64 = the data's address">
                {s.pointer === null ? '…' : `$${hex2(s.pointer)} → ${dollar(s.dataAddr!)}`}
                {s.charRom && <span className="warn"> ROM</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** A sprite's picture as SVG: one path per colour, a C64 pixel per unit. */
export function SpritePicture({
  data,
  multicolour,
  colours,
}: {
  data: SpriteData;
  multicolour: boolean;
  colours: SpriteColours;
}) {
  const paths = new Map<number, string>();
  const w = multicolour ? 2 : 1;
  for (let y = 0; y < SPRITE_HEIGHT; y++) {
    for (let x = 0; x < pixelsAcross(multicolour); x++) {
      const v = pixelAt(data, multicolour, x, y);
      if (!v) continue;
      const c = colourOf(v, multicolour, colours);
      paths.set(c, (paths.get(c) ?? '') + `M${x * w} ${y}h${w}v1h-${w}z`);
    }
  }
  return (
    <svg viewBox="0 0 24 21" width="48" height="42" shapeRendering="crispEdges" aria-hidden="true">
      <rect width="24" height="21" fill={C64_COLOURS[colours.background]} />
      {[...paths].map(([c, d]) => (
        <path key={c} d={d} fill={C64_COLOURS[c]} data-colour={c} />
      ))}
    </svg>
  );
}
