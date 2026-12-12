import { hex2, hex4 } from './format';

interface Props {
  sp: number | null;
  /** The 256 bytes of page 1 ($0100-$01FF). */
  page: Uint8Array | null;
  changed: Uint8Array | null;
}

/** The used part of the stack, top first: $0100+SP+1 … $01FF. */
export function StackView({ sp, page, changed }: Props) {
  if (sp === null || !page) return <div className="hex">waiting for the machine…</div>;
  const used = 0xff - sp;
  return (
    <div className="hex" aria-label="Stack">
      <div className="hexrow">
        <span className="ad">SP = ${hex2(sp)}</span> next push goes to ${hex4(0x100 + sp)}
        {used === 0 ? ' · the stack is empty' : ` · ${used} byte${used === 1 ? '' : 's'} used`}
      </div>
      {Array.from({ length: used }, (_, i) => {
        const a = sp + 1 + i;
        return (
          <div key={a} className="hexrow">
            <span className="ad">{hex4(0x100 + a)}</span>{' '}
            <span className={changed?.[a] ? 'w' : undefined}>{hex2(page[a]!)}</span>
            {i === 0 ? '   ← top' : ''}
          </div>
        );
      })}
    </div>
  );
}
