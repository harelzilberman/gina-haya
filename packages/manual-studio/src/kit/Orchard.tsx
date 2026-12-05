import React from 'react';
import { C } from './palette';
import { TAU, lerp, rand, useLoop, wave } from './loop';
import { domeTop } from './Compost';
import { CompostHeap } from './Transplant';

// ── Pasture & orchard kit: cows, a rail fence, a compost barrel, a wooden
//    scoop, crumbly humus and a fruit tree ───────────────────────────────────

/**
 * A grazing cow seen from the side, facing left (flip = facing right), made to
 * read from far away. (x, y) = the ground under the middle of the body.
 * graze: 0 head up … 1 muzzle in the grass. The tail swishes gently.
 */
export const Cow: React.FC<{ x: number; y: number; scale?: number; flip?: boolean; graze?: number; coat?: 0 | 1 | 2; seed?: number }> = ({
  x, y, scale = 1, flip = false, graze = 1, coat = 0, seed = 0,
}) => {
  const { p } = useLoop();
  const [body, patch, dark] = [
    ['#9a5f38', '#f1e4c8', '#6f4126'],
    ['#efe2c6', '#7b4a2c', '#cdbb98'],
    ['#6d452c', '#e9d9b8', '#4c2e1c'],
  ][coat];
  const swish = wave(p, 2, rand(seed + 5100)) * 9;
  const hx = lerp(-84, -86, graze);
  const hy = lerp(-90, -22, graze);
  const ha = lerp(14, -52, graze);
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <ellipse cx={-6} cy={2} rx={78} ry={9} fill="#1c2a0c" opacity={0.28} />
      {/* far legs */}
      {[-30, 40].map(lx => <path key={lx} d={`M ${lx} -34 L ${lx + 3} -2`} stroke={dark} strokeWidth={11} strokeLinecap="round" />)}
      {/* tail */}
      <path d={`M 54 -66 C 72 -58 68 -36 ${66 + swish} -18`} stroke={dark} strokeWidth={5} strokeLinecap="round" fill="none" />
      <ellipse cx={66 + swish} cy={-14} rx={5} ry={9} fill={dark} />
      {/* neck */}
      <path d={`M -42 -70 L ${hx + 8} ${hy - 10} L ${hx + 18} ${hy + 10} L -34 -36 Z`} fill={body} stroke={body} strokeWidth={8} strokeLinejoin="round" />
      {/* body */}
      <path d="M -54 -64 C -40 -84 34 -80 56 -68 C 68 -54 62 -30 46 -26 C 20 -18 -26 -20 -46 -30 C -60 -40 -62 -52 -54 -64 Z" fill={body} />
      <path d="M -20 -76 C 2 -80 16 -68 6 -54 C -4 -42 -26 -50 -28 -62 C -29 -70 -26 -75 -20 -76 Z" fill={patch} />
      <path d="M 28 -50 C 44 -54 58 -42 50 -30 C 40 -22 22 -28 22 -38 C 22 -44 24 -48 28 -50 Z" fill={patch} />
      <ellipse cx={24} cy={-24} rx={13} ry={8} fill="#e0a797" />
      {/* near legs */}
      {[-42, 28].map(lx => (
        <g key={lx}>
          <path d={`M ${lx} -36 L ${lx - 1} -2`} stroke={body} strokeWidth={12} strokeLinecap="round" />
          <path d={`M ${lx - 1} -6 L ${lx - 1} -1`} stroke="#33231a" strokeWidth={12} />
        </g>
      ))}
      {/* head */}
      <g transform={`translate(${hx} ${hy}) rotate(${ha})`}>
        <path d="M 4 -18 q -4 -14 -14 -14" stroke="#e8dcc0" strokeWidth={5} strokeLinecap="round" fill="none" />
        <ellipse cx={16} cy={-12} rx={13} ry={6} fill={dark} transform="rotate(-20 16 -12)" />
        <path d="M 16 -14 C 4 -22 -14 -18 -24 -6 L -34 6 C -34 18 -18 20 -10 12 L 14 6 C 22 0 22 -8 16 -14 Z" fill={body} />
        <ellipse cx={-26} cy={9} rx={11} ry={9} fill="#e6bfa8" />
        <circle cx={-30} cy={9} r={2} fill="#4a2c1c" />
        <circle cx={-6} cy={-7} r={2.8} fill="#22150c" />
      </g>
    </g>
  );
};

