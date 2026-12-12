import { useRef, type KeyboardEvent, type PointerEvent } from 'react';

interface Props {
  label: string;
  /**
   * Called with the pointer movement in px since the last call: horizontal for a splitter
   * between panes side by side, vertical for one between areas stacked top to bottom.
   */
  onDrag: (delta: number) => void;
  /** Double-click restores the default size. */
  onReset: () => void;
  /**
   * `vertical` (default): a vertical bar between panes side by side, dragged left and right.
   * `horizontal`: a horizontal bar between areas stacked top to bottom, dragged up and down.
   */
  orientation?: 'vertical' | 'horizontal';
}

const KEY_STEP = 16;

/** A drag handle between two panes or areas. Also works with the arrow keys. */
export function Splitter({ label, onDrag, onReset, orientation = 'vertical' }: Props) {
  const rows = orientation === 'horizontal';
  const last = useRef<number | null>(null);
  const resizing = rows ? 'resizing-rows' : 'resizing';
  const at = (e: PointerEvent) => (rows ? e.clientY : e.clientX);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = at(e);
    document.body.classList.add(resizing);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (last.current === null) return;
    const d = at(e) - last.current;
    last.current = at(e);
    if (d) onDrag(d);
  };
  const onPointerUp = () => {
    last.current = null;
    document.body.classList.remove(resizing);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const [less, more] = rows ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    if (e.key === less) onDrag(-KEY_STEP);
    else if (e.key === more) onDrag(KEY_STEP);
    else return;
    e.preventDefault();
  };

  return (
    <div
      className={rows ? 'splitter rows' : 'splitter'}
      role="separator"
      aria-orientation={orientation}
      aria-label={label}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    />
  );
}
