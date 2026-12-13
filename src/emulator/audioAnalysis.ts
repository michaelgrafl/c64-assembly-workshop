// Sample analysis for the audio tests (T-077): nobody can listen in a test, so the tests measure.

/**
 * The fundamental frequency of a periodic signal in Hz, from its rising crossings of the mean
 * (with hysteresis against noise, each crossing placed by linear interpolation). Null when fewer
 * than three crossings are found (silence, or less than two periods).
 */
export function measurePitch(samples: Float32Array, rate: number): number | null {
  const n = samples.length;
  if (n < 3) return null;
  let mean = 0;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of samples) {
    mean += s;
    if (s < lo) lo = s;
    if (s > hi) hi = s;
  }
  mean /= n;
  const band = (hi - lo) * 0.1;
  if (!(band > 1e-6)) return null;
  let armed = false;
  let first = -1;
  let last = -1;
  let count = 0;
  for (let i = 1; i < n; i++) {
    const a = samples[i - 1]! - mean;
    const b = samples[i]! - mean;
    if (b < -band) armed = true;
    if (armed && a < 0 && b >= 0) {
      const t = i - 1 + a / (a - b);
      if (first < 0) first = t;
      last = t;
      count++;
      armed = false;
    }
  }
  if (count < 3) return null;
  return ((count - 1) * rate) / (last - first);
}

/** Largest absolute sample. */
export function peak(samples: Float32Array): number {
  let p = 0;
  for (const s of samples) p = Math.max(p, Math.abs(s));
  return p;
}
