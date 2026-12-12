// The size of the C64 screen in the C64 pane (T-095). The splitter between the screen and the
// tools sets it; the learner's choice is remembered like the pane widths.
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../emulator';

export const SCREEN_SIZE_KEY = 'workbench.screenWidth';

/**
 * The default width in CSS px: one CSS pixel per C64 pixel. Sharp (integer scaling at a device
 * pixel ratio of 1 or 2) and it leaves the tools the most room.
 */
export const DEFAULT_SCREEN_WIDTH = SCREEN_WIDTH;

/** The open tool keeps at least this height when the learner makes the screen larger. */
export const MIN_TOOL_HEIGHT = 120;

/** How close (CSS px) a dragged width has to come to a sharp size to snap to it. */
const SNAP = 10;

/** Height of the screen (CSS px) at a width: the canvas keeps the C64's aspect ratio. */
export const screenHeightAt = (width: number) => (width * SCREEN_HEIGHT) / SCREEN_WIDTH;
/** Width of the screen (CSS px) at a height. */
export const screenWidthAt = (height: number) => (height * SCREEN_WIDTH) / SCREEN_HEIGHT;

/**
 * The smallest width the splitter allows: every C64 pixel gets at least one device pixel, so the
 * nearest-neighbour scaling (`image-rendering: pixelated`) never drops a row of a character. On a
 * display with two device pixels per CSS pixel that is half the C64's size, otherwise its size.
 */
export function minScreenWidth(dpr: number): number {
  const k = Math.min(2, Math.max(1, Math.floor(dpr || 1)));
  return SCREEN_WIDTH / k;
}

/** Widths at which every C64 pixel is a whole number of device pixels. */
export function sharpWidths(dpr: number, max: number): number[] {
  const out: number[] = [];
  const step = SCREEN_WIDTH / (dpr || 1);
  for (let w = step; w <= max + 0.5; w += step) out.push(w);
  return out;
}

export interface ScreenLimits {
  /** Device pixel ratio. */
  dpr: number;
  /** The widest the screen can be: the pane's inner width, or the most the tools can give up. */
  max: number;
}

/** Clamps a dragged width to the limits and snaps it to a sharp width nearby. */
export function fitScreenWidth(width: number, { dpr, max }: ScreenLimits): number {
  const min = minScreenWidth(dpr);
  const w = Math.min(Math.max(width, min), Math.max(min, max));
  const near = sharpWidths(dpr, Math.max(min, max)).find((s) => Math.abs(s - w) <= SNAP);
  return Math.round(near ?? w);
}

export function loadScreenWidth(): number {
  try {
    const n = Number(localStorage.getItem(SCREEN_SIZE_KEY));
    if (Number.isFinite(n) && n > 0) return n;
  } catch {
    // Storage unavailable: the default.
  }
  return DEFAULT_SCREEN_WIDTH;
}

export function saveScreenWidth(width: number): void {
  try {
    if (width === DEFAULT_SCREEN_WIDTH) localStorage.removeItem(SCREEN_SIZE_KEY);
    else localStorage.setItem(SCREEN_SIZE_KEY, String(width));
  } catch {
    // Not persisting the layout is fine.
  }
}
