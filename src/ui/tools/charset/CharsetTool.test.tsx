// @vitest-environment jsdom
// The character-set editor in the C64 pane (T-075): picking screen codes with their ROM shapes,
// drawing, saving in progress, the bytes, inserting at the cursor, and the live view of the set
// the VIC-II uses, with a fake machine client.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress } from '../../../course';
import type { MachineClient } from '../../../runtime/client';
import type { MachineStatus, MemoryRange } from '../../../runtime/protocol';
import { progressStore } from '../../course/progressStore';
import { registerInserter } from '../../editor/insert';
import type { ToolProps } from '../kit';
import { TOOL_KEY, ToolTabs } from '../ToolTabs';
import { CIA2_PORTS, VIC_REGS } from '../shared/vic';
import { charsetSource } from './model';

/** Made-up bytes for what the VIC-II sees (not the ROM): address + 1, so each is known. */
const vicByte = (a: number) => (a + 1) & 0xff;
let calls: { op: string; addr?: number; length?: number }[] = [];
const client = {
  call: vi.fn((cmd: { op: string; addr: number; length: number }) => {
    calls.push(cmd);
    if (cmd.op !== 'readVic') return Promise.resolve(undefined);
    return Promise.resolve(
      Uint8Array.from({ length: cmd.length }, (_, i) => vicByte(cmd.addr + i)),
    );
  }),
} as unknown as MachineClient;

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(TOOL_KEY, 'charset');
  progressStore.set(emptyProgress());
  calls = [];
});

const props: ToolProps = { client, status: null, running: false, labels: {}, debug: null };

const saved = () => progressStore.get().charsets ?? [];
const chars = () => saved()[0]?.chars ?? [];
const bytesOf = (hex: string) =>
  Array.from({ length: 8 }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16));
const cell = (x: number, y: number) =>
  screen.getByTestId('char-grid').querySelector<HTMLElement>(`[data-x="${x}"][data-y="${y}"]`)!;
const flush = () => act(async () => {});

function renderTool(
  status: MachineStatus | null = null,
  onRanges: (r: readonly MemoryRange[]) => void = () => {},
) {
  return render(<ToolTabs {...props} status={status} onRanges={onRanges} />);
}

/** Open the tool and add screen code `code` from ROM set `set` (1 or 2). */
async function addChar(code: number, set = 1) {
  const table = await screen.findByTestId('char-add');
  fireEvent.click(screen.getByRole('button', { name: `ROM set ${set}` }));
  if (code >= 128) fireEvent.click(screen.getByRole('button', { name: '$80–$FF' }));
  const hex = code.toString(16).toUpperCase().padStart(2, '0');
  fireEvent.click(within(table).getByRole('button', { name: `Screen code $${hex}` }));
}

