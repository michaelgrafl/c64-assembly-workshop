// T-019: the debugger's trace in "Copy for AI chat". Lesson 2.4's Make starter runs in a real
// machine as the Workbench launches it (behind its BASIC stub, with RUN), the debugger steps it to
// `bne colour` with X = 0, and the export gets the visible machine's state and the trace.
import { beforeAll, describe, expect, it } from 'vitest';
import { STUB_FILE } from '../../checks';
import { nodeRunner } from '../../checks/runner-node';
import {
  aiChatExport,
  assembleExercise,
  emptyExerciseProgress,
  exerciseExportInput,
  loadCourse,
  runCheckRequest,
} from '../../course';
import { createMachine, type Machine } from '../../emulator';
import { loadRoms } from '../../emulator/roms-node';
import { Debugger } from '../../runtime/debug';
import { bootToReady, launch, launchPlan } from '../../runtime/launch';
import { labelLookup } from './disasm';
import { aiTraceEntries, instructionAddresses } from './useDebugger';

const lessons = loadCourse();
const l24 = lessons.find((l) => l.id === '2.4')!;
const code = l24.files['colour.asm']!;
const files = { 'colour.asm': code };

let m: Machine;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
  bootToReady(m);
});

describe('the debugger trace in Copy for AI chat', () => {
  it('lists the last 16 stepped instructions with their source lines', async () => {
    const program = assembleExercise(l24, 'make', code);
    const plan = launchPlan(program)!;
    expect(plan.command).toBe('RUN');
    launch(m, program.prg!, plan);
    const bne = program.listing.find((l) => l.file === 'colour.asm' && l.line === 15)!;
    expect(bne.mnemonic).toBe('bne');
    // Run to the first stop on bne colour (X = 39), then step 4 instructions per round to X = 0.
    m.setBreakpoints([bne.address!]);
    expect(m.runFrames(20)).toBe('breakpoint');
    m.setBreakpoints([]);
    const dbg = new Debugger(m);
    dbg.setSource(instructionAddresses(program.listing));
    while (m.cpu().x !== 0) dbg.start('into');
    const cpu = m.cpu();
    expect(cpu.pc).toBe(bne.address);
    expect(cpu.flags & 0x02).toBe(0x02);

    const raw = dbg.getTrace();
    const trace = aiTraceEntries(raw, program, files, labelLookup(program.labels));
    expect(trace.length).toBe(raw.filter((t) => t.kind !== 'gap').length);
    expect(trace.every((t) => t.source && !t.source.includes(STUB_FILE))).toBe(true);
    expect(trace.at(-1)).toMatchObject({ pc: 0x0823, instruction: 'dex', x: 0 });
    expect(trace.at(-1)!.source).toBe('colour.asm line 14');

    const runner = await nodeRunner();
    const response = runCheckRequest(runner, lessons, {
      lesson: '2.4',
      step: 'make',
      code,
      measure: false,
    });
    const text = aiChatExport(
      exerciseExportInput({
        mode: 'hints',
        lesson: l24,
        step: 'make',
        code,
        ep: { ...emptyExerciseProgress(), attempts: 1 },
        response,
        trace,
        paused: {
          when: '(I paused it at $0824, colour.asm line 15)',
          cpu,
          memory: m.read(0, 0x10000),
        },
      }),
    );
    await expect(text).toMatchFileSnapshot('../../course/__snapshots__/ai-export/trace.md');
    expect(text).toContain('## The last 16 instructions executed (oldest first, of ');
    expect(text).toMatch(
      /\n\$0823 {2}dex +A=\$01 X=\$00 Y=\$00 flags=Z,C +; colour\.asm line 14\n```/,
    );
    expect(text).toContain('(I paused it at $0824, colour.asm line 15)');
  });
});
