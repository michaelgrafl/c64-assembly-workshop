// What the SID's registers mean (T-077): pure functions for the SID view (and checks), tested in sid-model.test.ts
// against the references below and in sid.test.ts against the emulator.
//
// References:
// - [DS] MOS Technology, "6581 Sound Interface Device (SID)" data sheet (1982), reprinted in the
//   Commodore 64 Programmer's Reference Guide, Appendix O: "Fout = (Fn × Fclk/16777216) Hz"
//   (registers 00/01), "PWout = (PWn/40.95) %" (registers 02/03), Table 2 "Envelope rates", and
//   "Envelope rates are based on a 1.0 MHz Ø2 clock. For other Ø2 frequencies, multiply the given
//   rate by 1 MHz/Ø2".
// - [MAP] S. Leemon, "Mapping the Commodore 64" (1984), locations 54272-54296 ($D400-$D418): the
//   bits of each register, and which voice syncs or ring-modulates which.
// - A4 = 440 Hz (ISO 16) and twelve equal semitones per octave for the note names; octave numbers
//   as in scientific pitch notation (middle C = C4).

import { CPU_HZ } from './machine';

/** The PAL C64's system clock Ø2, 985 248 Hz, which the SID's oscillators count. */
export const PAL_CLOCK = CPU_HZ;

/** [DS] registers 00/01: the frequency a 16-bit frequency value makes, on the PAL clock. */
export function freqHz(value: number, clock = PAL_CLOCK): number {
  return (value * clock) / 16777216;
}

