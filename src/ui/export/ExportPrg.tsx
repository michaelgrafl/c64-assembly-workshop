// The "Export <name>.prg" control in the top bar (T-072, mockup 4). The Workbench renders it with
// the current assembly; it shows up in the top bar's slot through a portal, so the top bar does
// not need to know about assembling.
import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { AssembleResult } from '../../assembler';
import { downloadPrg, prgExport } from './prg';

/** Id of the element in the top bar that the control is rendered into. */
export const TOP_ACTIONS_ID = 'top-actions';

// The slot element, published by its ref when the top bar mounts it.
let slotElement: HTMLElement | null = null;
const listeners = new Set<() => void>();
const setSlot = (el: HTMLElement | null) => {
  slotElement = el;
  for (const l of listeners) l();
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const getSlot = () => slotElement;

/** The place in the top bar where the page on screen puts its actions. */
export function TopActionsSlot() {
  return <div id={TOP_ACTIONS_ID} className="top-actions" ref={setSlot} />;
}

interface Props {
  /** The program as last assembled from the editor's current source. */
  result: Pick<AssembleResult, 'ok' | 'prg' | 'diagnostics'>;
  /** The file name, e.g. "breakout.prg". */
  name: string;
}

export function ExportPrg({ result, name }: Props) {
  const slot = useSyncExternalStore(subscribe, getSlot, getSlot);
  if (!slot) return null;
  const e = prgExport(result, name);
  const button = (
    <button
      type="button"
      className="pill export-prg"
      aria-disabled={!e.ok}
      title={
        e.ok
          ? `Download ${e.bytes.length - 2} bytes as ${name}: LOAD "${name.replace(/\.prg$/, '').toUpperCase()}",8,1 then RUN`
          : e.reason
      }
      onClick={() => {
        if (e.ok) downloadPrg(e.bytes, e.name);
      }}
    >
      Export <b>{name}</b>
    </button>
  );
  return createPortal(button, slot);
}