/** A weathered post-and-rail fence running from x1 to x2; (y) = foot of the posts at x1, y2 at x2. */
export const RailFence: React.FC<{ x1: number; x2: number; y: number; y2?: number; height?: number; gap?: number }> = ({ x1, x2, y, y2 = y, height = 52, gap = 110 }) => {
  const n = Math.max(1, Math.round((x2 - x1) / gap));
  return (
    <g>
      {[0.8, 0.45].map(h => (
        <path key={h} d={`M ${x1} ${y - height * h} L ${x2} ${y2 - height * h}`} stroke="#a9774a" strokeWidth={7} strokeLinecap="round" />
      ))}
      {Array.from({ length: n + 1 }, (_, i) => {
        const u = i / n;
        const px = lerp(x1, x2, u);
        const py = lerp(y, y2, u);
        return (
          <g key={i}>
            <ellipse cx={px - 8} cy={py + 2} rx={18} ry={4} fill="#1c2a0c" opacity={0.25} />
            <rect x={px - 6} y={py - height} width={12} height={height + 2} rx={4} fill="#8a5a32" />
            <rect x={px - 6} y={py - height} width={4} height={height + 2} rx={2} fill="#c39462" opacity={0.8} />
          </g>
        );
      })}
    </g>
  );
};

/**
 * A small open wooden barrel heaped with dark compost. (x, y) = bottom centre;
 * w = rim width, h = height to the rim. heap: compost above the rim (px).
 */
export const CompostBarrel: React.FC<{ id: string; x: number; y: number; w?: number; h?: number; heap?: number }> = ({ id, x, y, w = 260, h = 250, heap = 55 }) => {
  const rx = w / 2;
  const ry = w * 0.17;
  const top = y - h;
  const belly = rx * 1.17;
  const body = `M ${x - rx} ${top} C ${x - belly} ${top + h * 0.28} ${x - belly} ${y - h * 0.28} ${x - rx} ${y} A ${rx} ${ry * 0.8} 0 0 0 ${x + rx} ${y} C ${x + belly} ${y - h * 0.28} ${x + belly} ${top + h * 0.28} ${x + rx} ${top} A ${rx} ${ry} 0 0 1 ${x - rx} ${top} Z`;
  const half = (t: number) => rx + (belly - rx) * 3 * t * (1 - t);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4a2d16" />
          <stop offset="0.3" stopColor={C.woodLight} />
          <stop offset="0.62" stopColor={C.wood} />
          <stop offset="1" stopColor="#452a15" />
        </linearGradient>
        <linearGradient id={`${id}-iron`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#35302b" />
          <stop offset="0.32" stopColor="#8a7f74" />
          <stop offset="1" stopColor="#35302b" />
        </linearGradient>
      </defs>
      <ellipse cx={x} cy={y + ry * 0.55} rx={belly * 1.08} ry={ry * 0.62} fill="#1c1006" opacity={0.35} filter="url(#soft)" />
      <g filter="url(#shadow)">
        <path d={body} fill={`url(#${id}-wood)`} />
        {Array.from({ length: 8 }, (_, i) => {
          const s = -1 + (2 * (i + 1)) / 9;
          const sag = Math.sqrt(1 - s * s);
          return <path key={i} d={`M ${x + s * rx} ${top + ry * sag} C ${x + s * belly} ${top + h * 0.28 + ry * sag} ${x + s * belly} ${y - h * 0.28 + ry * sag} ${x + s * rx} ${y + ry * 0.8 * sag}`} stroke="#4a2d16" strokeWidth={2.5} opacity={0.5} fill="none" />;
        })}
        {[0.14, 0.36, 0.76].map(t => (
          <path key={t} d={`M ${x - half(t)} ${top + h * t} A ${half(t)} ${ry} 0 0 0 ${x + half(t)} ${top + h * t}`} stroke={`url(#${id}-iron)`} strokeWidth={13} fill="none" />
        ))}
        <ellipse cx={x} cy={top} rx={rx} ry={ry} fill="#3b2412" />
        <CompostHeap rim={{ cx: x, cy: top + 3, rx: rx - 12, ry: ry - 7 }} heap={heap} />
        <path d={`M ${x - rx} ${top} A ${rx} ${ry} 0 0 0 ${x + rx} ${top}`} stroke="#c99560" strokeWidth={11} fill="none" />
      </g>
    </g>
  );
};

