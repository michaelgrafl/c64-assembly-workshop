// "Copy for AI chat" (T-008, ADR-0001): the exercise, the learner's code, the results and the
// machine state as Markdown on the clipboard, for pasting into any AI chat. The text itself comes
// from `aiChatExport` (src/course/ai-export.ts); this is only the button and its options.
import { useRef, useState } from 'react';
import { STUB_FILE } from '../../checks';
import {
  aiChatExport,
  exerciseExportInput,
  type AiExportMachine,
  type AiMode,
  type CheckResponse,
  type ExerciseProgress,
  type ExerciseStep,
  type Lesson,
  type TraceEntry,
} from '../../course';
import type { MachineState } from '../machine/useMachine';
import { useMachine } from '../machine/useMachine';

interface Props {
  lesson: Lesson;
  step: ExerciseStep;
  /** The learner's editable files, entry first (T-071). */
  code: string | Record<string, string>;
  ep: ExerciseProgress;
  response: CheckResponse | null;
  /** The debugger's recent execution trace (T-006), when there is one. */
  trace?: readonly TraceEntry[] | null;
  /** T-073: the project milestone the learner works on (`ep` and `response` are its own). */
  milestone?: string;
}

type Outcome = { kind: 'copied' } | { kind: 'manual'; text: string; why: string } | null;

/** Puts text on the clipboard; throws when the browser refuses (permissions, insecure context). */
async function writeClipboard(text: string): Promise<void> {
  if (!navigator.clipboard?.writeText) throw new Error('this page cannot use the clipboard');
  await navigator.clipboard.writeText(text);
}

/**
 * The visible C64's state, if the learner paused it inside their own program (a breakpoint, a
 * step, or Pause). Otherwise the check run's end state is the better picture.
 */
async function pausedState(
  m: MachineState,
  inProgram: (pc: number) => string | null,
): Promise<AiExportMachine | null> {
  const s = m.status;
  if (!m.client || !s || s.running || s.stop === null) return null;
  const where = inProgram(s.cpu.pc);
  if (!where) return null;
  const memory = await m.client.call({ op: 'read', addr: 0, length: 0x10000 });
  return { when: `(I paused it at ${where})`, cpu: s.cpu, memory };
}

export function CopyForAi({ lesson, step, code, ep, response, trace, milestone }: Props) {
  const machine = useMachine();
  const [mode, setMode] = useState<AiMode>('hints');
  const [withTrace, setWithTrace] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const hasTrace = !!trace && trace.length > 0;

  const copy = async () => {
    setBusy(true);
    let text = '';
    try {
      const args = {
        mode,
        lesson,
        step,
        code,
        ep,
        response,
        trace: withTrace ? trace : null,
        ...(milestone !== undefined ? { milestone } : {}),
      };
      const program = exerciseExportInput(args).program;
      const inProgram = (pc: number) => {
        const loc = program.addressToLine.get(pc);
        return loc && loc.file !== STUB_FILE
          ? `$${pc.toString(16).toUpperCase().padStart(4, '0')}, ${loc.file} line ${loc.line}`
          : null;
      };
      const paused = await pausedState(machine, inProgram).catch(() => null);
      text = aiChatExport(exerciseExportInput({ ...args, paused }));
      await writeClipboard(text);
      setOutcome({ kind: 'copied' });
    } catch (e) {
      setOutcome({ kind: 'manual', text, why: (e as Error).message });
      requestAnimationFrame(() => area.current?.select());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="copy-ai" data-slot="copy-for-ai">
      <p className="dim">
        Still stuck? This copies the task, your code, the check results and the machine state as
        text. Paste it into any AI chat and add your question at the end.
      </p>
      <div className="ladder" role="radiogroup" aria-label="What to ask for">
        <label>
          <input
            type="radio"
            name="ai-mode"
            checked={mode === 'hints'}
            onChange={() => setMode('hints')}
          />{' '}
          Hints only
        </label>
        <label>
          <input
            type="radio"
            name="ai-mode"
            checked={mode === 'answer'}
            onChange={() => setMode('answer')}
          />{' '}
          Just tell me
        </label>
        {hasTrace && (
          <label>
            <input
              type="checkbox"
              checked={withTrace}
              onChange={(e) => setWithTrace(e.target.checked)}
            />{' '}
            Include the recent trace
          </label>
        )}
      </div>
      <div className="ladder">
        <button type="button" className="btn" disabled={busy} onClick={() => void copy()}>
          Copy for AI chat
        </button>
        {outcome?.kind === 'copied' && (
          <span className="ok small" role="status">
            ✓ Copied. Paste it into your AI chat and type your question.
          </span>
        )}
      </div>
      {outcome?.kind === 'manual' && (
        <>
          <p className="small" role="status">
            Could not copy automatically ({outcome.why}). Select the text below and copy it with
            Ctrl+C (⌘C on a Mac).
          </p>
          <textarea
            ref={area}
            className="notes copy-text"
            aria-label="Text for AI chat"
            readOnly
            value={outcome.text}
            onFocus={(e) => e.target.select()}
          />
        </>
      )}
    </div>
  );
}
