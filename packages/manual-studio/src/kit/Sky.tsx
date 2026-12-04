import React from 'react';
import { C } from './palette';
import { TAU, rand, useLoop, wave } from './loop';

/**
 * Sun on its afternoon arc. t: 0 = early afternoon (high, left of the zenith
 * line) … 1 = touching the horizon. Includes slow-turning soft rays.
 */
export const SunPosition: React.FC<{ t: number; horizonY?: number; opacity?: number; r?: number }> = ({ t, horizonY = 700, opacity = 1, r = 78 }) => {
  const { p } = useLoop();
  const x = 560 + 360 * t;
  const y = 170 + (horizonY - 170) * Math.pow(t, 1.4);
  const warm = Math.min(1, t * 1.2);
  const rays = 12;
  return (
    <g opacity={opacity}>
      <defs>
        <radialGradient id="sunCore" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="0.6" stopColor={warm > 0.6 ? '#ffc067' : C.sun} />
          <stop offset="1" stopColor={warm > 0.6 ? '#f08a4b' : '#ffbf55'} />
        </radialGradient>
        <radialGradient id="sunHalo" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffe2a0" stopOpacity="0.7" />
          <stop offset="1" stopColor="#ffe2a0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={x} cy={y} r={r * 3.2} fill="url(#sunHalo)" />
      <g transform={`rotate(${(p * 360) / 6} ${x} ${y})`} opacity={0.35}>
        {Array.from({ length: rays }, (_, i) => {
          const a = (i / rays) * TAU;
          return (
            <path
              key={i}
              d={`M ${x + Math.cos(a - 0.06) * r * 1.3} ${y + Math.sin(a - 0.06) * r * 1.3} L ${x + Math.cos(a) * r * 2.4} ${y + Math.sin(a) * r * 2.4} L ${x + Math.cos(a + 0.06) * r * 1.3} ${y + Math.sin(a + 0.06) * r * 1.3} Z`}
              fill="#fff0c4"
            />
          );
        })}
      </g>
      <circle cx={x} cy={y} r={r} fill="url(#sunCore)" />
    </g>
  );
};

/**
 * A free-standing sun disc at (cx, cy) with halo and slow-turning soft rays —
 * for sunrise / low morning light. warm: 0 golden midday … 1 orange near the horizon.
 */
export const Sun: React.FC<{ id: string; cx: number; cy: number; r?: number; opacity?: number; warm?: number }> = ({ id, cx, cy, r = 78, opacity = 1, warm = 0.5 }) => {
  const { p } = useLoop();
  const rays = 12;
  return (
    <g opacity={opacity}>
      <defs>
        <radialGradient id={`${id}-core`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fffbe8" />
          <stop offset="0.6" stopColor={warm > 0.5 ? '#ffc067' : C.sun} />
          <stop offset="1" stopColor={warm > 0.5 ? '#f08a4b' : '#ffbf55'} />
        </radialGradient>
        <radialGradient id={`${id}-halo`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffe2a0" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffe2a0" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r={r * 3.2} fill={`url(#${id}-halo)`} />
      <g transform={`rotate(${(p * 360) / 6} ${cx} ${cy})`} opacity={0.35}>
        {Array.from({ length: rays }, (_, i) => {
          const a = (i / rays) * TAU;
          return (
            <path
              key={i}
              d={`M ${cx + Math.cos(a - 0.06) * r * 1.3} ${cy + Math.sin(a - 0.06) * r * 1.3} L ${cx + Math.cos(a) * r * 2.4} ${cy + Math.sin(a) * r * 2.4} L ${cx + Math.cos(a + 0.06) * r * 1.3} ${cy + Math.sin(a + 0.06) * r * 1.3} Z`}
              fill="#fff0c4"
            />
          );
        })}
      </g>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-core)`} />
    </g>
  );
};

/**
 * Soft slanting light beams (god rays) fanning out from a low sun.
 * angle: centre direction in degrees (0 = to the right, 90 = straight down).
 * Each beam breathes gently (one cycle per loop).
 */
export const LightBeams: React.FC<{
  id: string; from: { x: number; y: number }; angle: number; spread?: number; count?: number; length?: number; width?: number; opacity?: number;
}> = ({ id, from, angle, spread = 30, count = 5, length = 1300, width = 90, opacity = 0.5 }) => {
  const { p } = useLoop();
  return (
    <g style={{ mixBlendMode: 'screen' }}>
      <defs>
        <linearGradient id={`${id}-beam`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff3cf" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="#ffe6a8" stopOpacity="0.4" />
          <stop offset="1" stopColor="#ffe6a8" stopOpacity="0" />
        </linearGradient>
        <filter id={`${id}-blur`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
      </defs>
      {Array.from({ length: count }, (_, i) => {
        const a = angle + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread);
        const w = width * (0.6 + rand(i + 1200) * 0.8);
        const o = opacity * (0.55 + 0.45 * (0.5 + 0.5 * wave(p, 1, rand(i + 1210))));
        return (
          <g key={i} transform={`translate(${from.x} ${from.y}) rotate(${a})`} filter={`url(#${id}-blur)`} opacity={o}>
            <path d={`M 0 -6 L ${length} ${-w} L ${length} ${w} L 0 6 Z`} fill={`url(#${id}-beam)`} />
          </g>
        );
      })}
    </g>
  );
};

