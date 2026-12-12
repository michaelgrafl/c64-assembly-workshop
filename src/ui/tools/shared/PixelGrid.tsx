// The drawing grid of the sprite and character-set editors (T-074, T-075): one cell per C64 pixel
// (double wide in multicolour), painted by click and drag, erased with the right button, and
// driven from the keyboard (the arrow keys move a cursor, Space paints).
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useToolState } from '../kit';
import { C64_COLOURS } from './colours';

export interface PixelGridProps {
  across: number;
  rows: number;
  /** The pixel value at a cell (0 or 1 in hires, 0-3 in multicolour). */
  value: (x: number, y: number) => number;
  /** The colour number a value shows in. */
  colour: (value: number) => number;
  /**
   * A stroke starts at a cell: paint it and return the value the rest of the stroke paints (the
   * pen's, or 0 to erase). `erase` is the right button.
   */
  begin: (x: number, y: number, erase: boolean) => number;
  /** The stroke reached another cell. */
  paint: (x: number, y: number, value: number) => void;
  /** useToolState key of the keyboard cursor. */
  cursorKey: string;
  className: string;
  testId: string;
  label: string;
}

export function PixelGrid(props: PixelGridProps) {
  const { across, rows, value, colour, begin, paint } = props;
  const [cursor, setCursor] = useToolState(props.cursorKey, { x: 0, y: 0 });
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
        y: Math.min(rows - 1, Math.max(0, cursor.y + m[1])),
      });
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      begin(Math.min(cursor.x, across - 1), Math.min(cursor.y, rows - 1), false);
      stroke.current = null;
    }
  };

  return (
    <div
      className={props.className}
      role="application"
      tabIndex={0}
      aria-label={props.label}
      data-testid={props.testId}
      onKeyDown={onKey}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={(e) => {
        if (stroke.current === null) return;
        const c = cellAt(e);
        if (c) paint(c.x, c.y, stroke.current);
      }}
    >
      {Array.from({ length: rows }, (_, y) =>
        Array.from({ length: across }, (_, x) => {
          const v = value(x, y);
          return (
            <div
              key={`${x},${y}`}
              data-x={x}
              data-y={y}
              data-v={v}
              className={'px' + (v ? ' on' : '') + (cursor.x === x && cursor.y === y ? ' cur' : '')}
              style={{ background: C64_COLOURS[colour(v)] }}
              onPointerDown={(e) => {
                if (e.button !== 0 && e.button !== 2) return;
                e.preventDefault();
                (e.currentTarget.parentElement as HTMLElement | null)?.focus();
                setCursor({ x, y });
                stroke.current = begin(x, y, e.button === 2);
              }}
            />
          );
        }),
      )}
    </div>
  );
}

/** The edit buttons under a grid: Clear, Invert and the four one-pixel shifts. */
export function EditButtons({
  className,
  clear,
  invert,
  shift,
}: {
  className: string;
  clear: () => void;
  invert: () => void;
  shift: (dir: 'left' | 'right' | 'up' | 'down') => void;
}) {
  return (
    <div className={className}>
      <button type="button" className="btn" title="Clear every pixel" onClick={clear}>
        Clear
      </button>
      <button
        type="button"
        className="btn"
        title="Flip every bit (in multicolour 00↔11, 01↔10)"
        onClick={invert}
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
  );
}
