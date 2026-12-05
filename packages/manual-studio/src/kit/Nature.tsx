import React from 'react';
import { C } from './palette';
import { rand, useLoop, wave } from './loop';

/** A raised soil bed with a grassy edge that sways gently. */
export const SoilBed: React.FC<{ id: string; x: number; y: number; w: number; h: number; wet?: number }> = ({ id, x, y, w, h, wet = 0 }) => {
  const { p } = useLoop();
  const tufts = 34;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-soil`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.soilLight} />
          <stop offset="0.35" stopColor={C.soil} />
          <stop offset="1" stopColor={C.soilDeep} />
        </linearGradient>
        <pattern id={`${id}-crumbs`} width="46" height="34" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="9" r="3" fill={C.soilDeep} opacity="0.45" />
          <circle cx="30" cy="20" r="2.2" fill={C.soilLight} opacity="0.5" />
          <circle cx="20" cy="30" r="1.6" fill={C.soilDeep} opacity="0.4" />
        </pattern>
      </defs>
      <path
        d={`M ${x} ${y + 24} Q ${x + w / 2} ${y - 18} ${x + w} ${y + 24} L ${x + w} ${y + h} L ${x} ${y + h} Z`}
        fill={`url(#${id}-soil)`}
        filter="url(#shadow)"
      />
      <path d={`M ${x} ${y + 24} Q ${x + w / 2} ${y - 18} ${x + w} ${y + 24} L ${x + w} ${y + h} L ${x} ${y + h} Z`} fill={`url(#${id}-crumbs)`} />
      {wet > 0 && (
        <path d={`M ${x} ${y + 24} Q ${x + w / 2} ${y - 18} ${x + w} ${y + 24} L ${x + w} ${y + h} L ${x} ${y + h} Z`} fill={C.soilWet} opacity={wet * 0.45} />
      )}
      {/* grass tufts along the front edge */}
      {Array.from({ length: tufts }, (_, i) => {
        const u = (i + 0.5) / tufts;
        const gx = x + w * u + (rand(i) - 0.5) * 12;
        // on the bed's curved top edge (same quadratic as the soil path)
        const gy = (1 - u) * (1 - u) * (y + 24) + 2 * u * (1 - u) * (y - 18) + u * u * (y + 24) + 6;
        const hgt = 26 + rand(i + 3) * 34;
        const sway = wave(p, 1, rand(i + 9)) * 8;
        const col = i % 3 === 0 ? C.leafLight : i % 3 === 1 ? C.leaf : C.moss;
        return (
          <g key={i}>
            <path d={`M ${gx - 6} ${gy} Q ${gx - 4 + sway * 0.5} ${gy - hgt * 0.6} ${gx - 10 + sway} ${gy - hgt}`} stroke={col} strokeWidth={5} strokeLinecap="round" fill="none" />
            <path d={`M ${gx + 2} ${gy} Q ${gx + 4 + sway * 0.6} ${gy - hgt * 0.7} ${gx + 12 + sway} ${gy - hgt * 0.85}`} stroke={col} strokeWidth={4} strokeLinecap="round" fill="none" />
          </g>
        );
      })}
    </g>
  );
};

/** A sprout growing out of the soil. grow: 0 hidden … 1 full. */
export const Sprout: React.FC<{ x: number; y: number; grow: number; scale?: number }> = ({ x, y, grow, scale = 1 }) => {
  const { p } = useLoop();
  const g = Math.max(0, Math.min(1, grow));
  const stem = 150 * g;
  const sway = wave(p, 1) * 5 * g;
  const leaf = Math.max(0, (g - 0.35) / 0.65);
  const topX = x + sway;
  const topY = y - stem;
  return (
    <g transform={`translate(${x} ${y}) scale(${scale}) translate(${-x} ${-y})`}>
      <ellipse cx={x} cy={y + 4} rx={40 * g + 6} ry={9} fill={C.soilDeep} opacity={0.55} />
      <path d={`M ${x} ${y} Q ${x - 8} ${y - stem * 0.5} ${topX} ${topY}`} stroke={C.leaf} strokeWidth={10} strokeLinecap="round" fill="none" />
      {leaf > 0 && (
        <g>
          <path
            d={`M ${topX} ${topY + 10} C ${topX - 40 * leaf} ${topY - 10 * leaf} ${topX - 80 * leaf} ${topY + 10 * leaf} ${topX - 92 * leaf} ${topY - 22 * leaf} C ${topX - 60 * leaf} ${topY - 46 * leaf} ${topX - 18 * leaf} ${topY - 30 * leaf} ${topX} ${topY + 10}`}
            fill={C.leafLight}
          />
          <path
            d={`M ${topX} ${topY + 6} C ${topX + 40 * leaf} ${topY - 14 * leaf} ${topX + 78 * leaf} ${topY + 4 * leaf} ${topX + 94 * leaf} ${topY - 30 * leaf} C ${topX + 58 * leaf} ${topY - 54 * leaf} ${topX + 16 * leaf} ${topY - 36 * leaf} ${topX} ${topY + 6}`}
            fill={C.leaf}
          />
        </g>
      )}
    </g>
  );
};

/** A grassy field over the Scene's ground band, so things sit on grass. */
export const Meadow: React.FC<{ y?: number; id: string }> = ({ y = 796, id }) => {
  const { p } = useLoop();
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-mead`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7f9a4c" />
          <stop offset="1" stopColor="#4c6d2e" />
        </linearGradient>
      </defs>
      {/* follows the Scene ground band's curve, a few px higher so none of it shows */}
      <path d={`M -40 ${y - 4} C 260 ${y - 34} 760 ${y - 14} 1120 ${y - 32} L 1120 1120 L -40 1120 Z`} fill={`url(#${id}-mead)`} />
      {Array.from({ length: 46 }, (_, i) => {
        const gx = rand(i + 3000) * 1080;
        const gy = y + 20 + rand(i + 3010) * 260;
        const hgt = 14 + rand(i + 3020) * 18;
        const sway = wave(p, 1, rand(i + 3030)) * 4;
        return <path key={i} d={`M ${gx} ${gy} q ${sway} ${-hgt * 0.6} ${sway * 1.5 + 4} ${-hgt}`} stroke={i % 2 ? C.leafLight : C.moss} strokeWidth={3.5} strokeLinecap="round" fill="none" opacity={0.7} />;
      })}
    </g>
  );
};

/** Warm floating dust motes / pollen catching the light. */
export const Motes: React.FC<{ count?: number; area?: [number, number, number, number]; color?: string }> = ({ count = 18, area = [0, 0, 1080, 760], color = '#fff2c9' }) => {
  const { p } = useLoop();
  const [ax, ay, aw, ah] = area;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const x = ax + rand(i) * aw + wave(p, 1, rand(i + 1)) * 26;
        const y = ay + rand(i + 2) * ah + wave(p, 2, rand(i + 3)) * 14;
        const o = 0.25 + 0.35 * (0.5 + 0.5 * wave(p, 2, rand(i + 4)));
        return <circle key={i} cx={x} cy={y} r={2 + rand(i + 5) * 3.5} fill={color} opacity={o} />;
      })}
    </g>
  );
};
