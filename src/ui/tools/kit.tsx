// What a tool in the C64 pane gets from the pane (T-079). docs/architecture.md, "Tools in the
// C64 pane", says how a tool adds a tab.
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { MachineClient } from '../../runtime/client';
import type { MachineStatus, MemoryRange } from '../../runtime/protocol';
import type { DebuggerState } from '../debugger/useDebugger';

/** What every tool component is rendered with. */
export interface ToolProps {
  /** The visible C64, or null while it boots or after it failed. */
  client: MachineClient | null;
  /**
   * The latest status: CPU, raster, and the memory every open view asked for (read it with
   * `bytesAt` from `../machine/format`). About 10 a second while running, every move while paused.
   */
  status: MachineStatus | null;
  running: boolean;
  /** The labels of the program in the editor, for address inputs. */
  labels: Record<string, number>;
  /** The debugger, when the pane has one (the Workbench always passes it). */
  debug: DebuggerState | null;
}

/** One entry of the tool list (`TOOLS` in `./index.ts`). */
export interface MachineTool {
  /** Stable id: the remembered tab and the tabpanel's DOM id use it. Never rename it. */
  id: string;
  /** The tab's text, which is also its accessible name. */
  title: string;
  Component: ComponentType<ToolProps>;
  /** What machine data the tool needs. Asked for only while its tab is open. */
  needs?: {
    /** Shown only when the pane has a debugger. */
    debugger?: boolean;
    /** Memory read with every status while the tab is open (fixed ranges; see `useWatch`). */
    memory?: readonly MemoryRange[];
  };
}

interface ToolHost {
  /** Memory the open tool asks for on top of `needs.memory`. */
  setRanges: (ranges: readonly MemoryRange[]) => void;
  /** Tool state that outlives the tab being closed, by key. */
  store: Map<string, unknown>;
  /** Where `ToolBar` renders: the right end of the tab strip. */
  bar: HTMLElement | null;
}

export const ToolHostContext = createContext<ToolHost | null>(null);

const EMPTY: readonly MemoryRange[] = [];

/**
 * Memory the open tool wants read with every status, when it depends on the tool's state (an
 * address the learner typed). Pass a memoised array: every new array re-sends `watch`. Dropped as
 * soon as the tab closes.
 */
export function useWatch(ranges: readonly MemoryRange[]): void {
  const host = useContext(ToolHostContext);
  const set = host?.setRanges;
  useEffect(() => {
    if (!set) return;
    set(ranges);
    return () => set(EMPTY);
  }, [set, ranges]);
}

/**
 * Like useState, but kept while the tab is closed and opened again (not across reloads; use
 * localStorage for that). `key` must be unique: prefix it with the tool's id.
 */
export function useToolState<T>(key: string, initial: T | (() => T)) {
  const store = useContext(ToolHostContext)?.store;
  const [value, setValue] = useState<T>(() => {
    if (store?.has(key)) return store.get(key) as T;
    return typeof initial === 'function' ? (initial as () => T)() : initial;
  });
  useEffect(() => {
    store?.set(key, value);
  }, [store, key, value]);
  return [value, setValue] as const;
}

/** Controls of the open tool, shown at the right end of the tab strip (e.g. the memory address). */
export function ToolBar({ children }: { children: ReactNode }) {
  const bar = useContext(ToolHostContext)?.bar;
  return bar ? createPortal(children, bar) : null;
}
