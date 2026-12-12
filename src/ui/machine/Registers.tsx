import type { CpuState } from '../../emulator';
import { hex2, hex4 } from './format';

const FLAG_NAMES = ['N', 'V', '–', 'B', 'D', 'I', 'Z', 'C'];

interface Props {
  cpu: CpuState | null;
  /** Registers that differ from this are highlighted (null: no highlighting, e.g. while running). */
  base: CpuState | null;
}

export function Registers({ cpu, base }: Props) {
  const regs: [string, keyof CpuState, (n: number) => string][] = [
    ['A', 'a', hex2],
    ['X', 'x', hex2],
    ['Y', 'y', hex2],
    ['SP', 'sp', hex2],
    ['PC', 'pc', hex4],
  ];
  const changed = (k: keyof CpuState) => !!cpu && !!base && cpu[k] !== base[k];
  return (
    <div className="regs" aria-label="Registers">
      {regs.map(([name, key, fmt]) => (
        <div key={name} className={'reg' + (changed(key) ? ' chg' : '')} data-reg={name}>
          <small>{name}</small>
          <b>{cpu ? '$' + fmt(cpu[key] as number) : '--'}</b>
        </div>
      ))}
      <div className={'reg flagreg' + (changed('flags') ? ' chg' : '')} data-reg="P">
        <small>N V – B D I Z C</small>
        <div className="flags">
          {FLAG_NAMES.map((f, i) => {
            const set = cpu ? (cpu.flags >> (7 - i)) & 1 : 0;
            return (
              <span key={i} className={set && i !== 2 ? 's' : undefined} aria-label={`${f} ${set}`}>
                {f}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