/** One irregular soil crumb with a lit top. r = rough radius. */
export const Crumb: React.FC<{ x: number; y: number; r: number; i: number; opacity?: number; rotate?: number }> = ({ x, y, r, i, opacity = 1, rotate = 0 }) => {
  const n = 7;
  const pts = Array.from({ length: n }, (_, k) => {
    const a = (k / n) * TAU + rand(i * 13 + k + 5200) * 0.5;
    const rr = r * (0.72 + 0.5 * rand(i * 17 + k + 5210));
    return [Math.cos(a) * rr, Math.sin(a) * rr * 0.82];
  });
  const d = `M ${pts.map(pt => pt.map(v => v.toFixed(1)).join(' ')).join(' L ')} Z`;
  const fill = ['#3a2514', '#4a301b', '#2a190c', '#563a20'][i % 4];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} opacity={opacity}>
      <path d={d} fill={fill} stroke={fill} strokeWidth={r * 0.25} strokeLinejoin="round" />
      <ellipse cx={r * 0.12} cy={-r * 0.36} rx={r * 0.45} ry={r * 0.24} fill="#a27a4c" opacity={0.55} />
    </g>
  );
};

/** A loose heap of fresh crumbly humus. (x, y) = base centre. */
export const HumusHeap: React.FC<{ x: number; y: number; w: number; h: number; seed?: number; r?: number }> = ({ x, y, w, h, seed = 0, r = 16 }) => {
  const n = Math.round((w * h) / (r * r * 1.1));
  const under = Array.from({ length: 33 }, (_, i) => {
    const t = domeTop(x, y, w, h, i / 32);
    return `${i ? 'L' : 'M'} ${t.x.toFixed(1)} ${(t.y + (i === 0 || i === 32 ? 0 : 6)).toFixed(1)}`;
  }).join(' ');
  const bits = Array.from({ length: n }, (_, i) => {
    const u = 0.03 + 0.94 * rand(i + seed * 91 + 5300);
    const t = domeTop(x, y, w, h, u);
    return { i: i + seed * 31, x: t.x, y: lerp(t.y + 5, y, rand(i + seed * 91 + 5310)), r: r * (0.45 + 0.75 * rand(i + seed * 91 + 5320)) };
  }).sort((a, b) => a.y - b.y);
  const edge = Math.round(w / (r * 1.5));
  return (
    <g>
      <ellipse cx={x} cy={y + 4} rx={w * 0.56} ry={h * 0.13 + 6} fill="#1c1006" opacity={0.35} filter="url(#soft)" />
      <path d={`${under} Z`} fill="#2b1b0d" />
      {Array.from({ length: edge }, (_, i) => {
        const t = domeTop(x, y, w, h, (i + 0.5) / edge);
        return <Crumb key={`e${i}`} x={t.x} y={t.y + 5} r={r * (0.5 + 0.45 * rand(i + seed + 5330))} i={i + seed + 700} />;
      })}
      {bits.map(b => <Crumb key={b.i} x={b.x} y={b.y} r={b.r} i={b.i} />)}
      {/* little roots, straw fibres and light flecks in the humus */}
      {Array.from({ length: Math.round(w / 40) }, (_, i) => {
        const u = 0.15 + 0.7 * rand(i + seed + 5340);
        const t = domeTop(x, y, w, h, u);
        const fy = lerp(t.y + 14, y - 8, rand(i + seed + 5350));
        return <path key={`f${i}`} d={`M ${t.x} ${fy} q ${10} ${-7 + 14 * rand(i + 5360)} ${22} ${-3}`} stroke="#c9a45c" strokeWidth={2.5} strokeLinecap="round" fill="none" opacity={0.65} />;
      })}
    </g>
  );
};

