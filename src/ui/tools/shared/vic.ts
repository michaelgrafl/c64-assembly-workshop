// Where the VIC-II reads its memory, for the tools' live views (T-074, T-075). Pure TS.
//
// References: Bauer, "The MOS 6567/6569 video controller (VIC-II)", 2.4.2 (the 16 KB bank from
// CIA 2 port A bits 0-1, inverted; the character ROM at $1000-$1FFF of banks 0 and 2) and 3.2
// ($D018). Verified in the emulator: sprites/model.test.ts and charset/model.test.ts.

/** VIC-II registers $D000-$D02E. */
export const VIC_REGS = { addr: 0xd000, length: 0x2f } as const;
/** CIA 2 port A and its data direction register: $DD00 and $DD02 (the VIC bank). */
export const CIA2_PORTS = { addr: 0xdd00, length: 3 } as const;

/**
 * Start of the 16 KB the VIC-II sees: $0000, $4000, $8000 or $C000. Port A bits 0-1 select it
 * inverted (%11 = bank 0); a bit set as an input in $DD02 reads as 1 (pulled up).
 */
export function vicBank(dd00: number, dd02: number): number {
  const lines = ((dd00 & dd02) | (~dd02 & 0xff)) & 3;
  return (3 - lines) * 0x4000;
}

/** Whether the VIC-II reads the character ROM at `addr` (a CPU address, the bank included). */
export function vicSeesCharRom(addr: number): boolean {
  return (addr & 0x7000) === 0x1000;
}
