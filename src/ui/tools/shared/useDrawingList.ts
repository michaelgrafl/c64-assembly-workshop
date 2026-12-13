// The learner's drawings of a tool, saved in progress (T-074, T-075): the current one, edits with
// Undo (50 steps, Delete included), new and delete. The tool says where in progress its list lives.
import type { Progress } from '../../../course';
import { progressStore, useProgress } from '../../course/progressStore';
import { useToolState } from '../kit';

export interface DrawingListOptions<T> {
  /** Prefix of the useToolState keys (the tool's id). */
  prefix: string;
  /** The saved list, or undefined/empty before the first drawing. */
  read: (p: Progress) => readonly T[] | undefined;
  write: (p: Progress, list: readonly T[]) => Progress;
  /** The drawing shown before the first one is saved (it is saved with the first change). */
  blank: () => T;
  max: number;
}

interface Undo<T> {
  /** -1: the drawing was deleted. */
  index: number;
  drawing: T;
}

export function useDrawingList<T>(o: DrawingListOptions<T>) {
  const progress = useProgress();
  const listIn = (p: Progress): readonly T[] => {
    const l = o.read(p);
    return l?.length ? l : [o.blank()];
  };
  const list = listIn(progress);
  const [current, setCurrent] = useToolState(`${o.prefix}.current`, 0);
  const [undo, setUndo] = useToolState<Undo<T>[]>(`${o.prefix}.undo`, []);
  const index = Math.min(current, list.length - 1);
  const drawing = list[index]!;

  const save = (next: readonly T[]) => progressStore.update((p) => o.write(p, next));
  /** The current drawing as saved now (changes are saved synchronously). */
  const latest = (): T => listIn(progressStore.get())[index] ?? drawing;
  /** Change the current drawing; `undoable` keeps the state before it for Undo. */
  const change = (patch: Partial<T> | ((d: T) => Partial<T>), undoable = true) => {
    const all = listIn(progressStore.get());
    const before = all[index] ?? drawing;
    if (undoable) setUndo((u) => [...u.slice(-49), { index, drawing: before }]);
    const p = typeof patch === 'function' ? patch(before) : patch;
    save(all.map((d, i) => (i === index ? { ...before, ...p } : d)));
  };
  const add = (d: T) => {
    const all = listIn(progressStore.get());
    if (all.length >= o.max) return false;
    save([...all, d]);
    setCurrent(all.length);
    return true;
  };
  const remove = () => {
    const all = listIn(progressStore.get());
    setUndo((u) => [...u.slice(-49), { index: -1, drawing: all[index]! }]);
    const next = all.filter((_, i) => i !== index);
    save(next.length ? next : [o.blank()]);
    setCurrent(Math.max(0, index - 1));
  };
  const undoLast = () => {
    const last = undo[undo.length - 1];
    if (!last) return;
    setUndo(undo.slice(0, -1));
    const all = listIn(progressStore.get());
    if (last.index === -1) {
      save([...all, last.drawing]);
      setCurrent(all.length);
    } else if (last.index < all.length) {
      save(all.map((d, i) => (i === last.index ? last.drawing : d)));
      setCurrent(last.index);
    }
  };
  return {
    list,
    index,
    drawing,
    latest,
    select: setCurrent,
    change,
    add,
    remove,
    canUndo: undo.length > 0,
    undoLast,
  };
}

/** `base`, or `base2`, `base3`… whichever no drawing has yet. */
export function unusedName(list: readonly { name: string }[], base: string): string {
  const names = new Set(list.map((d) => d.name));
  if (!names.has(base)) return base;
  for (let i = 2; ; i++) if (!names.has(`${base}${i}`)) return `${base}${i}`;
}
