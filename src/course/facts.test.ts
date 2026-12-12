// Facts the sample lessons state about the C64, checked against the machine's own ROMs (ADR-0003).
import { describe, expect, it } from 'vitest';
import { loadRoms } from '../emulator/roms-node';

/** The 8x8 glyph of a screen code in the upper-case/graphics character set (chargen $0000-$07FF). */
async function glyph(screenCode: number): Promise<string[]> {
  const { chargen } = await loadRoms();
  return [...chargen.subarray(screenCode * 8, screenCode * 8 + 8)].map((b) =>
    b.toString(2).padStart(8, '0').replace(/0/g, '.').replace(/1/g, '#'),
  );
}

describe('screen codes used in module 2', () => {
  it('$51 is a ball (lessons 2.3, 2.4)', async () => {
    expect(await glyph(0x51)).toEqual([
      '........',
      '..####..',
      '.######.',
      '.######.',
      '.######.',
      '.######.',
      '..####..',
      '........',
    ]);
  });

  it('$53 is a heart (lesson 2.3)', async () => {
    expect(await glyph(0x53)).toEqual([
      '..##.##.',
      '.#######',
      '.#######',
      '.#######',
      '..#####.',
      '...###..',
      '....#...',
      '........',
    ]);
  });
});
