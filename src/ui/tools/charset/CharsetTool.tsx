// The character-set editor (T-075): draw custom characters (bricks, a ball, a paddle end) and get
// their bytes for the program, and see the 256 characters the VIC-II uses now. Three views,
// switched inside the panel: Draw, Bytes, In the C64. The model (pixels, bytes, source, where the
// VIC-II reads) is in ./model.ts; the sets are saved in progress (`charsets`,
// src/course/progress.ts), so export and import carry them.
//
// The ROM shapes a new character starts from, and the live set, are read from the machine with
// `readVic` (memory as the VIC-II sees it: the character ROM at $1000/$9000, RAM elsewhere), never
// from bytes in this source (ADR-0007).
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_CHARSETS, setCharsets, type CharsetChar, type CharsetDrawing } from '../../../course';
import type { MachineClient } from '../../../runtime/client';
import type { MachineStatus, MemoryRange } from '../../../runtime/protocol';
import { COLOUR_NAMES } from '../../../checks/format';
import { bytesAt, hex2, hex4 } from '../../machine/format';
import { useToolState, useWatch, type ToolProps } from '../kit';
import { inverted, type Direction } from '../shared/bits';
import { C64_COLOURS } from '../shared/colours';
import { EditButtons, PixelGrid } from '../shared/PixelGrid';
import { DrawingPicker, Pens, ViewSwitch, outputActions, type Pen } from '../shared/parts';
import type { ByteFormat } from '../shared/source';
import { unusedName, useDrawingList } from '../shared/useDrawingList';
import { CIA2_PORTS, VIC_REGS } from '../shared/vic';
import {
  CHAR_BYTES,
  CHAR_SIZE,
  ROM_SETS,
  SET_BYTES,
  blankChar,
  charAcross,
  charColourOf,
  charIn,
  charPixel,
  charsetSource,
  hexCode,
  liveCharset,
  parseCharBytes,
  shiftedChar,
  withCharPixel,
  type CharColours,
  type EditedChar,
} from './model';

type View = 'draw' | 'bytes' | 'machine';
const VIEWS: [View, string, string][] = [
  ['draw', 'Draw', 'Draw characters'],
  ['bytes', 'Bytes', 'The bytes for your program, and pasting bytes in'],
  ['machine', 'In the C64', 'The 256 characters the VIC-II uses now'],
];

const code$ = (code: number) => `$${hexCode(code).toUpperCase()}`;
const dollar = (a: number) => `$${hex4(a)}`;

// ---- sets in progress -------------------------------------------------------------------------

const toHex = (d: ArrayLike<number>) =>
  Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
const fromHex = (h: string) =>
  Array.from({ length: CHAR_BYTES }, (_, i) => parseInt(h.slice(i * 2, i * 2 + 2), 16) || 0);

/** A new set: blue background and light blue characters as the C64 starts up, red, dark grey. */
function newSet(name: string): CharsetDrawing {
  return { name, colours: [6, 2, 11, 14], chars: [] };
}

const coloursOf = (s: CharsetDrawing): CharColours => ({
  background: s.colours[0],
  bg1: s.colours[1],
  bg2: s.colours[2],
  cell: s.colours[3],
});

const edited = (c: CharsetChar): EditedChar => ({
  code: c.code,
  multicolour: c.multicolour,
  bytes: fromHex(c.bytes),
});

/** The set with these characters added or replaced, by screen code. */
function withChars(chars: readonly CharsetChar[], add: readonly EditedChar[]): CharsetChar[] {
  const by = new Map(chars.map((c) => [c.code, c]));
  for (const c of add) by.set(c.code, { ...c, bytes: toHex(c.bytes) });
  return [...by.values()].sort((a, b) => a.code - b.code);
}

