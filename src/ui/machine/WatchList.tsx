import { useState } from 'react';
import { hex2, hex4, parseAddress } from './format';

export interface Watch {
  addr: number;
  name: string;
}

interface Props {
  watches: Watch[];
  onChange: (watches: Watch[]) => void;
  labels: Record<string, number>;
  /** Current value and changed flag per watch, in order; null while there is no data. */
  values: ({ value: number; changed: boolean } | null)[];
}

export function WatchList({ watches, onChange, labels, values }: Props) {
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const add = () => {
    const addr = parseAddress(input, labels);
    if (addr === null) {
      setError(`"${input}" is not an address ($D020, d020) or a label`);
      return;
    }
    const name = Object.prototype.hasOwnProperty.call(labels, input.trim()) ? input.trim() : '';
    onChange([...watches, { addr, name }]);
    setInput('');
    setError(null);
  };
  return (
    <div className="hex watch" aria-label="Watch list">
      <form
        className="watchadd"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          aria-label="Address or label to watch"
          placeholder="$D020 or a label"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="btn">
          Watch
        </button>
      </form>
      {error && <div className="watcherr">{error}</div>}
      {watches.length === 0 && <div className="ad">Nothing watched yet.</div>}
      {watches.map((w, i) => {
        const v = values[i];
        return (
          <div key={i} className="hexrow">
            <span className="ad">{hex4(w.addr)}</span>{' '}
            <span className={v?.changed ? 'w' : undefined}>{v ? hex2(v.value) : '--'}</span>
            {v ? `  ${String(v.value).padStart(3)}  %${v.value.toString(2).padStart(8, '0')}` : ''}
            {w.name ? `  ${w.name}` : ''}{' '}
            <button
              type="button"
              className="linkbtn"
              aria-label={`Stop watching $${hex4(w.addr)}`}
              onClick={() => onChange(watches.filter((_, j) => j !== i))}
            >
              ×
            </button>
          </div>
        );
      })}
    </div>
  );
}
