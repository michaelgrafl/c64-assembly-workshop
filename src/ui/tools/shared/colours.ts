// The C64's 16 colours as CSS, shared by the tools that draw C64 pictures (T-074, T-075).

/**
 * The emulator's 16 colours as CSS (chips' palette; sprites/model.test.ts checks them against
 * `palette()`), so drawings look as they will on the C64 screen.
 */
export const C64_COLOURS: readonly string[] = [
  '#000000',
  '#ffffff',
  '#813338',
  '#75cec8',
  '#8e3c97',
  '#56ac4d',
  '#2e2c9b',
  '#edf171',
  '#8e5029',
  '#553800',
  '#c46c71',
  '#4a4a4a',
  '#7b7b7b',
  '#a9ff9f',
  '#706deb',
  '#b2b2b2',
];
