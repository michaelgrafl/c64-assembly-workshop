// The Reference tab in the course pane (T-078): look up an instruction or a memory address without
// leaving the lesson. Everything is listed; what the learner has not met yet (the lesson that
// introduces it is not among the lessons they have opened) is dimmed and names that lesson.
import { useMemo } from 'react';
import type { Lesson, Progress } from '../../course';
import {
  EXTRA_NOTE,
  FLAG_ORDER,
  flagSummary,
  hex,
  instructionEntries,
  introductions,
  isExact,
  memoryEntries,
  metLessons,
  search,
  type InstructionEntry,
  type MemoryEntry,
} from '../../reference';
import { routeHref } from '../useHashRoute';
import './reference.css';

interface Props {
  lessons: readonly Lesson[];
  progress: Progress;
  /** The lesson on screen; it counts as met. */
  current: string | null;
  query: string;
  onQuery: (q: string) => void;
  /** Instructions the learner opened by clicking their row (mnemonics). */
  open: readonly string[];
  onToggle: (mnemonic: string) => void;
}

const INSTRUCTIONS = instructionEntries();
const MEMORY = memoryEntries();

export function ReferenceTab({
  lessons,
  progress,
  current,
  query,
  onQuery,
  open,
  onToggle,
}: Props) {
  const intro = useMemo(() => introductions(lessons), [lessons]);
  const met = metLessons(lessons, progress, current);
  const instructions = search(INSTRUCTIONS, query);
  const memory = search(MEMORY, query);
  // A search for one instruction by name, or one that finds a single instruction, opens it.
  const autoOpen =
    instructions.length === 1 || (instructions[0] && isExact(instructions[0], query))
      ? instructions[0]!.mnemonic
      : null;
  return (
    <div className="reference">
      <input
        type="search"
        className="refsearch"
        aria-label="Search the reference"
        placeholder="lda, carry, compare, $d020 …"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        spellCheck={false}
        autoComplete="off"
      />
      <p className="dim small refkey">
        Dimmed: not met yet. The lesson number says where it is introduced.
      </p>
      {instructions.length === 0 && memory.length === 0 && (
        <p className="dim">Nothing matches “{query.trim()}”.</p>
      )}
      {instructions.length > 0 && (
        <>
          <h2>
            Instructions <span className="count">{instructions.length}</span>
          </h2>
          <ul className="reflist" aria-label="Instructions">
            {instructions.map((e) => {
              const lesson = intro.instructions.get(e.mnemonic) ?? null;
              return (
                <InstructionItem
                  key={e.mnemonic}
                  entry={e}
                  lesson={lesson}
                  met={!!lesson && met.has(lesson.id)}
                  open={autoOpen === e.mnemonic || open.includes(e.mnemonic)}
                  onToggle={() => onToggle(e.mnemonic)}
                />
              );
            })}
          </ul>
        </>
      )}
      {memory.length > 0 && (
        <>
          <h2>
            Memory <span className="count">{memory.length}</span>
          </h2>
          <ul className="reflist" aria-label="Memory">
            {memory.map((e) => {
              const lesson = intro.addresses.get(e.landmark.address) ?? null;
              return (
                <MemoryItem
                  key={e.landmark.address}
                  entry={e}
                  lesson={lesson}
                  met={!!lesson && met.has(lesson.id)}
                />
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/** The lesson number at the end of a row, linking to the lesson. */
function LessonChip({ lesson, met }: { lesson: Lesson | null; met: boolean }) {
  if (!lesson) {
    return (
      <span className="refchip later" title="No lesson introduces this yet">
        later
      </span>
    );
  }
  const what = `${met ? 'Introduced in' : 'Comes in'} lesson ${lesson.id}, ${lesson.title}`;
  return (
    <a className="refchip" href={routeHref.lesson(lesson.id)} title={what} aria-label={what}>
      {lesson.id}
    </a>
  );
}

function Code({ text }: { text: string }) {
  // Backticks in the sentences mark code.
  return <>{text.split('`').map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))}</>;
}

function InstructionItem({
  entry: e,
  lesson,
  met,
  open,
  onToggle,
}: {
  entry: InstructionEntry;
  lesson: Lesson | null;
  met: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const id = `ref-${e.mnemonic}`;
  return (
    <li className={met ? 'refitem' : 'refitem notyet'} data-ref={e.mnemonic}>
      <div className="refrow">
        <button
          type="button"
          className="refhead"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
        >
          <code className="refname">{e.mnemonic}</code>
          <span className="refline">{e.summary.replace(/`/g, '')}</span>
        </button>
        <LessonChip lesson={lesson} met={met} />
      </div>
      {open && (
        <div className="refdetail" id={id}>
          <p>
            <Code text={e.summary} />
          </p>
          {e.note && (
            <p className="refnote">
              <Code text={e.note} />
            </p>
          )}
          <table className="refmodes">
            <thead>
              <tr>
                <th>Mode</th>
                <th>Syntax</th>
                <th title="Opcode">Op</th>
                <th title="Bytes">B</th>
                <th title="Cycles">Cyc</th>
              </tr>
            </thead>
            <tbody>
              {e.modes.map((m) => (
                <tr key={m.mode}>
                  <td>{m.label}</td>
                  <td className="mono">{m.syntax}</td>
                  <td className="mono">{hex(m.opcode, 2)}</td>
                  <td>{m.bytes}</td>
                  <td>
                    {m.cycles}
                    {m.extra === 'page' ? '*' : m.extra === 'branch' ? '**' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {e.modes.some((m) => m.extra === 'page') && (
            <p className="dim small">* {EXTRA_NOTE.page}</p>
          )}
          {e.modes.some((m) => m.extra === 'branch') && (
            <p className="dim small">** {EXTRA_NOTE.branch}</p>
          )}
          <div className="refflags">
            <span className="flagboxes" aria-hidden="true">
              {FLAG_ORDER.map((f) => (
                <span key={f} className={e.flags === 'stack' || e.flags[f] ? 'on' : undefined}>
                  {f.toUpperCase()}
                </span>
              ))}
            </span>
            <span>Flags: {flagSummary(e.flags)}</span>
          </div>
          <p className="dim small">
            {lesson ? (
              <>
                {met ? 'Introduced in' : 'Comes in'}{' '}
                <a href={routeHref.lesson(lesson.id)}>
                  lesson {lesson.id}, {lesson.title}
                </a>
                .
              </>
            ) : (
              'No lesson introduces it yet.'
            )}
          </p>
        </div>
      )}
    </li>
  );
}

function MemoryItem({
  entry: e,
  lesson,
  met,
}: {
  entry: MemoryEntry;
  lesson: Lesson | null;
  met: boolean;
}) {
  return (
    <li className={met ? 'refitem' : 'refitem notyet'} data-ref={e.label.toLowerCase()}>
      <div className="refrow">
        <span className="refhead static">
          <code className="refname">{e.label}</code>
          <span className="refline">{e.landmark.name}</span>
        </span>
        <LessonChip lesson={lesson} met={met} />
      </div>
      <p className="refdesc">
        <Code text={e.description} />
      </p>
    </li>
  );
}