/**
 * Moon drawn by the app's rules: dark base circle, then the lit part as one
 * shape = a half-disc plus/minus the terminator half-ellipse; the shading
 * gradient and the maria are clipped to that lit shape only.
 * phase: 0 new · 0.25 first quarter · 0.5 full · 0.75 last quarter.
 */
export const Moon: React.FC<{ id: string; cx: number; cy: number; r: number; phase: number; opacity?: number }> = ({ id, cx, cy, r, phase, opacity = 1 }) => {
  const ph = ((phase % 1) + 1) % 1;
  const waxing = ph < 0.5;
  const gibbous = ph > 0.25 && ph < 0.75;
  const tRx = Math.max(0.001, r * Math.abs(Math.cos(TAU * ph)));
  const top = `${cx} ${cy - r}`;
  const bottom = `${cx} ${cy + r}`;
  const lit = waxing
    ? `M ${top} A ${r} ${r} 0 0 1 ${bottom} A ${tRx} ${r} 0 0 ${gibbous ? 1 : 0} ${top} Z`
    : `M ${top} A ${r} ${r} 0 0 0 ${bottom} A ${tRx} ${r} 0 0 ${gibbous ? 0 : 1} ${top} Z`;
  return (
    <g opacity={opacity}>
      <defs>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fdf6e0" stopOpacity="0.55" />
          <stop offset="1" stopColor="#fdf6e0" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-lit`} cx={waxing ? '0.7' : '0.3'} cy="0.35" r="0.8">
          <stop offset="0" stopColor="#fffbea" />
          <stop offset="0.7" stopColor="#ece0bf" />
          <stop offset="1" stopColor="#c9bc9a" />
        </radialGradient>
        <clipPath id={`${id}-clip`}>
          <path d={lit} />
        </clipPath>
      </defs>
      <circle cx={cx} cy={cy} r={r * 2.4} fill={`url(#${id}-glow)`} opacity={0.4 + 0.6 * Math.sin(Math.PI * ph)} />
      <circle cx={cx} cy={cy} r={r} fill="#3a3a4a" />
      <g clipPath={`url(#${id}-clip)`}>
        <rect x={cx - r} y={cy - r} width={2 * r} height={2 * r} fill={`url(#${id}-lit)`} />
        {[0, 1, 2, 3, 4].map(i => (
          <circle key={i} cx={cx + (rand(i + 70) - 0.5) * r * 1.2} cy={cy + (rand(i + 80) - 0.5) * r * 1.2} r={r * (0.1 + rand(i + 90) * 0.12)} fill="#b9ab88" opacity={0.45} />
        ))}
      </g>
    </g>
  );
};

/** A calendar page with no text: a grid of day tiles, moon dots, one glowing "good day". */
export const CalendarMotif: React.FC<{ x: number; y: number; w?: number; highlight?: number }> = ({ x, y, w = 300, highlight = 17 }) => {
  const { p } = useLoop();
  const cols = 7;
  const rows = 5;
  const pad = 22;
  const cell = (w - pad * 2) / cols;
  const h = pad * 2 + 48 + rows * cell;
  const pulse = 0.5 + 0.5 * wave(p, 2);
  return (
    <g filter="url(#shadow)">
      <rect x={x} y={y} width={w} height={h} rx={22} fill={C.cream} />
      <rect x={x} y={y} width={w} height={48} rx={22} fill={C.amber} />
      <rect x={x} y={y + 26} width={w} height={22} fill={C.amber} />
      {[0.28, 0.72].map(u => (
        <g key={u}>
          <rect x={x + w * u - 7} y={y - 16} width={14} height={36} rx={7} fill={C.metal} />
        </g>
      ))}
      {Array.from({ length: rows * cols }, (_, i) => {
        const cx = x + pad + (i % cols) * cell + cell / 2;
        const cy = y + 48 + pad + Math.floor(i / cols) * cell + cell / 2;
        const good = i === highlight;
        const descending = i % 27 >= 13 && i % 27 < 27; // a run of "descending" days
        return (
          <g key={i}>
            <rect
              x={cx - cell * 0.4}
              y={cy - cell * 0.4}
              width={cell * 0.8}
              height={cell * 0.8}
              rx={8}
              fill={good ? C.amber : descending ? '#e3d2b0' : '#efe5cf'}
              opacity={good ? 0.55 + 0.45 * pulse : 1}
            />
            {descending && !good && <circle cx={cx} cy={cy} r={4} fill={C.soil} opacity={0.5} />}
            {good && <circle cx={cx} cy={cy} r={cell * 0.55 * (0.8 + 0.25 * pulse)} fill="none" stroke={C.amberGlow} strokeWidth={4} opacity={0.4 + 0.5 * pulse} />}
          </g>
        );
      })}
    </g>
  );
};
