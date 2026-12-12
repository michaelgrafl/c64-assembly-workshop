// Small formatting and lookup helpers for the machine views.
import type { MachineStatus } from '../../runtime/protocol';

export const hex2 = (n: number) => n.toString(16).toUpperCase().padStart(2, '0');
export const hex4 = (n: number) => n.toString(16).toUpperCase().padStart(4, '0');

/**
 * Parse an address typed by the learner: `$0400`, `0x0400`, `0400` (hex), `#1024` (decimal), or
 * a label from the last assembly. Returns null if it is none of these.
 */
export function parseAddress(input: string, labels: Record<string, number> = {}): number | null {
  const s = input.trim();
  if (!s) return null;
  if (Object.prototype.hasOwnProperty.call(labels, s)) return labels[s]! & 0xffff;
  let m = /^(?:\$|0x)?([0-9a-f]{1,4})$/i.exec(s);
  if (m) return parseInt(m[1]!, 16);
  m = /^#(\d{1,5})$/.exec(s);
  if (m && Number(m[1]) <= 0xffff) return Number(m[1]);
  return null;
}

/** The bytes at [addr, addr+length) from a status, if one watched range covers them. */
export function bytesAt(
  status: MachineStatus | null,
  addr: number,
  length: number,
): { bytes: Uint8Array; changed: Uint8Array } | null {
  if (!status) return null;
  for (const r of status.memory) {
    if (addr >= r.addr && addr + length <= r.addr + r.bytes.length) {
      const off = addr - r.addr;
      return {
        bytes: r.bytes.subarray(off, off + length),
        changed: r.changed.subarray(off, off + length),
      };
    }
  }
  return null;
}
