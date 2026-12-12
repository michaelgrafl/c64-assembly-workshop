import { Fragment } from 'react';
import { MEM_CHANGED, MEM_WRITTEN } from '../../runtime/protocol';
import { hex2, hex4 } from './format';

export const BYTES_PER_ROW = 16;

interface Props {
  addr: number;
  rows: number;
  /** Bytes for [addr, addr + rows * 16), or null while there is no data. */
  bytes: Uint8Array | null;
  /** Per byte since the last run or step began: MEM_WRITTEN, MEM_CHANGED or 0 (WatchedBytes.changed). */
  changed: Uint8Array | null;
}

const CLASS: Record<number, string> = { [MEM_WRITTEN]: 'w', [MEM_CHANGED]: 'chg' };
const NOTE: Record<number, string> = {
  [MEM_WRITTEN]: ' · stored to',
  [MEM_CHANGED]: ' · changed without a store',
};

/**
 * Hex dump: 16 bytes per row. Bytes the program stored to are highlighted (even if it stored the
 * value they already held); bytes that changed without a store (I/O registers) are marked lighter.
 */
export function MemoryView({ addr, rows, bytes, changed }: Props) {
  if (!bytes) return <div className="hex">waiting for the machine…</div>;
  return (
    <div className="hex" role="table" aria-label={`Memory from $${hex4(addr)}`}>
      {Array.from({ length: rows }, (_, r) => {
        const rowAddr = (addr + r * BYTES_PER_ROW) & 0xffff;
        return (
          <div key={r} role="row" className="hexrow">
            <span className="ad" role="rowheader">
              {hex4(rowAddr)}
            </span>{' '}
            {Array.from({ length: BYTES_PER_ROW }, (_, c) => {
              const i = r * BYTES_PER_ROW + c;
              const b = bytes[i];
              if (b === undefined) return null;
              return (
                <Fragment key={c}>
                  {' '}
                  <span
                    role="cell"
                    className={CLASS[changed?.[i] ?? 0]}
                    title={`$${hex4((rowAddr + c) & 0xffff)} = $${hex2(b)} (${b})${NOTE[changed?.[i] ?? 0] ?? ''}`}
                  >
                    {hex2(b)}
                  </span>
                </Fragment>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
