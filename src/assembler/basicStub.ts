// A BASIC stub: a one-line BASIC program `10 SYS <address>` placed at the start of BASIC memory,
// so that a program can be started with RUN after loading.
//
// Layout of a BASIC line in memory, from C64-Wiki "BASIC token" (example "10 PRINT ..." at
// 2049/$0801), https://www.c64-wiki.com/wiki/BASIC_token: a 2-byte pointer to the next line, a
// 2-byte line number (both low byte first), the tokenised text, a zero byte; the program ends
// with a zero pointer (two zero bytes). The SYS token is 158/$9E (same page, BASIC 2.0 table).
// BASIC programs start at $0801 (same page).

export const BASIC_START = 0x0801;
const SYS_TOKEN = 0x9e;

/** Address of the first byte after the stub for a given SYS address. */
export function basicStubEnd(sysAddress: number): number {
  return BASIC_START + 2 + 2 + 1 + String(sysAddress).length + 1 + 2;
}

/**
 * 64tass-compatible source for a BASIC stub `<lineNumber> SYS <sysAddress>` at $0801.
 * Put the program itself at `sysAddress` (with its own `* =` line), e.g. `basicStub(0x0810)`
 * followed by `* = $0810`.
 */
export function basicStub(sysAddress: number, lineNumber = 10): string {
  if (
    !Number.isInteger(sysAddress) ||
    sysAddress < basicStubEnd(sysAddress) ||
    sysAddress > 0xffff
  ) {
    throw new RangeError(
      `basicStub: the SYS address must be an integer from $${basicStubEnd(sysAddress).toString(16)} to $ffff`,
    );
  }
  if (!Number.isInteger(lineNumber) || lineNumber < 0 || lineNumber > 63999) {
    throw new RangeError('basicStub: the BASIC line number must be an integer from 0 to 63999');
  }
  const digits = String(sysAddress);
  const next = basicStubEnd(sysAddress) - 2; // the end-of-program marker is where the next line would be
  const hex = (v: number): string => '$' + v.toString(16).padStart(4, '0');
  return [
    `; BASIC line "${lineNumber} SYS ${digits}", so that RUN starts the program`,
    `        * = ${hex(BASIC_START)}`,
    `        .word ${hex(next)}     ; address of the next BASIC line`,
    `        .word ${lineNumber}${' '.repeat(Math.max(1, 10 - String(lineNumber).length))}; line number`,
    `        .byte $${SYS_TOKEN.toString(16)}       ; the SYS keyword`,
    `        .text "${digits}"${' '.repeat(Math.max(1, 8 - digits.length))}; the address, as digits`,
    `        .byte 0         ; end of the BASIC line`,
    `        .word 0         ; end of the BASIC program`,
    '',
  ].join('\n');
}
