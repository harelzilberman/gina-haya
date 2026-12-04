import React from 'react';
import { C } from './palette';
import { TAU, fract, lerp, rand, smoothstep, useLoop, wave } from './loop';

// ── Plants + mist (BD 501 and other foliar sprays) ──────────────────────────

const leafPath = (L: number, W: number) =>
  `M 0 0 C ${W} ${-L * 0.25} ${W * 0.85} ${-L * 0.75} 0 ${-L} C ${-W * 0.85} ${-L * 0.75} ${-W} ${-L * 0.25} 0 0 Z`;

/**
 * A leafy plant: a gently swaying stem with broad alternate leaves. (x, y) =
 * where it leaves the soil. glow: 0 none … 1 a soft warm halo and lit leaf
 * edges. light: which side the sun is on (−1 left, +1 right).
 */
export const LeafyPlant: React.FC<{
  id: string; x: number; y: number; height?: number; leaves?: number; seed?: number; glow?: number; light?: -1 | 1; scale?: number;
}> = ({ id, x, y, height = 260, leaves = 7, seed = 0, glow = 0, light = -1, scale = 1 }) => {
  const { p } = useLoop();
  const sway = wave(p, 1, rand(seed + 1400)) * 6;
  const lean = (rand(seed + 1401) - 0.5) * 30;
  const stemPt = (s: number) => ({
    x: lean * s * s + sway * s * s,
    y: -height * s,
  });
  const top = stemPt(1);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <defs>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd36e" stopOpacity="0.9" />
          <stop offset="0.5" stopColor={C.amber} stopOpacity="0.32" />
          <stop offset="1" stopColor={C.amberGlow} stopOpacity="0" />
        </radialGradient>
      </defs>
      {glow > 0 && <ellipse cx={top.x * 0.5} cy={-height * 0.55} rx={height * 0.78} ry={height * 0.82} fill={`url(#${id}-glow)`} opacity={glow} />}
      <ellipse cx={0} cy={4} rx={height * 0.22} ry={10} fill={C.soilDeep} opacity={0.5} />
      <path d={`M 0 0 Q ${lean * 0.2} ${-height * 0.5} ${top.x} ${top.y}`} stroke={C.leafDeep} strokeWidth={9} strokeLinecap="round" fill="none" />
      {Array.from({ length: leaves }, (_, j) => {
        const s = 0.18 + (0.82 * j) / Math.max(1, leaves - 1);
        const at = stemPt(s);
        const side = j % 2 ? 1 : -1;
        const L = height * (0.62 - 0.32 * s) * (0.85 + rand(seed * 13 + j) * 0.3);
        const W = L * 0.36;
        const a = side * (62 - 28 * s) + wave(p, 1, rand(seed * 7 + j) * 0.3) * 4 + sway * 0.4;
        const lit = side === light;
        return (
          <g key={j} transform={`translate(${at.x} ${at.y}) rotate(${a})`}>
            <path d={leafPath(L, W)} fill={lit ? C.leafLight : C.leaf} />
            <path d={`M ${W * 0.06} -2 C ${W * 0.7} ${-L * 0.28} ${W * 0.6} ${-L * 0.72} 0 ${-L}`} fill="none" stroke="#ffffff" strokeWidth={3} opacity={0.14} />
            <path d={`M 0 -2 L 0 ${-L * 0.92}`} stroke={C.leafDeep} strokeWidth={2.5} opacity={0.55} />
            {glow > 0 && (
              <path d={leafPath(L, W)} fill="none" stroke="#fff0b8" strokeWidth={3} opacity={glow * (lit ? 0.8 : 0.35)} />
            )}
          </g>
        );
      })}
      {/* the top bud */}
      <g transform={`translate(${top.x} ${top.y})`}>
        <path d={leafPath(height * 0.16, height * 0.06)} fill={C.leafLight} transform="rotate(-14)" />
        <path d={leafPath(height * 0.14, height * 0.05)} fill={C.leaf} transform="rotate(18)" />
      </g>
    </g>
  );
};

/** A dewdrop on a leaf that catches the light now and then. */
export const Dew: React.FC<{ x: number; y: number; r?: number; twinkle?: number }> = ({ x, y, r = 5, twinkle = 0 }) => (
  <g>
    <circle cx={x} cy={y} r={r} fill="#e9f6fb" opacity={0.75} />
    <circle cx={x - r * 0.35} cy={y - r * 0.35} r={r * 0.35} fill="#ffffff" />
    {twinkle > 0.02 && <circle cx={x} cy={y} r={r * (1.5 + 2.5 * twinkle)} fill={C.amberGlow} opacity={0.45 * twinkle} />}
  </g>
);

/**
 * A fine mist: soft blurred puffs and tiny droplets that leave `from`, drift up
 * to `top`, spread out and settle down to `settleY` (over the leaves), fading.
 * cycles: whole puffs per loop for each particle (integer → seamless). The side
 * of each puff facing `light` is tinted warm.
 */
export const Mist: React.FC<{
  id: string; from: { x: number; y: number }; top: number; settleY: number; spread: number; drift?: number;
  puffs?: number; drops?: number; cycles?: number; light?: { x: number; y: number }; opacity?: number;
}> = ({ id, from, top, settleY, spread, drift = 0, puffs = 14, drops = 70, cycles = 1, light = { x: 0, y: 500 }, opacity = 1 }) => {
  const { p } = useLoop();
  const RISE = 0.38;
  const path = (t: number, seed: number) => {
    const dx = (rand(seed) - 0.5) * spread;
    const up = smoothstep(0, RISE, t);
    const down = smoothstep(RISE, 1, t);
    const x = from.x + drift * t + dx * Math.sqrt(t) + wave(t, 1, rand(seed + 1)) * 18;
    const yTop = top + (rand(seed + 2) - 0.5) * 80;
    const yEnd = settleY + (rand(seed + 3) - 0.5) * 70;
    const y = t < RISE ? lerp(from.y, yTop, up) : lerp(yTop, yEnd, down);
    return { x, y };
  };
  return (
    <g opacity={opacity}>
      <defs>
        <filter id={`${id}-blur`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
      </defs>
      <g filter={`url(#${id}-blur)`}>
        {Array.from({ length: puffs }, (_, i) => {
          const t = fract(p * cycles + i / puffs);
          const { x, y } = path(t, i + 1500);
          const r = 26 + 90 * Math.sqrt(t) * (0.7 + rand(i + 1510) * 0.6);
          const o = Math.sin(Math.PI * t) * 0.62;
          const lx = Math.sign(light.x - x) * r * 0.3;
          return (
            <g key={i} opacity={o}>
              <ellipse cx={x} cy={y} rx={r * 1.25} ry={r * 0.8} fill="#fbfaf4" />
              <ellipse cx={x + lx} cy={y - r * 0.15} rx={r * 0.8} ry={r * 0.5} fill="#ffdc96" opacity={0.55} />
            </g>
          );
        })}
      </g>
      {Array.from({ length: drops }, (_, i) => {
        const t = fract(p * cycles + rand(i + 1520));
        const { x, y } = path(t, i + 1530);
        const jx = (rand(i + 1540) - 0.5) * 60 * t;
        const tw = Math.max(0, Math.sin(TAU * (3 * p + rand(i + 1550))));
        const o = Math.sin(Math.PI * t) * (0.45 + 0.55 * tw);
        return <circle key={i} cx={x + jx} cy={y} r={1.6 + rand(i + 1560) * 2.2 + tw * 1.2} fill={tw > 0.7 ? '#fff1c4' : '#ffffff'} opacity={o} />;
      })}
    </g>
  );
};