/** The front lip of a WoodScoop in world coordinates (for things that pour out of it). */
export function scoopLip(x: number, y: number, rotate: number, scale = 1) {
  const a = (rotate * Math.PI) / 180;
  const lx = -96;
  const ly = -6;
  return { x: x + (lx * Math.cos(a) - ly * Math.sin(a)) * scale, y: y + (lx * Math.sin(a) + ly * Math.cos(a)) * scale };
}

/**
 * A hand-carved wooden scoop heaped with dark compost: the mouth faces left,
 * the handle runs up to the right. (x, y) = the middle of the bowl's rim.
 * rotate: negative tips the mouth down. load: 0 empty … 1 heaped.
 */
export const WoodScoop: React.FC<{ id: string; x: number; y: number; rotate?: number; scale?: number; load?: number }> = ({ id, x, y, rotate = 0, scale = 1, load = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
    <defs>
      <linearGradient id={`${id}-scoop`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#c99560" />
        <stop offset="0.55" stopColor={C.wood} />
        <stop offset="1" stopColor={C.woodDark} />
      </linearGradient>
    </defs>
    <g filter="url(#shadow)">
      {/* handle */}
      <path d="M 74 6 C 130 -2 170 -34 246 -62" stroke={C.woodLight} strokeWidth={25} strokeLinecap="round" fill="none" />
      <path d="M 78 13 C 134 6 176 -26 244 -54" stroke={C.woodDark} strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.45} />
      <path d="M 176 -34 L 198 -43" stroke={C.amber} strokeWidth={29} />
      {/* inside of the bowl */}
      <path d="M -100 -4 C -50 -30 50 -32 84 -10 L 76 10 L -92 8 Z" fill="#4a2d16" />
      {/* heaped compost */}
      {load > 0.02 && (
        <g transform={`translate(0 ${(1 - load) * 8}) translate(-8 2) scale(${0.55 + 0.45 * load} ${load}) translate(8 -2)`}>
          <HumusHeap x={-8} y={4} w={166} h={78} seed={3} r={11} />
        </g>
      )}
      {/* bowl front */}
      <path d="M -102 -6 C -60 6 40 6 86 -12 C 90 30 56 62 -6 62 C -62 60 -94 30 -102 -6 Z" fill={`url(#${id}-scoop)`} />
      <path d="M -102 -6 C -60 6 40 6 86 -12" stroke="#dcae78" strokeWidth={8} strokeLinecap="round" fill="none" />
      <path d="M -70 28 C -40 42 20 44 56 28" stroke={C.woodDark} strokeWidth={3} fill="none" opacity={0.45} />
      <path d="M -78 12 C -66 30 -48 40 -30 46" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.18} />
    </g>
  </g>
);

/**
 * A fruit tree in leaf: flared trunk, a few limbs and a round canopy hung with
 * warm-red fruit. (x, groundY) = trunk base; the canopy sways gently.
 */
