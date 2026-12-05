import React from 'react';
import { C } from './palette';
import { fract, lerp, rand } from './loop';
import { useLoop } from './loop';

interface DropletsProps {
  /** Where drops leave from. */
  from: { x: number; y: number };
  /** Horizontal fan of the landing points. */
  spread: number;
  /** Ground line where drops land (can vary per drop by ±jitter). */
  groundY: number;
  count?: number;
  /** Times each drop falls per loop (integer → seamless). */
  cycles?: number;
  size?: number;
  color?: string;
  /** Called-out horizontal throw (positive = to the right). */
  throwX?: number;
  /** Vertical spread of the landing points around groundY (px). */
  jitter?: number;
}

const DROP = 'M 0 -1 C 0.45 -0.35 0.62 0.1 0.62 0.32 C 0.62 0.72 0.3 1 0 1 C -0.3 1 -0.62 0.72 -0.62 0.32 C -0.62 0.1 -0.45 -0.35 0 -1 Z';

/** Big, fat drops arcing onto the soil, each ending in a splash ring + dark wet spot. */
export const Droplets: React.FC<DropletsProps> = ({
  from, spread, groundY, count = 14, cycles = 2, size = 22, color = C.water, throwX = 0, jitter = 50,
}) => {
  const { p } = useLoop();
  return (
    <g>
      <defs>
        <radialGradient id="drop" cx="0.35" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="0.3" stopColor={C.waterLight} />
          <stop offset="1" stopColor={color} />
        </radialGradient>
      </defs>
      {Array.from({ length: count }, (_, i) => {
        const t = fract(p * cycles + rand(i));
        const x0 = from.x + (rand(i + 11) - 0.5) * 40;
        const x1 = from.x + throwX + (rand(i + 21) - 0.5) * spread;
        const y1 = groundY + (rand(i + 31) - 0.5) * jitter;
        const s = size * (0.75 + rand(i + 41) * 0.6);
        const FALL = 0.72;
        if (t < FALL) {
          const u = t / FALL;
          const x = lerp(x0, x1, u);
          const y = from.y + (y1 - from.y) * u * u - Math.sin(Math.PI * u) * 60;
          const stretch = 1 + u * 0.5;
          return (
            <g key={i} transform={`translate(${x} ${y}) scale(${s} ${s * stretch})`} opacity={Math.min(1, u * 6)}>
              <path d={DROP} fill="url(#drop)" />
            </g>
          );
        }
        const v = (t - FALL) / (1 - FALL);
        return (
          <g key={i}>
            <ellipse cx={x1} cy={y1} rx={s * (1.2 + v * 1.2)} ry={s * 0.4} fill={C.soilWet} opacity={0.5 * (1 - v)} />
            <ellipse cx={x1} cy={y1} rx={s * (0.8 + v * 2.6)} ry={s * (0.25 + v * 0.7)} fill="none" stroke={C.waterLight} strokeWidth={3} opacity={0.9 * (1 - v)} />
            {[-1, 1].map(side => (
              <circle key={side} cx={x1 + side * s * (0.6 + v * 1.6)} cy={y1 - s * Math.sin(Math.PI * v) * 1.4} r={s * 0.18} fill={C.waterLight} opacity={1 - v} />
            ))}
          </g>
        );
      })}
    </g>
  );
};
