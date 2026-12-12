// The sprite editor's drawings in progress (T-074): an optional field of version 1 (ADR-0013).
import { describe, expect, it } from 'vitest';
import {
  emptyProgress,
  exportProgress,
  importProgress,
  parseProgress,
  setSpriteDrawings,
  type SpriteDrawing,
} from './progress';

const ball: SpriteDrawing = {
  name: 'ball',
  multicolour: true,
  bytes: '00'.repeat(30) + 'ff' + '00'.repeat(32),
  colours: [0, 2, 1, 7],
};

describe('sprite drawings in progress', () => {
  it('are missing until the first drawing, and old data stays valid', () => {
    expect(emptyProgress().sprites).toBeUndefined();
    expect(parseProgress({ version: 1, lessons: {} }).sprites).toBeUndefined();
  });

  it('go through export and import', () => {
    const p = setSpriteDrawings(emptyProgress(), [ball]);
    expect(importProgress(exportProgress(p)).sprites).toEqual([ball]);
  });

  it('drop malformed drawings and mend bad colours', () => {
    const p = parseProgress({
      version: 1,
      lessons: {},
      sprites: [
        ball,
        { name: 'short', bytes: '00' },
        { bytes: 'AB'.repeat(63), colours: [99, 'x'] },
        'nonsense',
      ],
    });
    expect(p.sprites).toEqual([
      ball,
      { name: 'sprite', multicolour: false, bytes: 'ab'.repeat(63), colours: [3, 2, 1, 7] },
    ]);
  });
});