/** The 16-bit frequency value nearest to `hz` (0-65535). */
export function freqValue(hz: number, clock = PAL_CLOCK): number {
  return Math.max(0, Math.min(0xffff, Math.round((hz * 16777216) / clock)));
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** The nearest equal-tempered note (A4 = 440 Hz) and how far off it is in cents; null for 0 Hz. */
export function nearestNote(hz: number): { name: string; cents: number } | null {
  if (!(hz > 0)) return null;
  const semis = 69 + 12 * Math.log2(hz / 440); // MIDI note number, A4 = 69
  const n = Math.round(semis);
  const octave = Math.floor(n / 12) - 1;
  return {
    name: `${NOTE_NAMES[((n % 12) + 12) % 12]}${octave}`,
    cents: Math.round((semis - n) * 100) || 0,
  };
}

/** [DS] Table 2, attack time for each value 0-15 in ms on a 1.0 MHz clock. */
export const ATTACK_MS = [2, 8, 16, 24, 38, 56, 68, 80, 100, 250, 500, 800, 1000, 3000, 5000, 8000];
/** [DS] Table 2, decay and release time for each value 0-15 in ms on a 1.0 MHz clock. */
export const DECAY_MS = [
  6, 24, 48, 72, 114, 168, 204, 240, 300, 750, 1500, 2400, 3000, 9000, 15000, 24000,
];

/** [DS] footnote: a time from Table 2 on the PAL clock (rates scale with 1 MHz / Ø2). */
export function palMs(ms: number): number {
  return (ms * 1e6) / PAL_CLOCK;
}

/** A time for display: "2 ms", "250 ms", "1.5 s", "24 s". */
export function formatMs(ms: number): string {
  if (ms < 10) return `${ms.toFixed(1).replace(/\.0$/, '')} ms`;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const s = ms / 1000;
  return `${s < 10 ? s.toFixed(1).replace(/\.0$/, '') : Math.round(s)} s`;
}

/** [MAP] 54276 etc.: the control register's bits. */
export const CTRL_GATE = 0x01;
export const CTRL_SYNC = 0x02;
export const CTRL_RING = 0x04;
export const CTRL_TEST = 0x08;
export const CTRL_TRIANGLE = 0x10;
export const CTRL_SAWTOOTH = 0x20;
export const CTRL_PULSE = 0x40;
export const CTRL_NOISE = 0x80;

export interface Voice {
  /** 1-3. */
  n: number;
  freq: number;
  hz: number;
  note: { name: string; cents: number } | null;
  /** 12-bit pulse width and the pulse's duty cycle in % ([DS]: PWn / 40.95). */
  pulseWidth: number;
  duty: number;
  ctrl: number;
  gate: boolean;
  /** The voice this one syncs to or is ring-modulated by ([MAP]: 1 by 3, 2 by 1, 3 by 2). */
  partner: number;
  sync: boolean;
  ring: boolean;
  test: boolean;
  /** The waveforms selected, e.g. ['triangle'] or ['sawtooth', 'pulse']; empty: none. */
  waves: string[];
  attack: number;
  decay: number;
  sustain: number;
  release: number;
}

/** Decode voice `n` (1-3) from the 25 registers $D400-$D418. */
export function voice(regs: Uint8Array, n: number): Voice {
  const o = (n - 1) * 7;
  const r = (i: number) => regs[o + i] ?? 0;
  const freq = r(0) | (r(1) << 8);
  const pulseWidth = r(2) | ((r(3) & 0x0f) << 8);
  const ctrl = r(4);
  const hz = freqHz(freq);
  const waves: string[] = [];
  if (ctrl & CTRL_TRIANGLE) waves.push('triangle');
  if (ctrl & CTRL_SAWTOOTH) waves.push('sawtooth');
  if (ctrl & CTRL_PULSE) waves.push('pulse');
  if (ctrl & CTRL_NOISE) waves.push('noise');
  return {
    n,
    freq,
    hz,
    note: nearestNote(hz),
    pulseWidth,
    duty: pulseWidth / 40.95,
    ctrl,
    gate: !!(ctrl & CTRL_GATE),
    partner: ((n + 1) % 3) + 1,
    sync: !!(ctrl & CTRL_SYNC),
    ring: !!(ctrl & CTRL_RING),
    test: !!(ctrl & CTRL_TEST),
    waves,
    attack: r(5) >> 4,
    decay: r(5) & 0x0f,
    sustain: r(6) >> 4,
    release: r(6) & 0x0f,
  };
}

export interface Filter {
  /** 11-bit cutoff: $D415 bits 0-2 and $D416. */
  cutoff: number;
  resonance: number;
  /** Voices 1-3 routed through the filter. */
  voices: number[];
  /** EXT IN through the filter ($D417 bit 3; the emulator does not keep it). */
  ext: boolean;
  modes: string[];
  /** $D418 bit 7: voice 3 is not heard. */
  voice3Off: boolean;
  volume: number;
}

export function filter(regs: Uint8Array): Filter {
  const r = (i: number) => regs[i] ?? 0;
  const modes: string[] = [];
  if (r(24) & 0x10) modes.push('low-pass');
  if (r(24) & 0x20) modes.push('band-pass');
  if (r(24) & 0x40) modes.push('high-pass');
  return {
    cutoff: (r(21) & 7) | (r(22) << 3),
    resonance: r(23) >> 4,
    voices: [1, 2, 3].filter((v) => r(23) & (1 << (v - 1))),
    ext: !!(r(23) & 0x08),
    modes,
    voice3Off: !!(r(24) & 0x80),
    volume: r(24) & 0x0f,
  };
}

const VOICE_REGS = [
  'freq lo',
  'freq hi',
  'pulse lo',
  'pulse hi',
  'control',
  'attack/decay',
  'sustain/release',
];
const OTHER_REGS = [
  'cutoff lo',
  'cutoff hi',
  'res/filter',
  'mode/volume',
  'paddle X',
  'paddle Y',
  'osc 3',
  'env 3',
];

/** A register's short name for the write log: "V1 control", "mode/volume". */
export function registerName(reg: number): string {
  const r = reg & 0x1f;
  if (r < 21) return `V${Math.floor(r / 7) + 1} ${VOICE_REGS[r % 7]}`;
  return OTHER_REGS[r - 21] ?? 'unused';
}

/** What a written value means, briefly, for the write log ("gate on, triangle"). */
export function describeWrite(reg: number, value: number): string {
  const r = reg & 0x1f;
  if (r < 21) {
    switch (r % 7) {
      case 4: {
        const waves = voice(Uint8Array.of(0, 0, 0, 0, value), 1).waves;
        const extra = [
          value & CTRL_SYNC ? 'sync' : '',
          value & CTRL_RING ? 'ring' : '',
          value & CTRL_TEST ? 'test' : '',
        ].filter(Boolean);
        return [`gate ${value & CTRL_GATE ? 'on' : 'off'}`, ...waves, ...extra].join(', ');
      }
      case 5:
        return `attack ${value >> 4}, decay ${value & 15}`;
      case 6:
        return `sustain ${value >> 4}, release ${value & 15}`;
      default:
        return '';
    }
  }
  if (r === 24) return `volume ${value & 15}`;
  if (r === 23) return `resonance ${value >> 4}`;
  if (r > 24) return 'read-only: no effect';
  return '';
}

/**
 * The envelope's shape for drawing: points (ms, level 0-1) for attack, decay to sustain, a held
 * sustain of `holdMs`, then release, with the [DS] times on the PAL clock. Decay and release are
 * drawn as straight lines although the chip makes them roughly exponential.
 */
export function envelopePoints(
  v: Pick<Voice, 'attack' | 'decay' | 'sustain' | 'release'>,
  holdMs: number,
) {
  const s = v.sustain / 15;
  const a = palMs(ATTACK_MS[v.attack]!);
  // decay runs from full level down to the sustain level at the decay rate ([DS]: the times are for
  // the whole range, so a partial decay is shorter)
  const d = palMs(DECAY_MS[v.decay]!) * (1 - s);
  const r = palMs(DECAY_MS[v.release]!) * s;
  return {
    points: [
      [0, 0],
      [a, 1],
      [a + d, s],
      [a + d + holdMs, s],
      [a + d + holdMs + r, 0],
    ] as [number, number][],
    attackMs: a,
    decayMs: d,
    releaseMs: r,
  };
}
