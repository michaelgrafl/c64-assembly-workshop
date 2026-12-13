// The sprite editor (T-074): draw a sprite and get its bytes for the program, and see the 8 sprites
// the running program has. Three views, switched in the tab strip: Draw, Bytes, In the C64.
// The model (pixels, bytes, source, registers) is in ./model.ts; the drawings are saved in
// progress (`sprites`, src/course/progress.ts), so export and import carry them.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_SPRITE_DRAWINGS, setSpriteDrawings, type SpriteDrawing } from '../../../course';
import type { MachineClient } from '../../../runtime/client';
import type { MachineStatus, MemoryRange } from '../../../runtime/protocol';
import { COLOUR_NAMES } from '../../../checks/format';
import { bytesAt, hex2, hex4 } from '../../machine/format';
import { useToolState, useWatch, type ToolProps } from '../kit';
import { EditButtons, PixelGrid } from '../shared/PixelGrid';
import { DrawingPicker, Pens, ViewSwitch, outputActions, type Pen } from '../shared/parts';
import { unusedName, useDrawingList } from '../shared/useDrawingList';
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
  readSpriteMemory,
  shifted,
  spriteSource,
  videoMemory,
  withPixel,
  type ByteFormat,
  type Direction,
  type LiveSprite,
  type SpriteColours,
  type SpriteData,
  type SpriteMemory,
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

function useDrawings() {
  const l = useDrawingList<SpriteDrawing>({
    prefix: 'sprites',
    read: (p) => p.sprites,
    write: setSpriteDrawings,
    blank: () => newDrawing('sprite'),
    max: MAX_SPRITE_DRAWINGS,
  });
  return {
    ...l,
    bytes: fromHex(l.drawing.bytes),
    /** The current drawing's bytes as saved now (changes are saved synchronously). */
    latestBytes: () => fromHex(l.latest().bytes),
  };
}

type Drawings = ReturnType<typeof useDrawings>;

// ---- the tool ---------------------------------------------------------------------------------

