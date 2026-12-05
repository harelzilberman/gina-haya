import { useCurrentFrame, useVideoConfig } from 'remotion';

// ── Seamless loops ───────────────────────────────────────────────────────────
// Every motion in a clip is a function of p = frame / durationInFrames using
// whole-number frequencies, so frame N (one past the last) equals frame 0 and
// the clip loops without a seam in <video loop>.

export const TAU = Math.PI * 2;

export const CLIP_SIZE = 1080;
export const CLIP_FPS = 30;
export const CLIP_SECONDS = 6;
export const CLIP_FRAMES = CLIP_FPS * CLIP_SECONDS;

export function useLoop() {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  return { frame, fps, dur: durationInFrames, p: frame / durationInFrames };
}

/** sin wave with `k` full cycles per loop. */
export const wave = (p: number, k = 1, phase = 0) => Math.sin(TAU * (k * p + phase));
export const cwave = (p: number, k = 1, phase = 0) => Math.cos(TAU * (k * p + phase));

/** Fractional part — for things that travel and wrap (drops, ripples). */
export const fract = (x: number) => x - Math.floor(x);

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function smoothstep(a: number, b: number, x: number) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Soft bump centred on `c` (0..1, wraps around the loop), width `w`. */
export function bump(p: number, c: number, w: number) {
  let d = Math.abs(p - c);
  d = Math.min(d, 1 - d);
  return d >= w ? 0 : 0.5 * (1 + Math.cos((Math.PI * d) / w));
}

/** Deterministic pseudo-random in [0,1) from an integer seed. */
export function rand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * Keyframed pose: frames are [time, ...values] with increasing, distinct times;
 * values ease (smoothstep) from one frame to the next and hold outside the range.
 * Returns the interpolated values. Handy for a tool or hand moving through a gesture.
 */
export function pose(t: number, frames: number[][]): number[] {
  if (t <= frames[0][0]) return frames[0].slice(1);
  for (let i = 1; i < frames.length; i++) {
    if (t <= frames[i][0]) {
      const a = frames[i - 1];
      const b = frames[i];
      const u = smoothstep(a[0], b[0], t);
      return a.slice(1).map((v, j) => lerp(v, b[j + 1], u));
    }
  }
  return frames[frames.length - 1].slice(1);
}