describe('picking characters', () => {
  it('starts by picking a screen code; it takes its shape from the character ROM', async () => {
    renderTool();
    await addChar(0x01);
    // read from the machine as the VIC-II sees $1000-$1FFF, once (kept for the tool's lifetime)
    expect(calls.length).toBeLessThanOrEqual(1);
    for (const c of calls) expect(c).toEqual({ op: 'readVic', addr: 0x1000, length: 0x1000 });
    expect(chars()).toEqual([
      {
        code: 1,
        multicolour: false,
        bytes: Array.from({ length: 8 }, (_, i) =>
          vicByte(0x1000 + 8 + i)
            .toString(16)
            .padStart(2, '0'),
        ).join(''),
      },
    ]);
    expect(screen.getByTestId('char-grid')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/Added \$01 from ROM set 1/);
  });

  it('ROM set 2 is the second 2 KB; codes from $80 are on the second page', async () => {
    renderTool();
    await addChar(0x81, 2);
    expect(bytesOf(chars()[0]!.bytes)).toEqual(
      Array.from({ length: 8 }, (_, i) => vicByte(0x1000 + 0x800 + 0x81 * 8 + i)),
    );
  });

  it('the strip holds the set’s characters by screen code; + adds, a click selects', async () => {
    renderTool();
    await addChar(0x41);
    fireEvent.click(screen.getByRole('button', { name: 'Add a character' }));
    await addChar(0x40);
    const strip = screen.getByRole('group', { name: 'The characters of this set' });
    const codes = within(strip)
      .getAllByRole('button', { name: /Screen code/ })
      .map((b) => b.getAttribute('aria-label'));
    expect(codes).toEqual(['Screen code $40', 'Screen code $41']);
    expect(
      within(strip).getByRole('button', { name: 'Screen code $40' }).getAttribute('aria-pressed'),
    ).toBe('true');
    // picking one already in the set selects it
    fireEvent.click(screen.getByRole('button', { name: 'Add a character' }));
    const table = await screen.findByTestId('char-add');
    const tile = within(table).getByRole('button', { name: 'Screen code $41' });
    expect(tile.className).toContain('inset');
    fireEvent.click(tile);
    expect(chars()).toHaveLength(2);
    expect(
      within(screen.getByRole('group', { name: 'The characters of this set' }))
        .getByRole('button', { name: 'Screen code $41' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('Remove takes a character out; Undo brings it back', async () => {
    renderTool();
    await addChar(0x40);
    fireEvent.click(screen.getByRole('button', { name: 'Remove screen code $40 from the set' }));
    expect(chars()).toEqual([]);
    expect(await screen.findByTestId('char-add')).toBeTruthy(); // an empty set: pick one
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(chars().map((c) => c.code)).toEqual([0x40]);
    expect(screen.getByTestId('char-grid')).toBeTruthy();
  });
});

describe('drawing', () => {
  it('a click paints, a second click clears, the right button erases, Undo undoes', async () => {
    renderTool();
    await addChar(0x20, 1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    fireEvent.pointerDown(cell(7, 7), { button: 0 });
    expect(bytesOf(chars()[0]!.bytes)).toEqual([0x80, 0, 0, 0, 0, 0, 0, 0x01]);
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    fireEvent.pointerDown(cell(7, 7), { button: 2 });
    expect(bytesOf(chars()[0]!.bytes)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(bytesOf(chars()[0]!.bytes)[7]).toBe(0x01);
    fireEvent.click(screen.getByRole('button', { name: 'Shift up' }));
    expect(bytesOf(chars()[0]!.bytes)[6]).toBe(0x01);
  });

  it('multicolour: pens named as the VIC-II has them, bit pairs, double-wide cells', async () => {
    renderTool();
    await addChar(0x20, 1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'Multicolour' }));
    const pens = screen.getByRole('group', { name: /Pixel colour/ });
    expect(
      within(pens)
        .getAllByRole('radio')
        .map((r) => r.closest('label')!.textContent),
    ).toEqual([
      '01 $D022 background 1',
      '10 $D023 background 2',
      '11 colour RAM (bits 0-2)',
      '00 $D021 background',
    ]);
    expect(screen.getByTestId('char-grid').querySelectorAll('[data-x]')).toHaveLength(32);
    fireEvent.pointerDown(cell(0, 0), { button: 0 }); // 01
    fireEvent.click(within(pens).getByRole('radio', { name: /\$D023/ }));
    fireEvent.pointerDown(cell(1, 0), { button: 0 }); // 10
    fireEvent.click(within(pens).getByRole('radio', { name: /colour RAM/ }));
    fireEvent.pointerDown(cell(3, 0), { button: 0 }); // 11
    expect(bytesOf(chars()[0]!.bytes)[0]).toBe(0b01_10_00_11);
    expect(chars()[0]!.multicolour).toBe(true);
    // the colour RAM preview offers colours 0-7 in multicolour
    const cellColour = screen.getByRole('combobox', { name: 'Preview colour of colour RAM' });
    expect(cellColour.querySelectorAll('option')).toHaveLength(8);
  });

  it('several sets: new, rename, delete and Undo', async () => {
    renderTool();
    await addChar(0x40);
    fireEvent.change(screen.getByRole('textbox', { name: /Name of the character set/ }), {
      target: { value: 'bricks' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'New character set' }));
    expect(saved().map((s) => s.name)).toEqual(['bricks', 'chars']);
    expect(await screen.findByTestId('char-add')).toBeTruthy(); // a new set starts empty
    fireEvent.click(screen.getByRole('button', { name: 'Delete character set' }));
    expect(saved().map((s) => s.name)).toEqual(['bricks']);
  });
});

describe('the bytes', () => {
  it('insert at the cursor puts the set’s source into the editor', async () => {
    const inserted: string[] = [];
    const off = registerInserter((t) => {
      inserted.push(t);
      return 'inserted';
    });
    renderTool();
    await addChar(0x40);
    fireEvent.click(screen.getByRole('button', { name: 'Insert at cursor' }));
    expect(inserted).toHaveLength(1);
    expect(inserted[0]).toBe(
      charsetSource('chars', [
        { code: 0x40, multicolour: false, bytes: bytesOf(chars()[0]!.bytes) },
      ]),
    );
    expect(screen.getByRole('status').textContent).toMatch(/Inserted/);
    off();
  });

  it('pasted text goes back into the set by screen code', async () => {
    renderTool();
    await addChar(0x40);
    fireEvent.click(screen.getByRole('button', { name: 'Bytes' }));
    const box = screen.getByRole('textbox', { name: /bytes as 64tass source/ });
    expect((box as HTMLTextAreaElement).value).toContain('; screen code $40 (64)');
    fireEvent.change(box, {
      target: { value: '; screen code $51, multicolour\n.byte 1,2,3,4,5,6,7,8\n' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use these bytes' }));
    expect(screen.getByRole('status').textContent).toMatch(/Read 1 character into "chars": \$51/);
    expect(chars().map((c) => c.code)).toEqual([0x40, 0x51]);
    expect(chars()[1]).toEqual({ code: 0x51, multicolour: true, bytes: '0102030405060708' });
    fireEvent.change(screen.getByRole('textbox', { name: /bytes as 64tass source/ }), {
      target: { value: '1, 2, 3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use these bytes' }));
    expect(screen.getByRole('status').textContent).toMatch(/3 bytes/);
  });
});

describe('the characters in the C64', () => {
  function statusWith(ranges: readonly MemoryRange[], mem: Map<number, number>): MachineStatus {
    return {
      memory: ranges.map((r) => {
        const bytes = new Uint8Array(r.length);
        for (let i = 0; i < r.length; i++) bytes[i] = mem.get(r.addr + i) ?? 0;
        return { addr: r.addr, bytes, changed: new Uint8Array(r.length) };
      }),
    } as unknown as MachineStatus;
  }

  it('watches the registers only while open and reads the set the VIC-II uses', async () => {
    const mem = new Map<number, number>();
    const poke = (a: number, ...v: number[]) => v.forEach((b, i) => mem.set(a + i, b));
    poke(0xd016, 0xc8);
    poke(0xd018, 0x1c); // characters at $3000
    poke(0xd021, 0, 2, 11);
    poke(0xdd00, 0x97, 0, 0x3f); // bank 0

    let ranges: readonly MemoryRange[] = [];
    const onRanges = (r: readonly MemoryRange[]) => {
      ranges = r;
    };
    const view = renderTool(null, onRanges);
    expect(ranges).toEqual([]); // drawing needs no memory
    fireEvent.click(screen.getByRole('button', { name: 'In the C64' }));
    expect(ranges).toEqual([VIC_REGS, CIA2_PORTS]);
    const update = () =>
      view.rerender(<ToolTabs {...props} status={statusWith(ranges, mem)} onRanges={onRanges} />);
    act(update);
    await flush();
    expect(calls).toContainEqual({ op: 'readVic', addr: 0x3000, length: 0x800 });
    expect(screen.getByTestId('charset-where').textContent).toBe('Characters at $3000');
    const table = screen.getByTestId('charset-live-table');
    expect(within(table).getAllByRole('button')).toHaveLength(128);
    // screen code 1 (selected at first) is at $3008
    expect(screen.getByTestId('charset-selected').textContent).toContain('at $3008');

    // the program switches to the ROM's lower case set
    poke(0xd018, 0x16);
    act(update);
    await flush();
    act(update);
    await flush();
    expect(calls).toContainEqual({ op: 'readVic', addr: 0x1800, length: 0x800 });
    expect(screen.getByTestId('charset-where').textContent).toBe(
      'Characters at $1800 (character ROM)',
    );
    expect(screen.getByText(/Lower and upper case/)).toBeTruthy();

    // a copy of a character to edit
    const table2 = screen.getByTestId('charset-live-table');
    fireEvent.click(within(table2).getByRole('button', { name: 'Screen code $41' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit a copy' }));
    expect(chars()).toEqual([
      {
        code: 0x41,
        multicolour: false,
        bytes: Array.from({ length: 8 }, (_, i) =>
          vicByte(0x1800 + 0x41 * 8 + i)
            .toString(16)
            .padStart(2, '0'),
        ).join(''),
      },
    ]);
    expect(screen.getByTestId('char-grid')).toBeTruthy();
    expect(ranges).toEqual([]);
  });

  it('closing the tab drops every range', () => {
    let ranges: readonly MemoryRange[] = [];
    renderTool(null, (r) => {
      ranges = r;
    });
    fireEvent.click(screen.getByRole('button', { name: 'In the C64' }));
    expect(ranges.length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('tab', { name: 'Memory' }));
    expect(ranges).not.toContainEqual(VIC_REGS);
  });
});
