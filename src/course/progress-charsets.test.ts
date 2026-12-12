// The character-set editor's sets in progress (T-075): an optional field of version 1 (ADR-0013).
import { describe, expect, it } from 'vitest';
import {
  emptyProgress,
  exportProgress,
  importProgress,
  parseProgress,
  setCharsets,
  type CharsetDrawing,
} from './progress';

const bricks: CharsetDrawing = {
  name: 'bricks',
  colours: [0, 2, 11, 13],
  chars: [
    { code: 0x40, multicolour: false, bytes: 'ff818181818181ff' },
    { code: 0x41, multicolour: true, bytes: '55aaff0055aaff00' },
  ],
};

describe('character sets in progress', () => {
  it('are missing until the first set, and old data stays valid', () => {
    expect(emptyProgress().charsets).toBeUndefined();
    expect(parseProgress({ version: 1, lessons: {} }).charsets).toBeUndefined();
  });

  it('go through export and import', () => {
    const p = setCharsets(emptyProgress(), [bricks]);
    expect(importProgress(exportProgress(p)).charsets).toEqual([bricks]);
  });

  it('drop malformed characters, keep one per screen code in order, mend bad colours', () => {
    const p = parseProgress({
      version: 1,
      lessons: {},
      charsets: [
        {
          colours: [99, 'x'],
          chars: [
            { code: 0x41, bytes: 'AA'.repeat(8) },
            { code: 0x20, bytes: '00' },
            { code: 300, bytes: '00'.repeat(8) },
            { code: 0x10, multicolour: true, bytes: '01'.repeat(8) },
            { code: 0x41, bytes: 'bb'.repeat(8) },
          ],
        },
        'nonsense',
      ],
    });
    expect(p.charsets).toEqual([
      {
        name: 'chars',
        colours: [3, 2, 11, 14],
        chars: [
          { code: 0x10, multicolour: true, bytes: '01'.repeat(8) },
          { code: 0x41, multicolour: false, bytes: 'bb'.repeat(8) },
        ],
      },
    ]);
  });
});
