// The tools in the C64 pane, in tab order (T-079). A new tool is one file in this directory and
// one line here; docs/architecture.md, "Tools in the C64 pane", says how.
import { CharsetTool } from './charset/CharsetTool';
import type { MachineTool } from './kit';
import { MemoryTool } from './MemoryTool';
import { RasterTool } from './RasterTool';
import { SidTool } from './sid/SidTool';
import { SpriteTool } from './sprites/SpriteTool';
import { StackTool, STACK } from './StackTool';
import { TraceTool } from './TraceTool';
import { WatchTool } from './WatchTool';

export const TOOLS: readonly MachineTool[] = [
  { id: 'memory', title: 'Memory', Component: MemoryTool },
  { id: 'watch', title: 'Watch', Component: WatchTool },
  { id: 'stack', title: 'Stack', Component: StackTool, needs: { memory: [STACK] } },
  { id: 'trace', title: 'Trace', Component: TraceTool, needs: { debugger: true } },
  { id: 'raster', title: 'Raster', Component: RasterTool }, // T-076: raster view, frame budget
  { id: 'sprites', title: 'Sprites', Component: SpriteTool },
  { id: 'charset', title: 'Characters', Component: CharsetTool },
  { id: 'sid', title: 'SID', Component: SidTool }, // T-077: SID registers, envelopes, recent writes
];

export type { MachineTool, ToolProps } from './kit';
export { ToolBar, useToolState, useWatch } from './kit';
