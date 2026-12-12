// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_SCREEN_WIDTH,
  SCREEN_SIZE_KEY,
  fitScreenWidth,
  loadScreenWidth,
  minScreenWidth,
  saveScreenWidth,
  screenHeightAt,
  screenWidthAt,
  sharpWidths,
} from './screenSize';

describe('screen size (T-095)', () => {
  afterEach(() => localStorage.clear());

  it('defaults to one CSS pixel per C64 pixel', () => {
    expect(DEFAULT_SCREEN_WIDTH).toBe(392);
    expect(screenHeightAt(392)).toBe(272);
    expect(screenWidthAt(272)).toBe(392);
  });

  it('never goes below one device pixel per C64 pixel', () => {
    expect(minScreenWidth(1)).toBe(392);
    expect(minScreenWidth(1.5)).toBe(392);
    expect(minScreenWidth(2)).toBe(196);
    expect(minScreenWidth(3)).toBe(196);
    expect(fitScreenWidth(100, { dpr: 1, max: 460 })).toBe(392);
    expect(fitScreenWidth(100, { dpr: 2, max: 460 })).toBe(196);
  });

  it('stays inside the limits and snaps to sharp widths nearby', () => {
    expect(fitScreenWidth(900, { dpr: 1, max: 600 })).toBe(600);
    expect(fitScreenWidth(500, { dpr: 1, max: 600 })).toBe(500);
    expect(fitScreenWidth(780, { dpr: 1, max: 900 })).toBe(784);
    expect(fitScreenWidth(400, { dpr: 1, max: 600 })).toBe(392);
    expect(fitScreenWidth(200, { dpr: 2, max: 600 })).toBe(196);
    expect(fitScreenWidth(300, { dpr: 2, max: 600 })).toBe(300);
    // A pane narrower than the minimum keeps the minimum; CSS fits it to the pane.
    expect(fitScreenWidth(500, { dpr: 1, max: 300 })).toBe(392);
    expect(sharpWidths(2, 600)).toEqual([196, 392, 588]);
  });

  it('remembers the width, and forgets it at the default', () => {
    expect(loadScreenWidth()).toBe(DEFAULT_SCREEN_WIDTH);
    saveScreenWidth(500);
    expect(localStorage.getItem(SCREEN_SIZE_KEY)).toBe('500');
    expect(loadScreenWidth()).toBe(500);
    saveScreenWidth(DEFAULT_SCREEN_WIDTH);
    expect(localStorage.getItem(SCREEN_SIZE_KEY)).toBeNull();
    localStorage.setItem(SCREEN_SIZE_KEY, 'junk');
    expect(loadScreenWidth()).toBe(DEFAULT_SCREEN_WIDTH);
  });
});
