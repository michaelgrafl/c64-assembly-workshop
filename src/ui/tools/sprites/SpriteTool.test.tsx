// @vitest-environment jsdom
// The sprite editor in the C64 pane (T-074): drawing, saving in progress, the bytes, inserting at
// the cursor, and the live view of the 8 sprites from the watched memory.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyProgress } from '../../../course';
import type { MachineClient } from '../../../runtime/client';
import type { MachineStatus, MemoryRange } from '../../../runtime/protocol';
import { progressStore } from '../../course/progressStore';
import { registerInserter } from '../../editor/insert';
import type { ToolProps } from '../kit';
import { TOOL_KEY, ToolTabs } from '../ToolTabs';
import { CIA2_PORTS, VIC_REGS, pixelAt, spriteSource, withPixel, blankSprite } from './model';

afterEach(cleanup);
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(TOOL_KEY, 'sprites');
  progressStore.set(emptyProgress());
});

const props: ToolProps = { client: null, status: null, running: false, labels: {}, debug: null };

const saved = () => progressStore.get().sprites ?? [];
const savedBytes = (i = 0) =>
  Array.from({ length: 63 }, (_, k) => parseInt(saved()[i]!.bytes.slice(k * 2, k * 2 + 2), 16));
const cell = (x: number, y: number) =>
  screen.getByTestId('sprite-grid').querySelector<HTMLElement>(`[data-x="${x}"][data-y="${y}"]`)!;

function renderTool(
  status: MachineStatus | null = null,
  onRanges: (r: readonly MemoryRange[]) => void = () => {},
) {
  return render(<ToolTabs {...props} status={status} onRanges={onRanges} />);
}

