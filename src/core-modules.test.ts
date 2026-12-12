import { describe, expect, it } from 'vitest';

// docs/architecture.md: assembler, emulator, checks and course must run under Node without a DOM,
// so the test suite can assemble, run and check every reference solution. This file runs in
// Vitest's default `node` environment; it fails if a core module touches the DOM at import time.
describe('core modules', () => {
  it('runs without a DOM', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it.each(['assembler', 'emulator', 'checks', 'course'])('imports %s under Node', async (name) => {
    const mod: unknown = await import(`./${name}/index.ts`);
    expect(mod).toBeTypeOf('object');
  });
});
