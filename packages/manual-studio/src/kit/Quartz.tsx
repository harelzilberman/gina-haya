import React from 'react';
import { C } from './palette';
import { bump, rand, useLoop } from './loop';

// ── Quartz kit (BD 501 and other mineral preparations) ───────────────────────

/** A four-point star sparkle. size = half the span; opacity 0 hides it. */
export const Glint: React.FC<{ x: number; y: number; size: number; opacity?: number; rotate?: number; color?: string }> = ({
  x, y, size, opacity = 1, rotate = 0, color = '#fffbea',
}) => {
  if (size <= 0.2 || opacity <= 0.01) return null;
  const s = size;
  const t = s * 0.16;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} opacity={opacity}>
      <circle r={s * 0.9} fill={C.amberGlow} opacity={0.22} />
      <path d={`M 0 ${-s} L ${t} ${-t} L ${s} 0 L ${t} ${t} L 0 ${s} L ${-t} ${t} L ${-s} 0 L ${-t} ${-t} Z`} fill={color} />
      <circle r={s * 0.14} fill="#ffffff" />
    </g>
  );
};

/**
 * One quartz point: a six-sided prism with a pointed tip, seen from the side.
 * (x, y) = the base centre; h = height, w = width; rotate tilts it.
 */
export const QuartzCrystal: React.FC<{ x: number; y: number; h: number; w: number; rotate?: number }> = ({ x, y, h, w, rotate = 0 }) => {
  const hw = w / 2;
  const body = h * 0.68;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      {/* left face, middle face, right face, then the three tip facets */}
      <path d={`M ${-hw} 0 L ${-hw} ${-body} L ${-hw * 0.25} ${-body - h * 0.05} L ${-hw * 0.25} 0 Z`} fill="#d9dde3" opacity={0.92} />
      <path d={`M ${-hw * 0.25} 0 L ${-hw * 0.25} ${-body - h * 0.05} L ${hw * 0.45} ${-body - h * 0.03} L ${hw * 0.45} 0 Z`} fill="#f7f6f1" opacity={0.95} />
      <path d={`M ${hw * 0.45} 0 L ${hw * 0.45} ${-body - h * 0.03} L ${hw} ${-body} L ${hw} 0 Z`} fill="#b9bfc9" opacity={0.92} />
      <path d={`M ${-hw} ${-body} L 0 ${-h} L ${-hw * 0.25} ${-body - h * 0.05} Z`} fill="#eceef1" />
      <path d={`M ${-hw * 0.25} ${-body - h * 0.05} L 0 ${-h} L ${hw * 0.45} ${-body - h * 0.03} Z`} fill="#ffffff" />
      <path d={`M ${hw * 0.45} ${-body - h * 0.03} L 0 ${-h} L ${hw} ${-body} Z`} fill="#cfd4db" />
      {/* a faint warm reflection along the lit edge */}
      <line x1={-hw * 0.25} y1={-4} x2={-hw * 0.25} y2={-body} stroke={C.amberGlow} strokeWidth={2} opacity={0.5} />
    </g>
  );
};

/**
 * A small earthenware dish heaped with fine quartz powder, a few quartz points
 * beside it, and glints that travel over the powder and the crystal tips.
 * (x, y) = the dish's base centre; w = dish width.
 */
export const QuartzDish: React.FC<{ id: string; x: number; y: number; w?: number }> = ({ id, x, y, w = 220 }) => {
  const { p } = useLoop();
  const hw = w / 2;
  const rimY = y - w * 0.22;
  const ry = w * 0.12;
  const crystals = [
    { dx: hw * 1.05, h: w * 0.62, cw: w * 0.16, r: 10 },
    { dx: hw * 1.32, h: w * 0.42, cw: w * 0.13, r: 28 },
    { dx: hw * 0.82, h: w * 0.34, cw: w * 0.11, r: -22 },
  ];
  // glint spots: tips of the crystals and points on the powder heap
  const spots = [
    ...crystals.map(c => ({
      x: x + c.dx + Math.sin((c.r * Math.PI) / 180) * c.h * 0.95,
      y: y - Math.cos((c.r * Math.PI) / 180) * c.h * 0.95,
    })),
    ...Array.from({ length: 6 }, (_, i) => ({
      x: x + (rand(i + 1300) - 0.5) * hw * 1.1,
      y: rimY - 6 - rand(i + 1310) * w * 0.14,
    })),
  ];
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-clay`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7a4426" />
          <stop offset="0.35" stopColor="#c27a4a" />
          <stop offset="1" stopColor="#6d3c21" />
        </linearGradient>
        <radialGradient id={`${id}-powder`} cx="0.4" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.6" stopColor="#eeece6" />
          <stop offset="1" stopColor="#c9c6bd" />
        </radialGradient>
      </defs>
      <g filter="url(#shadow)">
        {/* dish */}
        <path d={`M ${x - hw} ${rimY} Q ${x - hw * 0.8} ${y} ${x} ${y} Q ${x + hw * 0.8} ${y} ${x + hw} ${rimY} Z`} fill={`url(#${id}-clay)`} />
        <ellipse cx={x} cy={rimY} rx={hw} ry={ry} fill="#5a311b" />
        {/* the powder heap */}
        <path d={`M ${x - hw * 0.86} ${rimY + 2} Q ${x - hw * 0.4} ${rimY - w * 0.22} ${x + hw * 0.05} ${rimY - w * 0.2} Q ${x + hw * 0.5} ${rimY - w * 0.18} ${x + hw * 0.86} ${rimY + 2} Q ${x} ${rimY + ry * 0.9} ${x - hw * 0.86} ${rimY + 2} Z`} fill={`url(#${id}-powder)`} />
        <path d={`M ${x - hw} ${rimY} A ${hw} ${ry} 0 0 0 ${x + hw} ${rimY}`} stroke="#d48c58" strokeWidth={6} fill="none" />
      </g>
      {/* quartz points beside the dish */}
      <g filter="url(#shadow)">
        {crystals.map((c, i) => <QuartzCrystal key={i} x={x + c.dx} y={y} h={c.h} w={c.cw} rotate={c.r} />)}
      </g>
      {/* glints: each spot flashes once per loop, staggered */}
      {spots.map((s, i) => {
        const b = bump(p, (i + 0.5) / spots.length, 0.09);
        return <Glint key={i} x={s.x} y={s.y} size={(i < crystals.length ? 44 : 26) * b} opacity={b} rotate={b * 25} />;
      })}
    </g>
  );
};
