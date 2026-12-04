import React from 'react';
import { C } from './palette';
import { TAU, fract, rand, useLoop } from './loop';

interface WaterSurfaceProps {
  id: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Vortex strength, signed: + clockwise, − counter-clockwise, 0 calm. */
  spin?: number;
  /** Accumulated rotation of the spiral (radians). */
  angle?: number;
  /** 0 calm … 1 full chaos (direction change). */
  chaos?: number;
  /** Ripple rings per loop (integer keeps the loop seamless). */
  rippleCycles?: number;
  /** Visibility of the vortex arms (1 default; lower for still, unstirred water). */
  arms?: number;
}

/**
 * Bucket water seen from above at an angle: a log-spiral vortex whose arms
 * wind tighter as it deepens, a dark crater in the middle, outward surface
 * ripples, and churning flecks when the vortex breaks into chaos.
 */
export const WaterSurface: React.FC<WaterSurfaceProps> = ({
  id, cx, cy, rx, ry, spin = 0, angle = 0, chaos = 0, rippleCycles = 2, arms: armsVis = 1,
}) => {
  const { p } = useLoop();
  const s = Math.abs(spin);
  const dir = spin >= 0 ? 1 : -1;
  const k = ry / rx;
  const arms = 6;
  const twist = 0.35 + 1.5 * s;
  const N = 56;

  const armPaths: string[] = [];
  for (let a = 0; a < arms; a++) {
    const off = (a / arms) * TAU;
    let d = '';
    for (let j = 0; j <= N; j++) {
      const u = j / N;
      const jitter = chaos * (0.7 * Math.sin(u * 9 + a * 1.7 + TAU * 3 * p) + 0.35 * Math.sin(u * 23 - a + TAU * 5 * p));
      const theta = angle + off + dir * twist * (1 - u) * Math.PI + jitter;
      const r = rx * (0.06 + 0.9 * u) * (1 + chaos * 0.05 * Math.sin(u * 17 + a + TAU * 4 * p));
      // the crater pulls the inner part of each arm down (perspective)
      const dip = (1 - u) * (1 - u) * s * ry * 0.35;
      const x = cx + r * Math.cos(theta);
      const y = cy + r * Math.sin(theta) * k + dip;
      d += `${j === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)} `;
    }
    armPaths.push(d);
  }

  const flecks = Array.from({ length: 26 }, (_, i) => {
    const r0 = rand(i) * 0.85 + 0.1;
    const th = rand(i + 50) * TAU + TAU * (i % 2 ? 2 : -2) * p;
    const life = Math.sin(TAU * (2 * p + rand(i + 90)));
    return {
      x: cx + rx * r0 * Math.cos(th),
      y: cy + ry * r0 * Math.sin(th),
      o: Math.max(0, life) * chaos,
      w: 10 + rand(i + 7) * 18,
    };
  });

  return (
    <g>
      <defs>
        <clipPath id={`${id}-clip`}>
          <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
        </clipPath>
        <radialGradient id={`${id}-body`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={C.waterDeep} />
          <stop offset={0.55 - 0.2 * s} stopColor={C.water} />
          <stop offset="1" stopColor={C.waterLight} />
        </radialGradient>
        <radialGradient id={`${id}-crater`} cx="0.5" cy="0.45" r="0.5">
          <stop offset="0" stopColor="#0b2536" stopOpacity="0.95" />
          <stop offset="0.6" stopColor={C.waterDeep} stopOpacity="0.6" />
          <stop offset="1" stopColor={C.waterDeep} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id}-body)`} />

        {/* ripples travelling outward */}
        {[0, 1, 2].map(i => {
          const t = fract(p * rippleCycles + i / 3);
          return (
            <ellipse
              key={i}
              cx={cx}
              cy={cy}
              rx={rx * (0.15 + 0.95 * t)}
              ry={ry * (0.15 + 0.95 * t)}
              fill="none"
              stroke={C.foam}
              strokeWidth={3}
              opacity={(1 - t) * 0.35 * (1 - s * 0.6)}
            />
          );
        })}

        {/* vortex arms */}
        {armPaths.map((d, i) => (
          <g key={i} opacity={armsVis * (0.25 + 0.55 * s * (1 - chaos * 0.6))}>
            <path d={d} fill="none" stroke={C.waterLight} strokeWidth={14} strokeLinecap="round" opacity={0.35} />
            <path d={d} fill="none" stroke={C.foam} strokeWidth={4} strokeLinecap="round" opacity={0.8} />
          </g>
        ))}

        {/* crater */}
        <ellipse
          cx={cx}
          cy={cy + s * ry * 0.18}
          rx={rx * (0.05 + 0.32 * s)}
          ry={ry * (0.05 + 0.42 * s)}
          fill={`url(#${id}-crater)`}
        />

        {/* chaos flecks */}
        {flecks.map((f, i) => (
          <ellipse key={i} cx={f.x} cy={f.y} rx={f.w} ry={f.w * 0.35} fill={C.foam} opacity={f.o * 0.75} />
        ))}

        {/* sky sheen */}
        <ellipse cx={cx - rx * 0.3} cy={cy - ry * 0.45} rx={rx * 0.55} ry={ry * 0.35} fill={`url(#${id}-sheen)`} opacity={0.5} />
      </g>
    </g>
  );
};
