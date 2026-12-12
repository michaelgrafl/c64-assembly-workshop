// Controls the drawing tools share (T-074, T-075): the view switch inside the panel, the drawing
// picker, the pens with their preview colours, and copying or inserting the generated source.
import { COLOUR_NAMES } from '../../../checks/format';
import { insertAtCursor } from '../../editor/insert';
import { C64_COLOURS } from './colours';

/** A segmented control of the tool's views (inside the panel, not in the tab strip). */
export function ViewSwitch<V extends string>({
  label,
  views,
  view,
  onChange,
}: {
  label: string;
  views: readonly (readonly [V, string, string])[];
  view: V;
  onChange: (v: V) => void;
}) {
  return (
    <span className="segmented" role="group" aria-label={label}>
      {views.map(([id, text, title]) => (
        <button
          key={id}
          type="button"
          className="btn"
          aria-pressed={view === id}
          title={title}
          onClick={() => onChange(id)}
        >
          {text}
        </button>
      ))}
    </span>
  );
}

/** Select, rename, add and delete the learner's drawings. `noun` names one ("drawing"). */
export function DrawingPicker({
  noun,
  names,
  index,
  select,
  rename,
  add,
  remove,
  canAdd,
}: {
  noun: string;
  names: readonly string[];
  index: number;
  select: (i: number) => void;
  rename: (name: string) => void;
  add: () => void;
  remove: () => void;
  canAdd: boolean;
}) {
  const Noun = noun[0]!.toUpperCase() + noun.slice(1);
  return (
    <div className="drawpick">
      <select aria-label={Noun} value={index} onChange={(e) => select(Number(e.target.value))}>
        {names.map((n, i) => (
          <option key={i} value={i}>
            {n || '(no name)'}
          </option>
        ))}
      </select>
      <input
        aria-label={`Name of the ${noun} (the label in the source)`}
        value={names[index] ?? ''}
        maxLength={40}
        spellCheck={false}
        onChange={(e) => rename(e.target.value)}
      />
      <button
        type="button"
        className="btn"
        aria-label={`New ${noun}`}
        title={`New ${noun}`}
        disabled={!canAdd}
        onClick={add}
      >
        +
      </button>
      <button
        type="button"
        className="btn"
        aria-label={`Delete ${noun}`}
        title={`Delete this ${noun} (Undo brings it back)`}
        onClick={remove}
      >
        ✕
      </button>
    </div>
  );
}

export interface Pen {
  /** The pixel value it draws. */
  value: number;
  /** The value as bits: '1', '01'… */
  bits: string;
  /** The colour source, as the VIC-II names it. */
  name: string;
  /** Which of the drawing's preview colours it shows in. */
  colour: number;
  title: string;
}

/** The pens, each with a select for the preview colour of its source. */
export function Pens({
  pens,
  pen,
  setPen,
  colours,
  setColour,
  colourLabels,
  colourCount,
  radioName,
}: {
  pens: readonly Pen[];
  pen: number;
  setPen: (value: number) => void;
  colours: readonly number[];
  setColour: (index: number, colour: number) => void;
  /** The accessible name of each preview colour's source, by index. */
  colourLabels: readonly string[];
  /** How many colours each preview colour offers, from 0 (default all 16). */
  colourCount?: (index: number) => number;
  radioName: string;
}) {
  return (
    <fieldset className="pens">
      <legend>Pixel colour (bits: source)</legend>
      {pens.map((p) => (
        <div key={p.value} className="pen">
          <label title={p.title}>
            <input
              type="radio"
              name={radioName}
              checked={pen === p.value}
              onChange={() => setPen(p.value)}
            />
            <span className="swatch" style={{ background: C64_COLOURS[colours[p.colour]!] }} />
            <code>{p.bits}</code> {p.name}
          </label>
          <select
            aria-label={`Preview colour of ${colourLabels[p.colour]}`}
            title="Only for the preview: your program sets this colour"
            value={colours[p.colour]}
            onChange={(e) => setColour(p.colour, Number(e.target.value))}
          >
            {COLOUR_NAMES.slice(0, colourCount?.(p.colour) ?? 16).map((name, i) => (
              <option key={i} value={i}>
                {i} {name}
              </option>
            ))}
          </select>
        </div>
      ))}
    </fieldset>
  );
}

/** Copy text to the clipboard or insert it at the editor's cursor, saying what happened. */
export function outputActions(setMessage: (m: string) => void) {
  return {
    copy: (text: string) => {
      if (!navigator.clipboard) {
        setMessage('The browser does not allow copying here: use the Bytes view.');
        return;
      }
      navigator.clipboard.writeText(text).then(
        () => setMessage('Copied. Paste it into your program.'),
        () => setMessage('The browser did not allow copying: select the text in the Bytes view.'),
      );
    },
    insert: (text: string) => {
      const r = insertAtCursor(text);
      setMessage(
        r === 'inserted'
          ? 'Inserted into the editor at the cursor.'
          : r === 'read-only'
            ? 'The file open in the editor is read-only: open one of your own files.'
            : 'There is no editor to insert into.',
      );
    },
  };
}
