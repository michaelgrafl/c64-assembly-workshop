// The stack: the used part of page 1, top first.
import type { MemoryRange } from '../../runtime/protocol';
import { bytesAt } from '../machine/format';
import { StackView } from '../machine/StackView';
import type { ToolProps } from './kit';

export const STACK: MemoryRange = { addr: 0x0100, length: 0x100 };

export function StackTool({ status }: ToolProps) {
  const stack = bytesAt(status, STACK.addr, STACK.length);
  return (
    <StackView
      sp={status?.cpu.sp ?? null}
      page={stack?.bytes ?? null}
      changed={stack?.changed ?? null}
    />
  );
}
