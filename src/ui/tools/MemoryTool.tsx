// The memory view: 16 rows from an address or label the learner picks.
import { useMemo } from 'react';
import type { MemoryRange } from '../../runtime/protocol';
import { bytesAt, parseAddress } from '../machine/format';
import { BYTES_PER_ROW, MemoryView } from '../machine/MemoryView';
import { ToolBar, useToolState, useWatch, type ToolProps } from './kit';

const MEMORY_ROWS = 16;
const PRESETS: [string, number][] = [
  ['$0400 screen', 0x0400],
  ['$D800 colour RAM', 0xd800],
  ['$0000 zero page', 0x0000],
  ['$0100 stack', 0x0100],
  ['$D000 VIC-II', 0xd000],
];

export function MemoryTool({ status, labels }: ToolProps) {
  const [memAddr, setMemAddr] = useToolState('memory.addr', 0x0400);
  const [memInput, setMemInput] = useToolState('memory.input', '$0400');
  const [memError, setMemError] = useToolState('memory.error', false);

  const memLength = Math.min(MEMORY_ROWS * BYTES_PER_ROW, 0x10000 - memAddr);
  const ranges = useMemo<MemoryRange[]>(
    () => [{ addr: memAddr, length: memLength }],
    [memAddr, memLength],
  );
  useWatch(ranges);
  const mem = bytesAt(status, memAddr, memLength);

  const goTo = (input: string) => {
    setMemInput(input);
    const a = parseAddress(input.split(' ')[0]!, labels);
    setMemError(a === null);
    if (a !== null) setMemAddr(a & 0xfff0);
  };

  return (
    <>
      <ToolBar>
        <form
          className="memgo"
          onSubmit={(e) => {
            e.preventDefault();
            goTo(memInput);
          }}
        >
          <input
            aria-label="Memory address or label"
            aria-invalid={memError}
            list="mem-presets"
            value={memInput}
            onChange={(e) => {
              const v = e.target.value;
              if (PRESETS.some(([name]) => name === v)) goTo(v);
              else setMemInput(v);
            }}
            onBlur={() => goTo(memInput)}
          />
          <datalist id="mem-presets">
            {PRESETS.map(([name]) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </form>
      </ToolBar>
      <MemoryView
        addr={memAddr}
        rows={Math.ceil(memLength / BYTES_PER_ROW)}
        bytes={mem?.bytes ?? null}
        changed={mem?.changed ?? null}
      />
    </>
  );
}