export function SpriteTool({ client, status }: ToolProps) {
  const [view, setView] = useToolState<View>('sprites.view', 'draw');
  const [message, setMessage] = useToolState('sprites.message', '');
  const drawings = useDrawings();

  const source = (format: ByteFormat) =>
    spriteSource(drawings.drawing.name, drawings.bytes, drawings.drawing.multicolour, format);
  const actions = outputActions(setMessage);
  const output: Output = {
    copy: (format) => actions.copy(source(format)),
    insert: (format) => actions.insert(source(format)),
  };

  // The views' switch, at the start of each view's first row (not in the tab strip: with it
  // there the tabs would wrap to a second row whenever this tool is open).
  const head = (
    <ViewSwitch
      label="Sprite editor view"
      views={VIEWS}
      view={view}
      onChange={(v) => {
        setView(v);
        setMessage('');
      }}
    />
  );

  return (
    <div className="sprites">
      {view !== 'machine' && (
        <div className="spritehead">
          {head}
          <SpritePicker d={drawings} />
        </div>
      )}
      {view === 'draw' && <DrawView d={drawings} output={output} message={message} />}
      {view === 'bytes' && (
        <BytesView d={drawings} output={output} message={message} setMessage={setMessage} />
      )}
      {view === 'machine' && (
        <MachineView
          head={head}
          client={client}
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
function pens(multicolour: boolean): Pen[] {
  const list = multicolour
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
  return list.map((p) => ({
    ...p,
    title: p.value
      ? `Draw ${p.bits}: ${p.name}`
      : `Draw ${p.bits}: transparent, what is behind the sprite shows (here the background, $D021)`,
  }));
}

const COLOUR_REG = ['$D021 background', '$D025', '$D027+n', '$D026'];

function DrawView({ d, output, message }: { d: Drawings; output: Output; message: string }) {
  const { drawing, bytes } = d;
  const mc = drawing.multicolour;
  const colours = coloursOf(drawing);
  const [pen, setPen] = useToolState('sprites.pen', 1);
  const across = pixelsAcross(mc);
  const usePen = mc ? pen : Math.min(pen, 1);

  const paint = (x: number, y: number, value: number, undoable: boolean) => {
    // the store's bytes, not this render's: a stroke changes several pixels between renders
    const now = d.latestBytes();
    if (pixelAt(now, mc, x, y) === value && !undoable) return;
    d.change({ bytes: toHex(withPixel(now, mc, x, y, value)) }, undoable);
  };
  /** Start a stroke: paint with the pen, or erase when the pixel already has the pen's value. */
  const begin = (x: number, y: number, erase: boolean) => {
    const value = erase || pixelAt(d.latestBytes(), mc, x, y) === usePen ? 0 : usePen;
    paint(x, y, value, true);
    return value;
  };

  const edit = (bytesNext: number[]) => d.change({ bytes: toHex(bytesNext) });
  const shift = (dir: Direction) => edit(shifted(bytes, mc, dir));

  return (
    <div className="spritedraw">
      <div className="spriteleft">
        <PixelGrid
          across={across}
          rows={SPRITE_HEIGHT}
          value={(x, y) => pixelAt(bytes, mc, x, y)}
          colour={(v) => colourOf(v, mc, colours)}
          begin={begin}
          paint={(x, y, v) => paint(x, y, v, false)}
          cursorKey="sprites.cursor"
          className={'pixgrid spritegrid' + (mc ? ' mc' : '')}
          testId="sprite-grid"
          label={`Sprite grid, ${across} by ${SPRITE_HEIGHT} pixels. Arrow keys move, Space paints with the chosen colour or clears a pixel that has it.`}
        />
        <EditButtons
          className="spriteedits"
          clear={() => edit(blankSprite())}
          invert={() => edit(inverted(bytes))}
          shift={shift}
        />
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
        <Pens
          pens={pens(mc)}
          pen={usePen}
          setPen={setPen}
          colours={drawing.colours}
          setColour={(i, colour) => {
            const c = [...drawing.colours] as SpriteDrawing['colours'];
            c[i] = colour;
            d.change({ colours: c }, false);
          }}
          colourLabels={COLOUR_REG}
          radioName="sprite-pen"
        />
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

function SpritePicker({ d }: { d: Drawings }) {
  return (
    <DrawingPicker
      noun="drawing"
      names={d.list.map((s) => s.name)}
      index={d.index}
      select={d.select}
      rename={(name) => d.change({ name }, false)}
      add={() => d.add(newDrawing(unusedName(d.list, 'sprite')))}
      remove={d.remove}
      canAdd={d.list.length < MAX_SPRITE_DRAWINGS}
    />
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

/** The VIC-II registers and the bank: read with every status while the live view is open. */
const LIVE_RANGES: readonly MemoryRange[] = [VIC_REGS, CIA2_PORTS];

/**
 * The live view's memory. The registers and ports come with each status; the pointers and the
 * data are read after each status with `readVic` (T-121), as the VIC-II sees them: the character
 * ROM at $1000-$1FFF in banks 0 and 2, the RAM under I/O and the ROMs in bank 3. One read at a
 * time; a status that arrives during a read starts another when it ends.
 */
function useLiveMemory(client: MachineClient | null, status: MachineStatus | null) {
  useWatch(LIVE_RANGES);
  const vic = bytesAt(status, VIC_REGS.addr, VIC_REGS.length)?.bytes ?? null;
  const cia = bytesAt(status, CIA2_PORTS.addr, CIA2_PORTS.length)?.bytes ?? null;
  const mem = vic && cia ? videoMemory(vic[0x18]!, cia[0]!, cia[2]!) : null;

  const [read, setRead] = useState<SpriteMemory | null>(null);
  const busy = useRef(false);
  const again = useRef<(() => void) | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const bank = mem?.bank ?? null;
  const at = mem?.pointers ?? null;
  useEffect(() => {
    if (!client || bank === null || at === null) return;
    const run = () => {
      busy.current = true;
      readSpriteMemory({ bank, screen: at - 0x3f8, pointers: at }, (addr, length) =>
        client.call({ op: 'readVic', addr, length }),
      )
        .then((r) => {
          if (mounted.current) setRead(r);
        })
        .catch(() => {})
        .finally(() => {
          busy.current = false;
          const next = again.current;
          again.current = null;
          if (next && mounted.current) next();
        });
    };
    if (busy.current) again.current = run;
    else run();
  }, [client, status, bank, at]);

  const current = read && mem && read.at === mem.pointers ? read : null;
  const sprites = vic && mem ? liveSprites(vic, current?.pointers ?? null, mem) : null;
  const data = (s: LiveSprite) =>
    s.dataAddr === null ? null : (current?.data.get(s.dataAddr) ?? null);
  return { vic, mem, sprites, data };
}

/** Why a sprite in the character-ROM window does not show the program's bytes (T-121). */
const CHAR_ROM_NOTE =
  'ROM: the VIC-II reads $1000-$1FFF of this bank from the character ROM, not from RAM. ' +
  'The picture shows the ROM’s bytes, as the screen does; the bytes your program stored there ' +
  'are not shown. Put sprite data outside $1000-$1FFF (and $9000-$9FFF) to see it.';

function MachineView({
  head,
  client,
  status,
  onEdit,
}: {
  head: ReactNode;
  client: MachineClient | null;
  status: MachineStatus | null;
  onEdit: (s: LiveSprite, bytes: number[], colours: SpriteDrawing['colours']) => void;
}) {
  const { vic, mem, sprites, data } = useLiveMemory(client, status);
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
                  title={`Edit a copy of sprite ${s.n}'s picture in a new drawing${s.charRom ? `. ${CHAR_ROM_NOTE}` : ''}`}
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
              <div
                className="livetext"
                title={`Pointer × 64 = the data's address${s.charRom ? `. ${CHAR_ROM_NOTE}` : ''}`}
              >
                {s.pointer === null ? '…' : `$${hex2(s.pointer)} → ${dollar(s.dataAddr!)}`}
                {s.charRom && (
                  <span className="warn" data-testid={`live-sprite-${s.n}-rom`}>
                    {' '}
                    ROM
                  </span>
                )}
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