export const FruitTree: React.FC<{ id: string; x: number; groundY: number; height?: number; width?: number; fruits?: number }> = ({
  id, x, groundY, height = 720, width = 700, fruits = 13,
}) => {
  const { p } = useLoop();
  const top = groundY - height;
  const cy = top + height * 0.31;
  const ry = height * 0.27;
  const rx = width / 2;
  const sway = wave(p, 1) * 5;
  const puffs = Array.from({ length: 34 }, (_, i) => {
    const ring = i < 20;
    const a = ring ? (i / 20) * TAU : (i / 14) * TAU + 0.4;
    const f = ring ? 0.76 : 0.38;
    return {
      x: x + Math.cos(a) * rx * f + (rand(i + 5400) - 0.5) * 46,
      y: cy + Math.sin(a) * ry * f + (rand(i + 5410) - 0.5) * 40,
      r: width * (0.105 + 0.035 * rand(i + 5420)),
      s: wave(p, 1, rand(i + 5430) * 0.35) * 4,
    };
  }).sort((a, b) => a.y - b.y);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-trunk`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#543318" />
          <stop offset="0.65" stopColor="#8a5a32" />
          <stop offset="1" stopColor="#6a4322" />
        </linearGradient>
        <radialGradient id={`${id}-fruit`} cx="0.62" cy="0.34" r="0.75">
          <stop offset="0" stopColor="#ffc46a" />
          <stop offset="0.45" stopColor="#e0622f" />
          <stop offset="1" stopColor="#9c2f1d" />
        </radialGradient>
      </defs>
      {/* dark inner leaves behind the limbs */}
      <ellipse cx={x + sway * 0.5} cy={cy} rx={rx * 0.82} ry={ry * 0.82} fill="#2c5226" />
      {puffs.map((c, i) => <circle key={`d${i}`} cx={c.x + c.s} cy={c.y + 20} r={c.r} fill={i % 2 ? '#2c5226' : '#24461f'} />)}
      {/* trunk, root flare and limbs */}
      <g filter="url(#shadow)">
        <path d={`M ${x - 92} ${groundY + 14} C ${x - 46} ${groundY - 8} ${x - 40} ${groundY - 60} ${x - 34} ${groundY - height * 0.22} L ${x - 30} ${groundY - height * 0.36} L ${x + 32} ${groundY - height * 0.36} L ${x + 36} ${groundY - height * 0.2} C ${x + 42} ${groundY - 60} ${x + 52} ${groundY - 8} ${x + 96} ${groundY + 14} C ${x + 40} ${groundY + 6} ${x + 20} ${groundY + 24} ${x - 6} ${groundY + 10} C ${x - 30} ${groundY + 24} ${x - 54} ${groundY + 6} ${x - 92} ${groundY + 14} Z`} fill={`url(#${id}-trunk)`} />
        <path d={`M ${x - 12} ${groundY - height * 0.32} C ${x - 40} ${groundY - height * 0.46} ${x - rx * 0.36} ${cy + ry * 0.5} ${x - rx * 0.58} ${cy + ry * 0.24}`} stroke="#6a4322" strokeWidth={30} strokeLinecap="round" fill="none" />
        <path d={`M ${x + 10} ${groundY - height * 0.32} C ${x + 30} ${groundY - height * 0.48} ${x + rx * 0.3} ${cy + ry * 0.4} ${x + rx * 0.56} ${cy + ry * 0.1}`} stroke="#7a5030" strokeWidth={28} strokeLinecap="round" fill="none" />
        <path d={`M ${x} ${groundY - height * 0.34} C ${x - 6} ${groundY - height * 0.5} ${x + 14} ${cy + ry * 0.1} ${x - 4} ${cy - ry * 0.35}`} stroke="#74492a" strokeWidth={24} strokeLinecap="round" fill="none" />
        {[-14, 4, 20].map((dx, i) => (
          <path key={dx} d={`M ${x + dx} ${groundY - 10 - i * 8} C ${x + dx * 0.7} ${groundY - 80} ${x + dx + 8} ${groundY - 130} ${x + dx * 0.8} ${groundY - height * 0.3}`} stroke="#3f2611" strokeWidth={4} strokeLinecap="round" fill="none" opacity={0.45} />
        ))}
      </g>
      {/* leafy canopy: upper puffs only, so the limbs show underneath */}
      {puffs.filter(c => c.y < cy + ry * 0.45).map((c, i) => (
        <g key={`m${i}`}>
          <circle cx={c.x + c.s * 1.3} cy={c.y - 6} r={c.r * 0.86} fill={['#4f8a3c', '#437a35', '#3d6f31'][i % 3]} />
          <circle cx={c.x + c.s * 1.3 + c.r * 0.2} cy={c.y - c.r * 0.34} r={c.r * 0.46} fill="#86b955" opacity={0.2} />
        </g>
      ))}
      {/* leaf specks around and across the canopy */}
      {Array.from({ length: 420 }, (_, i) => {
        const a = rand(i + 5440) * TAU;
        const f = i < 110 ? 0.9 + 0.17 * rand(i + 5450) : Math.sqrt(rand(i + 5450)) * 0.94;
        const lx = x + Math.cos(a) * rx * f + wave(p, 1, rand(i + 5460) * 0.4) * 6;
        const ly = cy + Math.sin(a) * ry * f;
        return <ellipse key={`l${i}`} cx={lx} cy={ly} rx={13} ry={6.5} transform={`rotate(${rand(i + 5470) * 180 + wave(p, 1, rand(i + 5480)) * 6} ${lx} ${ly})`} fill={(ly < cy - ry * 0.1 ? ['#5d9a42', '#79b04c', '#8dbf5a', '#447c35'] : ['#4f8a3c', '#5f9a42', '#35622b', '#2f5a2a'])[i % 4]} />;
      })}
      {Array.from({ length: fruits }, (_, i) => {
        // golden-angle scatter, weighted toward the lower half of the canopy
        const a = i * 2.39996 + 0.7;
        const f = 0.9 * Math.sqrt((i + 0.6) / fruits);
        const fx = x + Math.cos(a) * rx * f + wave(p, 1, rand(i + 5490) * 0.3) * 5;
        const fy = cy + Math.sin(a) * ry * f * 0.92 + 14;
        const r = 21 + 5 * rand(i + 5500);
        return (
          <g key={`a${i}`}>
            <circle cx={fx - 3} cy={fy + 5} r={r} fill="#1c3016" opacity={0.45} />
            <path d={`M ${fx} ${fy - r * 0.8} q 2 -10 8 -14`} stroke="#4a2d16" strokeWidth={3.5} strokeLinecap="round" fill="none" />
            <circle cx={fx} cy={fy} r={r} fill={`url(#${id}-fruit)`} />
            <ellipse cx={fx + r * 0.32} cy={fy - r * 0.42} rx={r * 0.26} ry={r * 0.16} fill="#fff0d0" opacity={0.75} />
            <ellipse cx={fx - r * 0.45} cy={fy - r * 1.02} rx={12} ry={5.5} transform={`rotate(24 ${fx - r * 0.45} ${fy - r * 1.02})`} fill="#8dbf5a" />
          </g>
        );
      })}
    </g>
  );
};