function useSets() {
  const l = useDrawingList<CharsetDrawing>({
    prefix: 'charset',
    read: (p) => p.charsets,
    write: setCharsets,
    blank: () => newSet('chars'),
    max: MAX_CHARSETS,
  });
  const [wanted, setCode] = useToolState<number | null>('charset.code', null);
  const chars = l.drawing.chars;
  const current = chars.find((c) => c.code === wanted) ?? chars[0] ?? null;
  return {
    ...l,
    current,
    setCode,
    /** Add or replace characters (undoable) and select the first. */
    put: (add: readonly EditedChar[]) => {
      l.change((s) => ({ chars: withChars(s.chars, add) }));
      if (add[0]) setCode(add[0].code);
    },
    /** Change the selected character as saved now (a stroke changes it between renders). */
    changeChar: (code: number, patch: Partial<CharsetChar>, undoable = true) =>
      l.change(
        (s) => ({ chars: s.chars.map((c) => (c.code === code ? { ...c, ...patch } : c)) }),
        undoable,
      ),
    latestChar: (code: number) => l.latest().chars.find((c) => c.code === code) ?? null,
    removeChar: (code: number) => {
      const i = chars.findIndex((c) => c.code === code);
      l.change((s) => ({ chars: s.chars.filter((c) => c.code !== code) }));
      const next = chars[i + 1] ?? chars[i - 1];
      setCode(next ? next.code : null);
    },
  };
}

type Sets = ReturnType<typeof useSets>;

// ---- the character ROM, read from the machine once ----------------------------------------------

let romCache: Uint8Array | null = null;

