// The tab strip in the lower part of the C64 pane and the open tool under it (T-079).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { MemoryRange } from '../../runtime/protocol';
import { TOOLS } from './index';
import { ToolHostContext, type MachineTool, type ToolProps } from './kit';

export const TOOL_KEY = 'workbench.machineTool';

function loadTool(): string | null {
  try {
    return localStorage.getItem(TOOL_KEY);
  } catch {
    return null;
  }
}

/** The tools this pane shows: those whose needs it can meet. */
export function availableTools(
  tools: readonly MachineTool[],
  hasDebugger: boolean,
): readonly MachineTool[] {
  return tools.filter((t) => hasDebugger || !t.needs?.debugger);
}

interface Props extends ToolProps {
  /** The memory the open tool needs, whenever it changes (empty when none is open). */
  onRanges: (ranges: readonly MemoryRange[]) => void;
  tools?: readonly MachineTool[];
}

export function ToolTabs({ onRanges, tools = TOOLS, ...props }: Props) {
  const shown = availableTools(tools, !!props.debug);
  const [chosen, setChosen] = useState<string | null>(loadTool);
  const open = shown.find((t) => t.id === chosen) ?? shown[0] ?? null;

  const choose = (id: string) => {
    setChosen(id);
    try {
      localStorage.setItem(TOOL_KEY, id);
    } catch {
      // per-viewer convenience only
    }
  };

  const [dynamic, setDynamic] = useState<readonly MemoryRange[]>([]);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  const [store] = useState(() => new Map<string, unknown>());
  const host = useMemo(() => ({ setRanges: setDynamic, store, bar }), [store, bar]);

  const fixed = open?.needs?.memory;
  useEffect(() => onRanges([...(fixed ?? []), ...dynamic]), [onRanges, fixed, dynamic]);

  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + shown.length) % shown.length;
    choose(shown[next]!.id);
    tabs.current[next]?.focus();
  };

  const Open = open?.Component;
  return (
    <ToolHostContext.Provider value={host}>
      <div className="tabs subtabs tooltabs">
        <div className="tablist" role="tablist" aria-label="Machine views">
          {shown.map((t, i) => (
            <span key={t.id} className={t === open ? 'on' : undefined}>
              <button
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`tooltab-${t.id}`}
                aria-selected={t === open}
                aria-controls={`tool-${t.id}`}
                tabIndex={t === open ? 0 : -1}
                className="tabbtn"
                onClick={() => choose(t.id)}
                onKeyDown={(e) => onKey(e, i)}
              >
                {t.title}
              </button>
            </span>
          ))}
        </div>
        <div className="toolbar" ref={setBar} />
      </div>
      {open && Open && (
        <div
          className="toolpanel"
          role="tabpanel"
          id={`tool-${open.id}`}
          aria-labelledby={`tooltab-${open.id}`}
        >
          <Open key={open.id} {...props} />
        </div>
      )}
    </ToolHostContext.Provider>
  );
}