/**
 * Moist garden soil seen close: a dark damp surface from y to the bottom of the
 * frame, with crumbs that grow toward the viewer, glossy wet patches that catch
 * the sky, and a soft crumb shadow thrown away from a sun on the right.
 * low: 0 … 1 how low the sun is (longer shadows, warmer sheen).
 */
export const MoistSoil: React.FC<{ id: string; y: number; low?: number; sunX?: number }> = ({ id, y, low = 0.5, sunX = 760 }) => {
  const edge = `M -40 ${y + 14} C 260 ${y - 18} 760 ${y + 4} 1120 ${y - 20}`;
  const crumbs = Array.from({ length: 150 }, (_, i) => {
    const v = Math.pow(rand(i + 5600), 0.9);
    return { i, x: rand(i + 5610) * 1140 - 30, y: y + 26 + v * (1080 - y - 26), r: 3.5 + v * v * 20 * (0.5 + rand(i + 5620)) };
  }).sort((a, b) => a.y - b.y);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-wet`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#6a4526" />
          <stop offset="0.35" stopColor="#45290f" />
          <stop offset="1" stopColor="#241407" />
        </linearGradient>
        <radialGradient id={`${id}-sheen`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffd592" stopOpacity="0.9" />
          <stop offset="0.45" stopColor="#f3a93a" stopOpacity="0.32" />
          <stop offset="1" stopColor="#f3a93a" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-clip`}><path d={`${edge} L 1120 1120 L -40 1120 Z`} /></clipPath>
      </defs>
      <path d={`${edge} L 1120 1120 L -40 1120 Z`} fill={`url(#${id}-wet)`} />
      <g clipPath={`url(#${id}-clip)`}>
        {/* furrows */}
        {[0.17, 0.42, 0.74].map((v, i) => {
          const fy = y + v * (1080 - y);
          return <path key={v} d={`M -40 ${fy + 12} C 280 ${fy - 14 - i * 4} 720 ${fy + 16 + i * 4} 1120 ${fy - 14}`} stroke="#170c04" strokeWidth={10 + i * 8} opacity={0.4} fill="none" filter="url(#soft)" />;
        })}
        {/* glossy wet patches mirroring the sky */}
        {Array.from({ length: 11 }, (_, i) => {
          const v = rand(i + 5630);
          const px = 80 + rand(i + 5640) * 920;
          const py = y + 40 + v * (1040 - y - 60);
          const rr = 40 + v * 90;
          return (
            <g key={`w${i}`}>
              <ellipse cx={px} cy={py} rx={rr} ry={rr * 0.17} fill="#140a03" opacity={0.55} filter="url(#soft)" />
              <path d={`M ${px - rr * 0.5} ${py + rr * 0.02} C ${px - rr * 0.2} ${py - rr * 0.1} ${px + rr * 0.15} ${py - rr * 0.02} ${px + rr * 0.35} ${py - rr * 0.07} C ${px + rr * 0.7} ${py - rr * 0.06} ${px + rr * 0.75} ${py + rr * 0.07} ${px + rr * 0.38} ${py + rr * 0.08} C ${px + rr * 0.1} ${py + rr * 0.13} ${px - rr * 0.35} ${py + rr * 0.1} ${px - rr * 0.5} ${py + rr * 0.02} Z`} fill="#e9b876" opacity={0.34} filter="url(#soft)" />
              <ellipse cx={px + rr * 0.3} cy={py} rx={3 + v * 5} ry={1.5 + v * 1.5} fill="#fff4da" opacity={0.7} />
            </g>
          );
        })}
      </g>
      {crumbs.map(c => (
        <g key={c.i}>
          <ellipse cx={c.x - c.r * (0.7 + 1.4 * low)} cy={c.y + c.r * 0.45} rx={c.r * (0.9 + 1.3 * low)} ry={c.r * 0.38} fill="#120902" opacity={0.5} />
          <Crumb x={c.x} y={c.y} r={c.r} i={c.i} />
          <ellipse cx={c.x + c.r * 0.5} cy={c.y - c.r * 0.22} rx={c.r * 0.28} ry={c.r * 0.2} fill="#ffc979" opacity={0.3 + 0.35 * low} />
        </g>
      ))}
      {/* the sun's long reflection on the damp ground */}
      <g clipPath={`url(#${id}-clip)`} style={{ mixBlendMode: 'screen' }}>
        <ellipse cx={sunX} cy={y + 130} rx={230 + 90 * low} ry={250} fill={`url(#${id}-sheen)`} opacity={0.35 + 0.3 * low} />
        <rect x={-40} y={y - 30} width={1160} height={500} fill="#f3a93a" opacity={0.05 + 0.1 * low} />
      </g>
    </g>
  );
};