describe('drawing', () => {
  it('a click paints with the pen, a second click clears it, and progress keeps it', () => {
    renderTool();
    expect(saved()).toEqual([]);
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    fireEvent.pointerDown(cell(23, 20), { button: 0 });
    expect(savedBytes().slice(0, 3)).toEqual([0x80, 0, 0]);
    expect(savedBytes()[62]).toBe(0x01);
    expect(cell(0, 0).dataset.v).toBe('1');
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    expect(savedBytes()[0]).toBe(0);
    fireEvent.pointerDown(cell(5, 5), { button: 2 }); // right button erases
    expect(cell(5, 5).dataset.v).toBe('0');
  });

  it('multicolour: 12 double-wide pixels, the pens are the VIC-II colour sources', () => {
    renderTool();
    fireEvent.click(screen.getByRole('button', { name: 'Multicolour' }));
    expect(saved()[0]!.multicolour).toBe(true);
    expect(cell(11, 0)).toBeTruthy();
    expect(cell(12, 0)).toBeNull();
    const pens = screen.getByRole('group', { name: /Pixel colour/ });
    expect(
      within(pens)
        .getAllByRole('radio')
        .map((r) => r.parentElement!.textContent),
    ).toEqual([
      '01 $D025 multicolour 0',
      '10 sprite colour $D027+n',
      '11 $D026 multicolour 1',
      '00 transparent',
    ]);
    fireEvent.click(within(pens).getByRole('radio', { name: /\$D025/ }));
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    fireEvent.click(within(pens).getByRole('radio', { name: /\$D026/ }));
    fireEvent.pointerDown(cell(3, 0), { button: 0 });
    expect(savedBytes().slice(0, 3)).toEqual([0b01000011, 0, 0]);
  });

  it('a drag paints every pixel it crosses', () => {
    renderTool();
    const grid = screen.getByTestId('sprite-grid');
    document.elementFromPoint = vi.fn((x: number) => cell(x, 2));
    fireEvent.pointerDown(cell(0, 2), { button: 0 });
    for (const x of [1, 2, 3]) fireEvent.pointerMove(grid, { clientX: x, clientY: 0 });
    fireEvent.pointerUp(window);
    fireEvent.pointerMove(grid, { clientX: 5, clientY: 0 }); // after the button is up: nothing
    expect(savedBytes()[6]).toBe(0b11110000);
  });

  it('clear, invert, shift and undo', () => {
    renderTool();
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Shift right' }));
    expect(savedBytes()[0]).toBe(0x40);
    fireEvent.click(screen.getByRole('button', { name: 'Shift down' }));
    expect(savedBytes()[3]).toBe(0x40);
    fireEvent.click(screen.getByRole('button', { name: 'Invert' }));
    expect(savedBytes()[3]).toBe(0xbf);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(savedBytes()[3]).toBe(0x40);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(savedBytes().every((b) => b === 0)).toBe(true);
  });

  it('the keyboard moves a cursor and Space paints', () => {
    renderTool();
    const grid = screen.getByTestId('sprite-grid');
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    fireEvent.keyDown(grid, { key: ' ' });
    expect(pixelAt(savedBytes(), false, 1, 1)).toBe(1);
  });

  it('several drawings with names; deleting one can be undone', () => {
    renderTool();
    fireEvent.change(screen.getByRole('textbox', { name: /Name of the drawing/ }), {
      target: { value: 'ball' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'New drawing' }));
    expect(saved().map((d) => d.name)).toEqual(['ball', 'sprite']);
    fireEvent.pointerDown(cell(1, 0), { button: 0 });
    expect(savedBytes(1)[0]).toBe(0x40);
    expect(savedBytes(0)[0]).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Delete drawing' }));
    expect(saved().map((d) => d.name)).toEqual(['ball']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(saved().map((d) => d.name)).toEqual(['ball', 'sprite']);
  });
});

describe('the bytes', () => {
  it('Insert at cursor gives the editor the 64tass source', () => {
    const insert = vi.fn(() => 'inserted' as const);
    const unregister = registerInserter(insert);
    renderTool();
    fireEvent.pointerDown(cell(0, 0), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Insert at cursor' }));
    expect(insert).toHaveBeenCalledWith(
      spriteSource('sprite', withPixel(blankSprite(), false, 0, 0, 1), false),
    );
    expect(screen.getByRole('status').textContent).toMatch(/Inserted/);
    unregister();
    fireEvent.click(screen.getByRole('button', { name: 'Insert at cursor' }));
    expect(screen.getByRole('status').textContent).toMatch(/no editor/);
  });

  it('a read-only file in the editor is refused with a reason', () => {
    const unregister = registerInserter(() => 'read-only');
    renderTool();
    fireEvent.click(screen.getByRole('button', { name: 'Insert at cursor' }));
    expect(screen.getByRole('status').textContent).toMatch(/read-only/);
    unregister();
  });

  it('pasted bytes are read back into the drawing', () => {
    renderTool();
    fireEvent.click(screen.getByRole('button', { name: 'Bytes' }));
    const box = screen.getByRole('textbox', { name: /bytes as 64tass source/ });
    expect((box as HTMLTextAreaElement).value).toContain('.byte %00000000, %00000000, %00000000');
    const bytes = Array.from({ length: 63 }, (_, i) => i);
    fireEvent.change(box, { target: { value: bytes.join(',') + ',0' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use these bytes' }));
    expect(savedBytes()).toEqual(bytes);
    expect(screen.getByRole('status').textContent).toMatch(/Read 64 bytes/);
    fireEvent.change(box, { target: { value: '1, 2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Use these bytes' }));
    expect(screen.getByRole('status').textContent).toMatch(/2 bytes/);
    expect(savedBytes()).toEqual(bytes);
  });

  it('hex format', () => {
    renderTool();
    fireEvent.click(screen.getByRole('button', { name: 'Bytes' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Number format' }), {
      target: { value: 'hex' },
    });
    expect(
      (screen.getByRole('textbox', { name: /bytes as 64tass source/ }) as HTMLTextAreaElement)
        .value,
    ).toContain('.byte $00, $00, $00');
  });
});

describe('the sprites in the C64', () => {
  /** A status whose watched memory holds `mem` (address → bytes) at the ranges asked for. */
  function statusWith(ranges: readonly MemoryRange[], mem: Map<number, number>): MachineStatus {
    return {
      memory: ranges.map((r) => {
        const bytes = new Uint8Array(r.length);
        for (let i = 0; i < r.length; i++) bytes[i] = mem.get(r.addr + i) ?? 0;
        return { addr: r.addr, bytes, changed: new Uint8Array(r.length) };
      }),
    } as unknown as MachineStatus;
  }

  it('watches the registers, reads the pointers and data with readVic, and shows each sprite', async () => {
    const mem = new Map<number, number>();
    const poke = (a: number, ...v: number[]) => v.forEach((b, i) => mem.set(a + i, b));
    poke(0xd000, 44, 148); // sprite 0 at X 44 (+256), Y 148
    poke(0xd010, 0x01);
    poke(0xd015, 0x07); // sprites 0, 1 and 2 on
    poke(0xd018, 0x15);
    poke(0xd01c, 0x02); // sprite 1 multicolour
    poke(0xd021, 6);
    poke(0xd025, 2, 7);
    poke(0xd027, 1, 5, 1);
    poke(0xdd00, 0x97, 0, 0x3f); // bank 0
    // What the VIC-II sees (readVic): the pointers and the data, and the character ROM at $1000
    const vicMem = new Map<number, number>();
    const vpoke = (a: number, ...v: number[]) => v.forEach((b, i) => vicMem.set(a + i, b));
    vpoke(0x07f8, 0x80, 0x81, 0x40);
    vpoke(0x2000, 0xff); // top left 8 pixels of sprite 0
    vpoke(0x2040, 0b01101100); // sprite 1: pairs 01 10 11 00
    vpoke(0x1000, 0x3c); // sprite 2 at $1000: the ROM's byte, not the CPU's
    poke(0x1000, 0xff); // the CPU's view there (never shown)

    const calls: { op: string; addr: number; length: number }[] = [];
    const client = {
      call: vi.fn((cmd: { op: string; addr: number; length: number }) => {
        calls.push(cmd);
        return Promise.resolve(
          Uint8Array.from({ length: cmd.length }, (_, i) => vicMem.get(cmd.addr + i) ?? 0),
        );
      }),
    } as unknown as MachineClient;

    let ranges: readonly MemoryRange[] = [];
    const onRanges = (r: readonly MemoryRange[]) => {
      ranges = r;
    };
    const view = render(<ToolTabs {...props} client={client} onRanges={onRanges} />);
    expect(ranges).toEqual([]); // drawing needs no memory
    fireEvent.click(screen.getByRole('button', { name: 'In the C64' }));
    expect(ranges).toEqual([VIC_REGS, CIA2_PORTS]);
    expect(calls).toEqual([]);
    await act(async () => {
      view.rerender(
        <ToolTabs
          {...props}
          client={client}
          status={statusWith(ranges, mem)}
          onRanges={onRanges}
        />,
      );
    });
    // only the registers are watched; the rest is read as the VIC-II sees it
    expect(ranges).toEqual([VIC_REGS, CIA2_PORTS]);
    expect(calls).toEqual([
      { op: 'readVic', addr: 0x07f8, length: 8 },
      { op: 'readVic', addr: 0x2000, length: 63 },
      { op: 'readVic', addr: 0x2040, length: 63 },
      { op: 'readVic', addr: 0x1000, length: 63 },
      { op: 'readVic', addr: 0x0000, length: 63 }, // pointer 0 of the sprites that are off
    ]);

    const s2 = screen.getByTestId('live-sprite-2');
    expect(s2.textContent).toContain('$40 → $1000');
    expect(screen.getByTestId('live-sprite-2-rom').textContent).toBe(' ROM');
    expect(s2.querySelector('.livetext[title*="character ROM"]')).toBeTruthy();
    // the ROM's %00111100, not the CPU's $FF
    expect(s2.querySelector('path[data-colour="1"]')!.getAttribute('d')).toBe(
      'M2 0h1v1h-1zM3 0h1v1h-1zM4 0h1v1h-1zM5 0h1v1h-1z',
    );
    expect(screen.queryByTestId('live-sprite-0-rom')).toBeNull();

    const s0 = screen.getByTestId('live-sprite-0');
    expect(s0.textContent).toContain('#0 on');
    expect(s0.textContent).toContain('X 300 · Y 148');
    expect(s0.textContent).toContain('$80 → $2000');
    expect(s0.querySelector('path[data-colour="1"]')!.getAttribute('d')).toContain('M0 0h1v1h-1z');
    const s1 = screen.getByTestId('live-sprite-1');
    expect(s1.textContent).toContain('multi');
    expect([...s1.querySelectorAll('path')].map((p) => p.dataset.colour).sort()).toEqual([
      '2', // 01: $D025
      '5', // 10: $D028, sprite 1's colour
      '7', // 11: $D026
    ]);
    expect(screen.getByTestId('live-sprite-3').textContent).toContain('#3 off');

    // a copy of sprite 1 to edit
    fireEvent.click(screen.getByRole('button', { name: 'Edit a copy of sprite 1' }));
    expect(saved().at(-1)).toMatchObject({
      name: 'sprite1',
      multicolour: true,
      colours: [6, 2, 5, 7],
    });
    expect(savedBytes(saved().length - 1)[0]).toBe(0b01101100);
    expect(screen.getByTestId('sprite-grid')).toBeTruthy();
    // and drawing again asks for nothing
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
