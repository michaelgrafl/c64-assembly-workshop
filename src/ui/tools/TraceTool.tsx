// The debugger's trace: the last instructions it ran (T-006).
import { TraceView } from '../debugger/TraceView';
import type { ToolProps } from './kit';

export function TraceTool({ client, status, debug }: ToolProps) {
  if (!debug) return null;
  return (
    <TraceView client={client} status={status} labelOf={debug.labelOf} program={debug.program} />
  );
}
