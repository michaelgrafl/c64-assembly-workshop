// The execution trace: the last instructions the debugger ran, newest at the bottom.
import { useEffect, useRef, useState } from 'react';
import type { AssembleResult } from '../../assembler';
import type { MachineClient } from '../../runtime/client';
import type { TraceEntry } from '../../runtime/debug';
import type { MachineStatus } from '../../runtime/protocol';
import { hex2, hex4 } from '../machine/format';
import { decode, formatInstruction, type LabelOf } from './disasm';

const FLAGS = 'NV-BDIZC';
export const flagString = (p: number) =>
  [...FLAGS].map((f, i) => (f === '-' ? '-' : (p >> (7 - i)) & 1 ? f : '·')).join('');

interface Props {
  client: MachineClient | null;
  status: MachineStatus | null;
  labelOf: LabelOf;
  program: AssembleResult | null;
}

export function TraceView({ client, status, labelOf, program }: Props) {
  const [trace, setTrace] = useState<TraceEntry[]>([]);
  const version = status?.debug.traceVersion;
  const running = !!status?.running;
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!client || running || version === undefined) return;
    let live = true;
    client
      .call({ op: 'trace' })
      .then((t) => live && setTrace(t))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client, version, running]);

  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [trace]);

  if (trace.length === 0) {
    return (
      <div className="trace empty">
        Step through your program and the instructions appear here, newest at the bottom, with the
        registers after each one and the cycles it took.
      </div>
    );
  }
  return (
    <div className="trace" role="table" aria-label="Execution trace">
      <div className="tr head" role="row">
        <span role="columnheader">addr</span>
        <span role="columnheader">instruction</span>
        <span role="columnheader">A X Y SP</span>
        <span role="columnheader">NV-BDIZC</span>
        <span role="columnheader" title="Cycles, including any the VIC-II stole">
          cyc
        </span>
      </div>
      {trace.map((e) => {
        if (e.kind === 'gap') {
          return (
            <div key={e.seq} className="tr gap" role="row">
              <span role="cell">
                … {e.cycles.toLocaleString('en')} cycles ran at full speed, not traced (Run, Frame)
              </span>
            </div>
          );
        }
        const loc = program?.addressToLine.get(e.pc);
        const where = loc ? `${loc.file}:${loc.line}` : 'no line of your program';
        const text =
          e.kind === 'irq'
            ? 'interrupt: the CPU saves PC and flags'
            : formatInstruction(decode(e.pc, e.bytes), labelOf);
        return (
          <div
            key={e.seq}
            className={'tr' + (e.kind === 'irq' ? ' irq' : loc ? '' : ' rom')}
            role="row"
          >
            <span role="cell" title={where}>
              {hex4(e.pc)}
            </span>
            <span role="cell" title={where}>
              {text}
            </span>
            <span role="cell">
              {hex2(e.a)} {hex2(e.x)} {hex2(e.y)} {hex2(e.sp)}
            </span>
            <span role="cell">{flagString(e.flags)}</span>
            <span role="cell">{e.cycles}</span>
          </div>
        );
      })}
      <div ref={end} />
    </div>
  );
}
