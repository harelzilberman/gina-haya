import React from 'react';
import { C } from './palette';

interface BucketProps {
  id: string;
  cx: number;
  /** y of the rim's centre line */
  top: number;
  width: number;
  height: number;
  /** Fraction of the top width at the bottom. */
  taper?: number;
  /** Drawn inside the rim (e.g. <WaterSurface/>), with the rim's ellipse available via innerRim. */
  children?: (innerRim: { cx: number; cy: number; rx: number; ry: number }) => React.ReactNode;
}

/**
 * A wooden stave bucket with two iron hoops, seen from slightly above.
 * The water (children) is drawn between the back and the front of the rim.
 */
export const Bucket: React.FC<BucketProps> = ({ id, cx, top, width, height, taper = 0.78, children }) => {
  const rx = width / 2;
  const ry = width * 0.2;
  const bw = (width * taper) / 2;
  const bottom = top + height;
  const staves = 11;
  const inner = { cx, cy: top + 4, rx: rx - 16, ry: ry - 8 };

  const body = `M ${cx - rx} ${top} L ${cx - bw} ${bottom} A ${bw} ${ry * taper} 0 0 0 ${cx + bw} ${bottom} L ${cx + rx} ${top} A ${rx} ${ry} 0 0 1 ${cx - rx} ${top} Z`;
  const hoop = (t: number) => {
    const y = top + height * t;
    const hw = rx + (bw - rx) * t;
    const hy = ry * (1 + (taper - 1) * t);
    return `M ${cx - hw} ${y} A ${hw} ${hy} 0 0 0 ${cx + hw} ${y}`;
  };

  return (
    <g filter="url(#shadow)">
      <defs>
        <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={C.woodDark} />
          <stop offset="0.28" stopColor={C.woodLight} />
          <stop offset="0.55" stopColor={C.wood} />
          <stop offset="1" stopColor={C.woodDark} />
        </linearGradient>
        <linearGradient id={`${id}-inside`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b2412" />
          <stop offset="1" stopColor="#6b4526" />
        </linearGradient>
        <linearGradient id={`${id}-iron`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3d3631" />
          <stop offset="0.35" stopColor="#8a7f74" />
          <stop offset="1" stopColor="#3d3631" />
        </linearGradient>
      </defs>

      {/* body */}
      <path d={body} fill={`url(#${id}-wood)`} />
      {Array.from({ length: staves - 1 }, (_, i) => {
        const u = (i + 1) / staves;
        const xt = cx - rx + 2 * rx * u;
        const xb = cx - bw + 2 * bw * u;
        const sag = Math.sin(Math.PI * u);
        return (
          <path
            key={i}
            d={`M ${xt} ${top + ry * sag} L ${xb} ${bottom + ry * taper * sag}`}
            stroke={C.woodDark}
            strokeWidth={2.5}
            opacity={0.45}
          />
        );
      })}
      <path d={hoop(0.22)} stroke={`url(#${id}-iron)`} strokeWidth={16} fill="none" />
      <path d={hoop(0.8)} stroke={`url(#${id}-iron)`} strokeWidth={16} fill="none" />

      {/* rim: inside wall, then contents, then the front lip */}
      <ellipse cx={cx} cy={top} rx={rx} ry={ry} fill={`url(#${id}-inside)`} />
      {children?.(inner)}
      <path d={`M ${cx - rx} ${top} A ${rx} ${ry} 0 0 0 ${cx + rx} ${top}`} stroke={C.woodLight} strokeWidth={10} fill="none" />
      <path d={`M ${cx - rx} ${top} A ${rx} ${ry} 0 0 1 ${cx + rx} ${top}`} stroke={C.woodDark} strokeWidth={8} fill="none" opacity={0.8} />
    </g>
  );
};