/** The 4 KB character ROM as the VIC-II reads it at $1000 in bank 0; null until it has arrived. */
function useCharRom(client: MachineClient | null): Uint8Array | null {
  const [rom, setRom] = useState(romCache);
  useEffect(() => {
    if (rom || !client) return;
    let alive = true;
    client
      .call({ op: 'readVic', addr: 0x1000, length: 0x1000 })
      .then((bytes) => {
        romCache = bytes;
        if (alive) setRom(bytes);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [rom, client]);
  return rom;
}

// ---- the tool ---------------------------------------------------------------------------------

export function CharsetTool({ client, status }: ToolProps) {
  const [view, setView] = useToolState<View>('charset.view', 'draw');
  const [message, setMessage] = useToolState('charset.message', '');
  const sets = useSets();
  const actions = outputActions(setMessage);
  const source = (format: ByteFormat) =>
    charsetSource(sets.drawing.name, sets.drawing.chars.map(edited), format);
  const output: Output = {
    copy: (format) => actions.copy(source(format)),
    insert: (format) => actions.insert(source(format)),
  };

  const head = (
    <ViewSwitch
      label="Character set editor view"
      views={VIEWS}
      view={view}
      onChange={(v) => {
        setView(v);
        setMessage('');
      }}
    />
  );

  return (
    <div className="charset">
      {view !== 'machine' && (
        <div className="charhead">
          {head}
          <DrawingPicker
            noun="character set"
            names={sets.list.map((s) => s.name)}
            index={sets.index}
            select={sets.select}
            rename={(name) => sets.change({ name }, false)}
            add={() => sets.add(newSet(unusedName(sets.list, 'chars')))}
            remove={sets.remove}
            canAdd={sets.list.length < MAX_CHARSETS}
          />
        </div>
      )}
      {view === 'draw' && (
        <DrawView
          s={sets}
          client={client}
          output={output}
          message={message}
          setMessage={setMessage}
        />
      )}
      {view === 'bytes' && (
        <BytesView s={sets} output={output} message={message} setMessage={setMessage} />
      )}
      {view === 'machine' && (
        <MachineView
          head={head}
          client={client}
          status={status}
          s={sets}
          onEdit={(c, at) => {
            sets.put([c]);
            setView('draw');
            setMessage(`A copy of screen code ${code$(c.code)} from ${dollar(at)}.`);
          }}
        />
      )}
    </div>
  );
}

interface Output {
  copy: (format: ByteFormat) => void;
  insert: (format: ByteFormat) => void;
}

// ---- pictures -----------------------------------------------------------------------------------

/** A character as SVG: one path per colour, a C64 pixel per unit. Memoised on its bytes. */
export const CharPicture = memo(function CharPicture({
  hex,
  multicolour,
  colours,
  size,
}: {
  /** The 8 bytes as hex, so equal pictures compare equal. */
  hex: string;
  multicolour: boolean;
  colours: CharColours;
  size: number;
}) {
  const data = fromHex(hex);
  const paths = new Map<number, string>();
  const w = multicolour ? 2 : 1;
  for (let y = 0; y < CHAR_SIZE; y++) {
    for (let x = 0; x < charAcross(multicolour); x++) {
      const v = charPixel(data, multicolour, x, y);
      const c = charColourOf(v, multicolour, colours);
      if (c === colours.background) continue;
      paths.set(c, (paths.get(c) ?? '') + `M${x * w} ${y}h${w}v1h-${w}z`);
    }
  }
  return (
    <svg
      viewBox="0 0 8 8"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <rect width="8" height="8" fill={C64_COLOURS[colours.background]} />
      {[...paths].map(([c, d]) => (
        <path key={c} d={d} fill={C64_COLOURS[c]} data-colour={c} />
      ))}
    </svg>
  );
}, sameColours);

function sameColours(
  a: { hex: string; multicolour: boolean; colours: CharColours; size: number },
  b: typeof a,
): boolean {
  return (
    a.hex === b.hex &&
    a.multicolour === b.multicolour &&
    a.size === b.size &&
    a.colours.background === b.colours.background &&
    a.colours.bg1 === b.colours.bg1 &&
    a.colours.bg2 === b.colours.bg2 &&
    a.colours.cell === b.colours.cell
  );
}

/**
 * 128 characters of a 2 KB set (`page` 0: screen codes $00-$7F, 1: $80-$FF), 16 to a row, each
 * a button with its screen code.
 */
function CharTable({
  set,
  page,
  colours,
  multicolour,
  selected,
  marked,
  onPick,
  label,
  testId,
}: {
  set: ArrayLike<number>;
  page: number;
  colours: CharColours;
  multicolour: boolean;
  selected: number | null;
  marked?: ReadonlySet<number>;
  onPick: (code: number) => void;
  label: (code: number) => string;
  testId: string;
}) {
  return (
    <div className="chartable" role="group" aria-label="Characters" data-testid={testId}>
      {Array.from({ length: 128 }, (_, i) => {
        const code = page * 128 + i;
        return (
          <button
            key={code}
            type="button"
            className={'chartile' + (marked?.has(code) ? ' inset' : '')}
            aria-pressed={selected === code}
            aria-label={`Screen code ${code$(code)}`}
            title={label(code)}
            data-code={code}
            onClick={() => onPick(code)}
          >
            <CharPicture
              hex={toHex(charIn(set, code))}
              multicolour={multicolour}
              colours={colours}
              size={16}
            />
          </button>
        );
      })}
    </div>
  );
}

function PageSwitch({ page, setPage }: { page: number; setPage: (p: number) => void }) {
  return (
    <span className="segmented" role="group" aria-label="Screen codes">
      {['$00–$7F', '$80–$FF'].map((t, p) => (
        <button
          key={t}
          type="button"
          className="btn"
          aria-pressed={page === p}
          title={p ? 'Screen codes 128-255' : 'Screen codes 0-127'}
          onClick={() => setPage(p)}
        >
          {t}
        </button>
      ))}
    </span>
  );
}

// ---- Draw ---------------------------------------------------------------------------------------

/** What each pixel value is, by mode, named as the VIC-II names the colour source. */
function pens(multicolour: boolean): Pen[] {
  const list = multicolour
    ? [
        { value: 1, bits: '01', name: '$D022 background 1', colour: 1 },
        { value: 2, bits: '10', name: '$D023 background 2', colour: 2 },
        { value: 3, bits: '11', name: 'colour RAM (bits 0-2)', colour: 3 },
        { value: 0, bits: '00', name: '$D021 background', colour: 0 },
      ]
    : [
        { value: 1, bits: '1', name: 'colour RAM', colour: 3 },
        { value: 0, bits: '0', name: '$D021 background', colour: 0 },
      ];
  return list.map((p) => ({
    ...p,
    title:
      p.value === 3
        ? 'Draw 11: the cell’s colour from colour RAM; in multicolour only bits 0-2 count, bit 3 must be set'
        : p.value === 1 && !multicolour
          ? 'Draw 1: the cell’s colour from colour RAM ($D800 + the cell)'
          : `Draw ${p.bits}: ${p.name}`,
  }));
}

const COLOUR_REG = ['$D021', '$D022', '$D023', 'colour RAM'];

function DrawView({
  s,
  client,
  output,
  message,
  setMessage,
}: {
  s: Sets;
  client: MachineClient | null;
  output: Output;
  message: string;
  setMessage: (m: string) => void;
}) {
  const [picking, setPicking] = useToolState('charset.picking', false);
  const c = s.current;
  if (picking || !c) {
    return (
      <AddView
        s={s}
        client={client}
        onDone={(msg) => {
          setPicking(false);
          setMessage(msg);
        }}
        canCancel={!!c}
      />
    );
  }
  return (
    <CharEditor
      s={s}
      c={c}
      output={output}
      message={message}
      onAdd={() => {
        setPicking(true);
        setMessage('');
      }}
    />
  );
}

function CharEditor({
  s,
  c,
  output,
  message,
  onAdd,
}: {
  s: Sets;
  c: CharsetChar;
  output: Output;
  message: string;
  onAdd: () => void;
}) {
  const set = s.drawing;
  const mc = c.multicolour;
  const colours = coloursOf(set);
  const bytes = fromHex(c.bytes);
  const [pen, setPen] = useToolState('charset.pen', 1);
  const across = charAcross(mc);
  const usePen = mc ? pen : Math.min(pen, 1);

  const latest = () => fromHex(s.latestChar(c.code)?.bytes ?? c.bytes);
  const paint = (x: number, y: number, value: number, undoable: boolean) => {
    const now = latest();
    if (charPixel(now, mc, x, y) === value && !undoable) return;
    s.changeChar(c.code, { bytes: toHex(withCharPixel(now, mc, x, y, value)) }, undoable);
  };
  const begin = (x: number, y: number, erase: boolean) => {
    const value = erase || charPixel(latest(), mc, x, y) === usePen ? 0 : usePen;
    paint(x, y, value, true);
    return value;
  };
  const edit = (next: number[]) => s.changeChar(c.code, { bytes: toHex(next) });

  return (
    <div className="chardraw">
      <div className="charleft">
        <PixelGrid
          across={across}
          rows={CHAR_SIZE}
          value={(x, y) => charPixel(bytes, mc, x, y)}
          colour={(v) => charColourOf(v, mc, colours)}
          begin={begin}
          paint={(x, y, v) => paint(x, y, v, false)}
          cursorKey="charset.cursor"
          className={'pixgrid chargrid' + (mc ? ' mc' : '')}
          testId="char-grid"
          label={`Character ${code$(c.code)}, ${across} by 8 pixels. Arrow keys move, Space paints with the chosen colour or clears a pixel that has it.`}
        />
        <EditButtons
          className="charedits"
          clear={() => edit(blankChar())}
          invert={() => edit(inverted(bytes))}
          shift={(dir: Direction) => edit(shiftedChar(bytes, mc, dir))}
        />
      </div>
      <div className="charside">
        <div className="charstrip" role="group" aria-label="The characters of this set">
          {set.chars.map((ch) => (
            <button
              key={ch.code}
              type="button"
              className="stripchar"
              aria-pressed={ch.code === c.code}
              aria-label={`Screen code ${code$(ch.code)}`}
              title={`Screen code ${code$(ch.code)} (${ch.code}), ${ch.multicolour ? 'multicolour' : 'hires'}`}
              onClick={() => s.setCode(ch.code)}
            >
              <CharPicture
                hex={ch.bytes}
                multicolour={ch.multicolour}
                colours={colours}
                size={16}
              />
              <span>{hexCode(ch.code)}</span>
            </button>
          ))}
          <button
            type="button"
            className="btn stripadd"
            aria-label="Add a character"
            title="Add a character to this set, starting from its shape in the character ROM"
            onClick={onAdd}
          >
            +
          </button>
        </div>
        <div className="charmode">
          <div className="segmented" role="group" aria-label="Mode">
            {[false, true].map((m) => (
              <button
                key={String(m)}
                type="button"
                className="btn"
                aria-pressed={mc === m}
                title={
                  m
                    ? 'Multicolour text mode ($D016 bit 4 set, colour RAM 8-15): 4 double-wide pixels across, 4 colours'
                    : 'Hires: 8 pixels across, 1 colour on the background'
                }
                onClick={() => s.changeChar(c.code, { multicolour: m })}
              >
                {m ? 'Multicolour' : 'Hires'}
              </button>
            ))}
          </div>
          <button type="button" className="btn" disabled={!s.canUndo} onClick={s.undoLast}>
            Undo
          </button>
          <button
            type="button"
            className="btn"
            aria-label={`Remove screen code ${code$(c.code)} from the set`}
            title="Remove this character from the set (Undo brings it back)"
            onClick={() => s.removeChar(c.code)}
          >
            Remove {code$(c.code)}
          </button>
        </div>
        <Pens
          pens={pens(mc)}
          pen={usePen}
          setPen={setPen}
          colours={set.colours.map((v, i) => (mc && i === 3 ? v & 7 : v))}
          setColour={(i, colour) => {
            const next = [...set.colours] as CharsetDrawing['colours'];
            next[i] = colour;
            s.change({ colours: next }, false);
          }}
          colourLabels={COLOUR_REG}
          colourCount={(i) => (mc && i === 3 ? 8 : 16)}
          radioName="charset-pen"
        />
        <div className="charout">
          <button
            type="button"
            className="btn"
            title="Copy the set’s characters as 64tass source"
            onClick={() => output.copy('binary')}
          >
            Copy bytes
          </button>
          <button
            type="button"
            className="btn"
            title="Put the set’s characters into the editor at the cursor, as 64tass source"
            onClick={() => output.insert('binary')}
          >
            Insert at cursor
          </button>
        </div>
        <p className="charmsg" role="status">
          {message}
        </p>
      </div>
    </div>
  );
}

/** Pick a screen code to add, shown with its shape in one of the character ROM's sets. */
function AddView({
  s,
  client,
  onDone,
  canCancel,
}: {
  s: Sets;
  client: MachineClient | null;
  onDone: (message: string) => void;
  canCancel: boolean;
}) {
  const rom = useCharRom(client);
  const [romSet, setRomSet] = useToolState('charset.romSet', 0);
  const [page, setPage] = useToolState('charset.addPage', 0);
  const set = s.drawing;
  const inSet = new Set(set.chars.map((c) => c.code));
  const offset = ROM_SETS[romSet]!.offset;
  return (
    <div className="charadd">
      {rom ? (
        <CharTable
          set={rom.subarray(offset, offset + SET_BYTES)}
          page={page}
          colours={coloursOf(set)}
          multicolour={false}
          selected={null}
          marked={inSet}
          testId="char-add"
          label={(code) =>
            `Screen code ${code$(code)} (${code})` +
            (inSet.has(code) ? ': in this set, click to draw it' : ': add it to this set')
          }
          onPick={(code) => {
            if (inSet.has(code)) {
              s.setCode(code);
              onDone('');
              return;
            }
            s.put([{ code, multicolour: false, bytes: charIn(rom, code, offset) }]);
            onDone(
              `Added screen code ${code$(code)} with its ROM shape (${ROM_SETS[romSet]!.short}).`,
            );
          }}
        />
      ) : (
        <p className="charmsg">Reading the character ROM… (the C64 must be started)</p>
      )}
      <div className="charaddside">
        <p className="charnote">
          {set.chars.length
            ? 'Add a character: click a screen code. It starts with its shape from the character ROM.'
            : 'Pick the screen codes to change: click one. It starts with its shape from the character ROM.'}
        </p>
        <span className="segmented" role="group" aria-label="Start from">
          {ROM_SETS.map((r, i) => (
            <button
              key={r.offset}
              type="button"
              className="btn"
              aria-pressed={romSet === i}
              title={`${r.name}: the character ROM’s ${i ? 'second' : 'first'} 2 KB, as the VIC-II reads it at $${(0x1000 + r.offset).toString(16).toUpperCase()}`}
              onClick={() => setRomSet(i)}
            >
              {r.short}
            </button>
          ))}
        </span>
        <span className="charnote">{ROM_SETS[romSet]!.name}</span>
        <PageSwitch page={page} setPage={setPage} />
        <span className="charmode">
          {canCancel && (
            <button type="button" className="btn" onClick={() => onDone('')}>
              Back to drawing
            </button>
          )}
          <button type="button" className="btn" disabled={!s.canUndo} onClick={s.undoLast}>
            Undo
          </button>
        </span>
      </div>
    </div>
  );
}

// ---- Bytes --------------------------------------------------------------------------------------

function BytesView({
  s,
  output,
  message,
  setMessage,
}: {
  s: Sets;
  output: Output;
  message: string;
  setMessage: (m: string) => void;
}) {
  const [format, setFormat] = useToolState<ByteFormat>('charset.format', 'binary');
  /** What the learner typed or pasted; null shows the set's source. */
  const [typed, setTyped] = useToolState<string | null>('charset.typed', null);
  const generated = charsetSource(s.drawing.name, s.drawing.chars.map(edited), format);
  const text = typed ?? generated;
  const first = s.current?.code ?? 0;

  const use = () => {
    const r = parseCharBytes(text, first);
    if ('error' in r) {
      setMessage(r.error);
      return;
    }
    s.put(r.chars);
    setTyped(null);
    const n = r.chars.length;
    setMessage(
      `Read ${n} character${n === 1 ? '' : 's'} into "${s.drawing.name}": ` +
        r.chars.map((c) => code$(c.code)).join(', ') +
        '.',
    );
  };

  return (
    <div className="charbytes">
      <textarea
        aria-label="The characters’ bytes as 64tass source; paste bytes here to edit them"
        spellCheck={false}
        value={text}
        onChange={(e) => setTyped(e.target.value)}
      />
      <div className="charout">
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
              title={`Read the characters from the text into this set: blocks after "; screen code $NN" or a label ending in _NN go to that screen code, other bytes to ${code$(first)} and on`}
              onClick={use}
            >
              Use these bytes
            </button>
            <button type="button" className="btn" onClick={() => setTyped(null)}>
              Back to the set’s bytes
            </button>
          </>
        )}
      </div>
      <p className="charmsg" role="status">
        {message ||
          (typed === null
            ? 'Paste characters’ bytes over this text to draw them (8 bytes each).'
            : '')}
      </p>
    </div>
  );
}

// ---- In the C64 ---------------------------------------------------------------------------------

/** The VIC-II registers and the bank: read with every status while this view is open. */
const LIVE_RANGES: readonly MemoryRange[] = [VIC_REGS, CIA2_PORTS];

/**
 * The set the VIC-II uses: the registers come with the status; the 2 KB are read with `readVic`
 * after each status (the CPU sees I/O or ROM where the VIC-II may read RAM, and does not see the
 * character ROM at $1000 at all), one call at a time.
 */
function useLiveCharset(client: MachineClient | null, status: MachineStatus | null) {
  useWatch(LIVE_RANGES);
  const vic = bytesAt(status, VIC_REGS.addr, VIC_REGS.length)?.bytes ?? null;
  const cia = bytesAt(status, CIA2_PORTS.addr, CIA2_PORTS.length)?.bytes ?? null;
  const live = vic && cia ? liveCharset(vic, cia[0]!, cia[2]!) : null;
  const d018 = vic ? vic[0x18]! : null;
  const [data, setData] = useState<{ addr: number; bytes: Uint8Array } | null>(null);
  const busy = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const addr = live?.addr ?? null;
  useEffect(() => {
    if (!client || addr === null || busy.current) return;
    busy.current = true;
    client
      .call({ op: 'readVic', addr, length: SET_BYTES })
      .then((bytes) => {
        if (mounted.current) setData({ addr, bytes });
      })
      .catch(() => {})
      .finally(() => {
        busy.current = false;
      });
  }, [client, status, addr]);
  return { live, d018, set: data && data.addr === addr ? data.bytes : null };
}

function MachineView({
  head,
  client,
  status,
  s,
  onEdit,
}: {
  head: ReactNode;
  client: MachineClient | null;
  status: MachineStatus | null;
  s: Sets;
  onEdit: (c: EditedChar, at: number) => void;
}) {
  const { live, d018, set } = useLiveCharset(client, status);
  const [page, setPage] = useToolState('charset.livePage', 0);
  const [selected, setSelected] = useToolState('charset.liveCode', 1);
  if (!live || d018 === null) {
    return (
      <div className="charhead">
        {head}
        <span className="charmsg">Reading the VIC-II… (the C64 must be started)</span>
      </div>
    );
  }
  const colours: CharColours = {
    background: live.background,
    bg1: live.bg1,
    bg2: live.bg2,
    cell: s.drawing.colours[3],
  };
  const swatch = (c: number, reg: string) => (
    <span className="swatched" title={`${reg}: ${c} ${COLOUR_NAMES[c]}`}>
      <span className="swatch" style={{ background: C64_COLOURS[c] }} />
      {reg}
    </span>
  );
  const at = live.addr + selected * CHAR_BYTES;
  const bytes = set ? charIn(set, selected) : null;
  return (
    <div className="charlive" data-testid="charset-live">
      <div className="charhead">
        {head}
        <PageSwitch page={page} setPage={setPage} />
      </div>
      <div className="charlivebody">
        {set ? (
          <CharTable
            set={set}
            page={page}
            colours={colours}
            multicolour={live.multicolour}
            selected={selected}
            testId="charset-live-table"
            label={(code) =>
              `Screen code ${code$(code)} (${code}) at ${dollar(live.addr + code * CHAR_BYTES)}`
            }
            onPick={setSelected}
          />
        ) : (
          <p className="charmsg">Reading the characters…</p>
        )}
        <div className="charliveside">
          <div data-testid="charset-where" title="$D018 bits 1-3 × $800, in the VIC bank ($DD00)">
            Characters at <b>{dollar(live.addr)}</b>
            {live.rom ? ' (character ROM)' : ''}
          </div>
          <div className="charnote">
            {live.rom
              ? `${live.rom.name}. The VIC-II reads the ROM here; the CPU sees RAM at this address.`
              : `RAM · $D018 = $${hex2(d018)}${live.bank ? ` · bank ${dollar(live.bank)}` : ''}`}
          </div>
          <div className="charnote" title="$D016 bit 4">
            Multicolour text mode {live.multicolour ? 'on' : 'off'}
          </div>
          <div className="livehead">
            {swatch(live.background, '$D021')} {swatch(live.bg1, '$D022')}{' '}
            {swatch(live.bg2, '$D023')}
          </div>
          {bytes && (
            <div className="charpick" data-testid="charset-selected">
              <CharPicture
                hex={toHex(bytes)}
                multicolour={live.multicolour}
                colours={colours}
                size={48}
              />
              <div>
                <div>
                  <b>{code$(selected)}</b> ({selected})
                </div>
                <div className="charnote">at {dollar(at)}</div>
                <button
                  type="button"
                  className="btn"
                  title={`Copy this character into the set "${s.drawing.name}" and draw it`}
                  onClick={() =>
                    onEdit({ code: selected, multicolour: live.multicolour, bytes }, at)
                  }
                >
                  Edit a copy
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
