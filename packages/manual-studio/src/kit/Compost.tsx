import React from 'react';
import { C } from './palette';
import { TAU, fract, lerp, rand, useLoop, wave } from './loop';

// ── Compost kit: material heaps, a fresh pile, its cross-section, prep bundles,
//    a balance scale, scoops, a thermometer, steam and a shade tree ──────────

const STRAW = ['#e8cd7a', '#d9b45a', '#f0dc98', '#c99d45'];
const DRY = ['#b07a3a', '#c8904a', '#8f5f2c', '#d6a660', '#a36a34'];
const GREEN = [C.leaf, C.leafLight, C.moss, '#6fa646', C.leafDeep];
export type Material = 'green' | 'brown' | 'soil';

/** Top of a rounded dome (a heap or pile) of base width w and height h at u (0..1 across). */
export function domeTop(x: number, y: number, w: number, h: number, u: number) {
  const s = 2 * u - 1;
  return { x: x + (u - 0.5) * w, y: y - h * Math.pow(Math.max(0, 1 - s * s), 0.78) };
}

/** Closed outline path of a dome with a gently irregular top. (x, y) = base centre. */
export function domePath(x: number, y: number, w: number, h: number, seed = 0, rough = 0.03) {
  const pts: string[] = [];
  const n = 48;
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const t = domeTop(x, y, w, h, u);
    const r = i === 0 || i === n ? 0 : (rand(i + seed * 50 + 2000) - 0.5) * h * rough;
    pts.push(`${i ? 'L' : 'M'} ${t.x.toFixed(1)} ${(t.y + r).toFixed(1)}`);
  }
  return `${pts.join(' ')} Z`;
}

/** Vertical shading gradient (clear at the top → darker at the base) for heaps and piles. */
const HeapShadeDef: React.FC = () => (
  <linearGradient id="heapShade" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stopColor="#1c1006" stopOpacity="0" />
    <stop offset="0.45" stopColor="#1c1006" stopOpacity="0.04" />
    <stop offset="1" stopColor="#1c1006" stopOpacity="0.32" />
  </linearGradient>
);

/** One little bit of material (a blade, a leaf, a straw, a twig) at (x, y). */
export const MaterialBit: React.FC<{ kind: Material; x: number; y: number; i: number; scale?: number; rot?: number; leaf?: boolean }> = ({ kind, x, y, i, scale = 1, rot, leaf = false }) => {
  const a = rot ?? (rand(i + 2100) - 0.5) * 140;
  const k = leaf ? 0.7 : rand(i + 2110);
  if (kind === 'soil') {
    return <circle cx={x} cy={y} r={(2 + rand(i + 2120) * 4) * scale} fill={i % 3 ? '#2a1a0c' : '#5a3d20'} opacity={0.85} />;
  }
  if (kind === 'green') {
    const col = GREEN[i % GREEN.length];
    if (k < 0.55) {
      // a grass clipping
      const l = (22 + rand(i + 2130) * 22) * scale;
      return <path d={`M 0 0 q ${l * 0.4} ${-l * 0.25} ${l} ${-l * 0.08}`} transform={`translate(${x} ${y}) rotate(${a})`} stroke={col} strokeWidth={4.5 * scale} strokeLinecap="round" fill="none" />;
    }
    // a soft leaf
    const l = (16 + rand(i + 2140) * 14) * scale;
    return (
      <g transform={`translate(${x} ${y}) rotate(${a})`}>
        <path d={`M ${-l} 0 Q 0 ${-l * 0.6} ${l} 0 Q 0 ${l * 0.6} ${-l} 0 Z`} fill={col} />
        <path d={`M ${-l * 0.8} 0 L ${l * 0.8} 0`} stroke={C.leafDeep} strokeWidth={1.5} opacity={0.5} />
      </g>
    );
  }
  // brown: straw, a dry leaf, or a twig
  if (k < 0.5) {
    const l = (28 + rand(i + 2150) * 30) * scale;
    return <line x1={x - l / 2} y1={y} x2={x + l / 2} y2={y} transform={`rotate(${a * 0.5} ${x} ${y})`} stroke={STRAW[i % STRAW.length]} strokeWidth={4.5 * scale} strokeLinecap="round" />;
  }
  if (k < 0.85) {
    const l = (14 + rand(i + 2160) * 12) * scale;
    const col = DRY[i % DRY.length];
    return (
      <g transform={`translate(${x} ${y}) rotate(${a})`}>
        <path d={`M ${-l} 0 C ${-l * 0.4} ${-l * 0.8} ${l * 0.5} ${-l * 0.6} ${l} 0 C ${l * 0.4} ${l * 0.5} ${-l * 0.5} ${l * 0.6} ${-l} 0 Z`} fill={col} />
        <path d={`M ${-l * 0.9} 0 L ${l * 0.9} 0`} stroke="#6b4420" strokeWidth={1.5} opacity={0.6} />
      </g>
    );
  }
  const l = (30 + rand(i + 2170) * 26) * scale;
  return (
    <g transform={`translate(${x} ${y}) rotate(${a * 0.6})`}>
      <path d={`M ${-l / 2} 0 L ${l / 2} 0 M ${l * 0.1} 0 L ${l * 0.3} ${-l * 0.2}`} stroke="#6b4420" strokeWidth={4 * scale} strokeLinecap="round" fill="none" />
    </g>
  );
};

/**
 * A heap of green (fresh clippings, leaves) or brown (straw, dry leaves, twigs)
 * material. (x, y) = base centre.
 */
export const MaterialHeap: React.FC<{ id: string; x: number; y: number; w: number; h: number; kind: 'green' | 'brown'; seed?: number }> = ({
  id, x, y, w, h, kind, seed = 0,
}) => {
  const outline = domePath(x, y, w, h, seed + (kind === 'green' ? 3 : 7), 0.05);
  const base = kind === 'green' ? ['#7fb350', '#4f8a3c', '#2f5a2a'] : ['#e0bd6c', '#b8873f', '#7a5228'];
  const n = Math.round((w * h) / 520);
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-mh`} cx="0.42" cy="0.25" r="0.85">
          <stop offset="0" stopColor={base[0]} />
          <stop offset="0.55" stopColor={base[1]} />
          <stop offset="1" stopColor={base[2]} />
        </radialGradient>
        <clipPath id={`${id}-mclip`}><path d={outline} /></clipPath>
        <HeapShadeDef />
      </defs>
      <ellipse cx={x} cy={y + 4} rx={w * 0.55} ry={18} fill="#1c1006" opacity={0.3} filter="url(#soft)" />
      <path d={outline} fill={`url(#${id}-mh)`} filter="url(#shadow)" />
      <g clipPath={`url(#${id}-mclip)`}>
        {Array.from({ length: n }, (_, i) => {
          const u = 0.04 + 0.92 * rand(i + seed * 97 + 2200);
          const top = domeTop(x, y, w, h, u);
          const v = Math.pow(rand(i + seed * 97 + 2210), 0.8);
          return <MaterialBit key={i} kind={kind} x={top.x} y={lerp(top.y + 6, y, v)} i={i + seed * 31} />;
        })}
        {/* soft shading toward the base so the heap has volume */}
        <rect x={x - w / 2} y={y - h} width={w} height={h} fill="url(#heapShade)" />
      </g>
      {/* a few bits sticking out of the top edge */}
      {Array.from({ length: Math.round(w / 34) }, (_, i) => {
        const u = 0.08 + 0.84 * rand(i + seed * 53 + 2230);
        const top = domeTop(x, y, w, h, u);
        return <MaterialBit key={`e${i}`} kind={kind} x={top.x} y={top.y + 4} i={i + seed * 17 + 400} rot={(u - 0.5) * 70 + (rand(i + 2240) - 0.5) * 40} />;
      })}
    </g>
  );
};

/** A little cloth-wrapped prep bundle tied at the top. kind 0..5 picks the cloth tint. (x, y) = bottom. */
export const PrepBundle: React.FC<{ x: number; y: number; r?: number; kind?: number; rotate?: number; opacity?: number }> = ({ x, y, r = 22, kind = 0, rotate = 0, opacity = 1 }) => {
  const tints = [['#efe2c2', '#c9b48a'], ['#c99d6a', '#9c7444'], ['#b8c48e', '#8a9a62'], ['#e6c98a', '#b99653'], ['#d8b9a0', '#a8836a'], ['#c6c0a8', '#948c72']];
  const [fill, dark] = tints[kind % tints.length];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} opacity={opacity}>
      <ellipse cx={0} cy={-r * 0.85} rx={r} ry={r * 0.9} fill={fill} stroke={dark} strokeWidth={2} />
      <path d={`M ${-r * 0.5} ${-r * 0.4} Q 0 ${-r * 0.1} ${r * 0.55} ${-r * 0.5}`} stroke={dark} strokeWidth={2} fill="none" opacity={0.6} />
      {/* gathered neck + twine */}
      <path d={`M ${-r * 0.32} ${-r * 1.62} L ${-r * 0.5} ${-r * 2.15} L ${-r * 0.1} ${-r * 1.95} L ${r * 0.12} ${-r * 2.25} L ${r * 0.48} ${-r * 2.05} L ${r * 0.32} ${-r * 1.62} Z`} fill={fill} stroke={dark} strokeWidth={2} strokeLinejoin="round" />
      <rect x={-r * 0.42} y={-r * 1.72} width={r * 0.84} height={r * 0.2} rx={r * 0.1} fill={C.amber} />
      <ellipse cx={-r * 0.35} cy={-r * 1.1} rx={r * 0.25} ry={r * 0.16} fill="#ffffff" opacity={0.35} />
    </g>
  );
};

/** A small open wooden box holding five prep bundles. (x, y) = bottom centre of the front. */
export const PrepBox: React.FC<{ x: number; y: number; w?: number; glow?: number }> = ({ x, y, w = 240, glow = 0 }) => {
  const h = w * 0.42;
  const d = w * 0.22;
  const l = x - w / 2;
  return (
    <g filter="url(#shadow)">
      {/* open lid leaning back (thin, lighter, with its inner face showing) */}
      <path d={`M ${l + d * 0.5} ${y - h - d * 0.6} L ${l + w + d * 0.5} ${y - h - d * 0.6} L ${l + w + d * 1.3} ${y - h - d * 0.6 - h * 0.55} L ${l + d * 1.3} ${y - h - d * 0.6 - h * 0.55} Z`} fill="#a8733f" />
      <path d={`M ${l + d * 1.3} ${y - h - d * 0.6 - h * 0.55} L ${l + w + d * 1.3} ${y - h - d * 0.6 - h * 0.55}`} stroke={C.woodLight} strokeWidth={6} strokeLinecap="round" />
      <path d={`M ${l + d * 0.5} ${y - h - d * 0.6} L ${l + w + d * 0.5} ${y - h - d * 0.6} L ${l + w} ${y - h} L ${l} ${y - h} Z`} fill="#3a2614" />
      {glow > 0 && <ellipse cx={x + d * 0.3} cy={y - h - d * 0.2} rx={w * 0.55} ry={h * 0.7} fill={C.amberGlow} opacity={0.35 * glow} filter="url(#softer)" />}
      {/* bundles nestled inside (back row, then front row), heads above the rim */}
      {[1, 3, 0, 2, 4].map(i => {
        const back = i % 2 === 1;
        const bx = l + w * (0.15 + 0.175 * i) + (back ? d * 0.3 : 0);
        const by = y - h + (back ? 4 - d * 0.3 : 16);
        return <PrepBundle key={i} x={bx} y={by} r={w * 0.1} kind={i} rotate={(i - 2) * 5} />;
      })}
      {/* front + side */}
      <path d={`M ${l + w} ${y - h} L ${l + w + d * 0.5} ${y - h - d * 0.6} L ${l + w + d * 0.5} ${y - d * 0.6} L ${l + w} ${y} Z`} fill={C.woodDark} />
      <rect x={l} y={y - h} width={w} height={h} rx={4} fill={C.woodLight} />
      <path d={`M ${l} ${y - h * 0.5} L ${l + w} ${y - h * 0.5}`} stroke={C.woodDark} strokeWidth={3} opacity={0.35} />
      <rect x={l} y={y - h} width={w} height={8} rx={3} fill="#c99560" />
      <circle cx={x} cy={y - h * 0.5} r={7} fill={C.amber} />
    </g>
  );
};

/** A scoop (small pail with a handle) heaped with green or brown material. (x, y) = bottom centre. */
export const Scoop: React.FC<{ x: number; y: number; w?: number; kind: 'green' | 'brown'; seed?: number; rotate?: number; opacity?: number }> = ({
  x, y, w = 90, kind, seed = 0, rotate = 0, opacity = 1,
}) => {
  const h = w * 0.8;
  const heap = w * 0.38;
  const fill = kind === 'green' ? ['#5f9a42', '#86bd58'] : ['#c99d52', '#e3c47a'];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} opacity={opacity}>
      {/* handle behind */}
      <path d={`M ${-w * 0.5} ${-h * 0.95} C ${-w * 0.5} ${-h * 1.75} ${w * 0.5} ${-h * 1.75} ${w * 0.5} ${-h * 0.95}`} stroke="#5d6469" strokeWidth={5} fill="none" />
      {/* heaped material */}
      <path d={`M ${-w * 0.5} ${-h} Q ${-w * 0.35} ${-h - heap * 1.4} 0 ${-h - heap * 1.2} Q ${w * 0.4} ${-h - heap * 1.3} ${w * 0.5} ${-h} Z`} fill={fill[0]} />
      {Array.from({ length: 9 }, (_, i) => {
        const u = rand(i + seed * 13 + 2300);
        const bx = (u - 0.5) * w * 0.85;
        const by = -h - heap * (1 - Math.pow(2 * u - 1, 2)) * (0.3 + 0.7 * rand(i + seed * 13 + 2310)) - 2;
        return <MaterialBit key={i} kind={kind} x={bx} y={by} i={i + seed * 7 + 600} scale={0.75} />;
      })}
      <path d={`M ${-w * 0.3} ${-h - heap * 0.9} Q 0 ${-h - heap * 1.2} ${w * 0.25} ${-h - heap * 0.95}`} stroke={fill[1]} strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.7} />
      {/* pail */}
      <path d={`M ${-w * 0.52} ${-h} L ${w * 0.52} ${-h} L ${w * 0.4} 0 L ${-w * 0.4} 0 Z`} fill="#8d949a" />
      <path d={`M ${-w * 0.52} ${-h} L ${w * 0.52} ${-h} L ${w * 0.5} ${-h + 10} L ${-w * 0.5} ${-h + 10} Z`} fill="#c7ccd0" />
      <path d={`M ${-w * 0.3} ${-h + 14} L ${-w * 0.22} -6`} stroke="#ffffff" strokeWidth={6} strokeLinecap="round" opacity={0.25} />
      <path d={`M ${w * 0.38} ${-h + 10} L ${w * 0.3} -4`} stroke="#5d6469" strokeWidth={6} strokeLinecap="round" opacity={0.4} />
    </g>
  );
};

/** Where the two pan hooks of a BalanceScale sit for a given tilt (degrees, + = right side down). */
export function balanceEnds(x: number, y: number, arm: number, tilt: number) {
  const a = (tilt * Math.PI) / 180;
  return {
    left: { x: x - arm * Math.cos(a), y: y - arm * Math.sin(a) },
    right: { x: x + arm * Math.cos(a), y: y + arm * Math.sin(a) },
  };
}

/**
 * A wooden balance scale: post, tilting beam, two hanging pans. (x, y) = the
 * pivot. left / right are drawn on the pans with the pan's centre top at (0, 0).
 */
export const BalanceScale: React.FC<{
  x: number; y: number; tilt: number; arm?: number; drop?: number; panW?: number; groundY?: number;
  left?: React.ReactNode; right?: React.ReactNode; glow?: number;
}> = ({ x, y, tilt, arm = 300, drop = 250, panW = 280, groundY = 900, left, right, glow = 0 }) => {
  const { left: L, right: R } = balanceEnds(x, y, arm, tilt);
  const pan = (end: { x: number; y: number }, content: React.ReactNode, key: string) => {
    const py = end.y + drop;
    return (
      <g key={key}>
        {[-1, 1].map(s => (
          <line key={s} x1={end.x} y1={end.y} x2={end.x + s * panW * 0.46} y2={py} stroke="#8a6a3c" strokeWidth={3} />
        ))}
        <g transform={`translate(${end.x} ${py})`}>{content}</g>
        <path d={`M ${end.x - panW / 2} ${py} Q ${end.x} ${py + panW * 0.2} ${end.x + panW / 2} ${py} Z`} fill="#b98a3e" filter="url(#shadow)" />
        <path d={`M ${end.x - panW / 2} ${py} L ${end.x + panW / 2} ${py}`} stroke="#e0b867" strokeWidth={6} strokeLinecap="round" />
        <circle cx={end.x} cy={end.y} r={9} fill="#5d6469" />
      </g>
    );
  };
  return (
    <g>
      {/* post + foot */}
      <ellipse cx={x} cy={groundY + 6} rx={150} ry={20} fill="#1c1006" opacity={0.25} filter="url(#soft)" />
      <path d={`M ${x - 110} ${groundY} L ${x + 110} ${groundY} L ${x + 80} ${groundY - 34} L ${x - 80} ${groundY - 34} Z`} fill={C.woodDark} filter="url(#shadow)" />
      <rect x={x - 16} y={y} width={32} height={groundY - 34 - y} rx={8} fill={C.woodLight} />
      <rect x={x - 16} y={y} width={10} height={groundY - 34 - y} rx={4} fill={C.woodDark} opacity={0.3} />
      {pan(L, left, 'l')}
      {pan(R, right, 'r')}
      {/* beam */}
      <g transform={`translate(${x} ${y}) rotate(${tilt})`} filter="url(#shadow)">
        <rect x={-arm - 14} y={-11} width={2 * arm + 28} height={22} rx={11} fill={C.wood} />
        <rect x={-arm - 14} y={-11} width={2 * arm + 28} height={7} rx={4} fill={C.woodLight} opacity={0.8} />
        {/* pointer */}
        <path d="M -9 -8 L 0 -96 L 9 -8 Z" fill={C.woodDark} />
      </g>
      {/* the level mark the pointer meets when balanced */}
      {glow > 0 && <circle cx={x} cy={y - 110} r={34} fill={C.amberGlow} opacity={0.55 * glow} filter="url(#softer)" />}
      <path d={`M ${x} ${y - 132} L ${x - 12} ${y - 152} L ${x + 12} ${y - 152} Z`} fill={C.amber} />
      <circle cx={x} cy={y} r={20} fill={C.amber} />
      <circle cx={x} cy={y} r={8} fill={C.woodDark} />
    </g>
  );
};

/** Cross-section layers: kind + thickness (px) + arrive (0 not yet … 1 settled). */
export interface PileLayer { kind: Material; h: number; arrive: number; seed?: number }

/**
 * A compost pile in cross-section: layers stack upward from (x, y) (base
 * centre) between sloped sides. Each layer falls into place as `arrive` goes
 * 0 → 1. wet (0..1) darkens the top layers and adds glints.
 */
export const PileSection: React.FC<{ id: string; x: number; y: number; w: number; layers: PileLayer[]; slope?: number; wet?: number }> = ({
  id, x, y, w, layers, slope = 0.42, wet = 0,
}) => {
  const { p } = useLoop();
  const half = (yy: number) => w / 2 - (y - yy) * slope;
  const fills: Record<Material, [string, string]> = { brown: ['#c49650', '#9a6c34'], green: ['#5c9440', '#3c6c2e'], soil: ['#4a3220', '#2b1b0d'] };
  // Boundaries between layers: each is a gentle arch (higher in the middle),
  // ending on the pile's sloped sides. bounds[0] is the flat ground.
  const N = 20;
  const bounds: { x: number; y: number }[][] = [Array.from({ length: N + 1 }, (_, i) => ({ x: x - w / 2 + (w * i) / N, y }))];
  layers.forEach((L, li) => {
    const prev = bounds[li];
    const seed = L.seed ?? li * 37;
    const ys = prev.map((pt, i) => {
      const s = 2 * (i / N) - 1;
      const edge = i === 0 || i === N ? 0 : Math.sin(i * 1.3 + seed) * L.h * 0.06 + (rand(i + seed + 2400) - 0.5) * L.h * 0.05;
      return pt.y - L.h * (0.7 + 0.55 * (1 - s * s)) + edge;
    });
    const hl = half(ys[0]);
    const hr = half(ys[N]);
    bounds.push(ys.map((yy, i) => ({ x: lerp(x - hl, x + hr, i / N), y: yy })));
  });
  const top = bounds[layers.length];
  const ptsStr = (pts: { x: number; y: number }[]) => pts.map((pt, i) => `${i ? 'L' : 'M'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  return (
    <g>
      <defs>
        {(['brown', 'green', 'soil'] as Material[]).map(k => (
          <linearGradient key={k} id={`${id}-${k}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={fills[k][0]} />
            <stop offset="1" stopColor={fills[k][1]} />
          </linearGradient>
        ))}
      </defs>
      {layers.map((L, li) => {
        const a = Math.max(0, Math.min(1, L.arrive));
        if (a <= 0) return null;
        const lo = bounds[li];
        const hi = bounds[li + 1];
        const fallY = (1 - a) * -120;
        const seed = L.seed ?? li * 37;
        const path =`${ptsStr(lo)} ${ptsStr([...hi].reverse()).replace(/^M/, 'L')} Z`;
        const cnt = Math.round((w * L.h) / (L.kind === 'soil' ? 150 : 260));
        return (
          <g key={li} transform={`translate(0 ${fallY})`} opacity={Math.min(1, a * 1.6)}>
            <clipPath id={`${id}-l${li}`}><path d={path} /></clipPath>
            <path d={path} fill={`url(#${id}-${L.kind})`} />
            <g clipPath={`url(#${id}-l${li})`}>
              {Array.from({ length: cnt }, (_, i) => {
                const f = rand(i + seed + 2420) * N;
                const j = Math.min(N - 1, Math.floor(f));
                const t = f - j;
                const b0 = { x: lerp(lo[j].x, lo[j + 1].x, t), y: lerp(lo[j].y, lo[j + 1].y, t) };
                const b1 = { x: lerp(hi[j].x, hi[j + 1].x, t), y: lerp(hi[j].y, hi[j + 1].y, t) };
                const v = rand(i + seed + 2410) * 1.1;
                return <MaterialBit key={i} kind={L.kind} x={lerp(b0.x, b1.x, v)} y={lerp(b0.y, b1.y, v)} i={i + seed} scale={0.85} rot={L.kind === 'soil' ? 0 : (rand(i + seed + 2430) - 0.5) * 50} />;
              })}
            </g>
            <path d={ptsStr(hi)} stroke="#1c1006" strokeWidth={2} fill="none" opacity={0.2} />
          </g>
        );
      })}
      {wet > 0 && (
        <g opacity={wet}>
          {Array.from({ length: 14 }, (_, i) => {
            const j = 2 + Math.floor(rand(i + 2440) * (N - 4));
            const tw = 0.5 + 0.5 * wave(p, 2, rand(i + 2450));
            return <circle key={i} cx={top[j].x + (rand(i + 2460) - 0.5) * 20} cy={top[j].y + 6 + rand(i + 2470) * 26} r={3 + 2 * tw} fill="#e9f6fb" opacity={0.75} />;
          })}
          <path d={ptsStr(top)} stroke="#1c1006" strokeWidth={14} fill="none" opacity={0.18} transform="translate(0 8)" />
        </g>
      )}
    </g>
  );
};

/**
 * A freshly built pile seen from the side: a dome of mixed green and brown
 * material. (x, y) = base centre. Use domeTop() for points on its top.
 */
export const FreshPile: React.FC<{ id: string; x: number; y: number; w: number; h: number; seed?: number }> = ({ id, x, y, w, h, seed = 0 }) => {
  const outline = domePath(x, y, w, h, seed + 11, 0.03);
  const n = Math.round((w * h) / 430);
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-fp`} cx="0.42" cy="0.22" r="0.9">
          <stop offset="0" stopColor="#a5824c" />
          <stop offset="0.5" stopColor="#6e5230" />
          <stop offset="1" stopColor="#3a2716" />
        </radialGradient>
        <clipPath id={`${id}-fclip`}><path d={outline} /></clipPath>
        <HeapShadeDef />
      </defs>
      <ellipse cx={x} cy={y + 6} rx={w * 0.56} ry={22} fill="#1c1006" opacity={0.35} filter="url(#soft)" />
      <path d={outline} fill={`url(#${id}-fp)`} filter="url(#shadow)" />
      <g clipPath={`url(#${id}-fclip)`}>
        {Array.from({ length: n }, (_, i) => {
          const u = 0.03 + 0.94 * rand(i + seed * 71 + 2500);
          const top = domeTop(x, y, w, h, u);
          const v = rand(i + seed * 71 + 2510);
          const r = rand(i + seed * 71 + 2520);
          const kind: Material = r < 0.45 ? 'brown' : r < 0.75 ? 'green' : 'soil';
          return <MaterialBit key={i} kind={kind} x={top.x} y={lerp(top.y + 4, y, v)} i={i + seed * 19 + 800} scale={0.9} />;
        })}
        <rect x={x - w / 2} y={y - h} width={w} height={h} fill="url(#heapShade)" />
      </g>
    </g>
  );
};

/**
 * Straw laid over a dome (FreshPile / domeTop). Each piece settles from
 * above as `settle` goes 0 → 1 (per piece, staggered by `stagger`).
 */
export const StrawCoat: React.FC<{ x: number; y: number; w: number; h: number; density?: number; seed?: number; settle?: number; stagger?: number }> = ({
  x, y, w, h, density = 1, seed = 0, settle = 1, stagger = 0,
}) => {
  const n = Math.round((w / 7) * density);
  const blanket = Math.min(1, Math.max(0, (settle - 0.15) / 0.75));
  return (
    <g>
      {/* a golden straw blanket that thickens as the straw settles */}
      {blanket > 0 && (
        <g opacity={0.92 * blanket * blanket * (3 - 2 * blanket)}>
          <defs>
            <linearGradient id={`straw-bl-${seed}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e8cd7a" />
              <stop offset="0.6" stopColor="#c99d45" />
              <stop offset="1" stopColor="#8f6a2c" />
            </linearGradient>
          </defs>
          <path d={domePath(x, y, w * 1.03, h + 14, seed + 5, 0.04)} fill={`url(#straw-bl-${seed})`} />
        </g>
      )}
      {Array.from({ length: n }, (_, i) => {
        const u = 0.02 + 0.96 * rand(i + seed + 2600);
        const top = domeTop(x, y, w, h, u);
        const depth = Math.pow(rand(i + seed + 2610), 1.6);
        const py = lerp(top.y + 6, y - 6, depth);
        // tangent of the dome so the straws lie along its surface
        const t2 = domeTop(x, y, w, h, Math.min(1, u + 0.01));
        const tan = (Math.atan2(t2.y - top.y, t2.x - top.x) * 180) / Math.PI;
        const a = tan * (1 - depth * 0.6) + (rand(i + seed + 2620) - 0.5) * 50;
        const len = 30 + rand(i + seed + 2630) * 34;
        const local = Math.max(0, Math.min(1, (settle - stagger * rand(i + seed + 2640)) / Math.max(0.001, 1 - stagger)));
        if (local <= 0) return null;
        const drop = (1 - local) * (160 + rand(i + seed + 2650) * 120);
        const spin = (1 - local) * 60 * (rand(i + seed + 2660) - 0.5);
        return (
          <line
            key={i}
            x1={top.x - len / 2} y1={py - drop} x2={top.x + len / 2} y2={py - drop}
            transform={`rotate(${a + spin} ${top.x} ${py - drop})`}
            stroke={STRAW[i % STRAW.length]} strokeWidth={5} strokeLinecap="round"
            opacity={Math.min(1, local * 3)}
          />
        );
      })}
    </g>
  );
};

/** Soft warm steam wisps rising from a band (x ± w/2) at height y. cycles: rises per loop. */
export const Steam: React.FC<{ x: number; y: number; w: number; count?: number; rise?: number; cycles?: number; opacity?: number; seed?: number }> = ({
  x, y, w, count = 5, rise = 180, cycles = 1, opacity = 0.35, seed = 0,
}) => {
  const { p } = useLoop();
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const t = fract(p * cycles + i / count + rand(i + seed) * 0.3);
        const sx = x + ((i + 0.5) / count - 0.5) * w + wave(t, 1, rand(i + seed + 2700)) * 18;
        const sy = y - t * rise;
        const s = 0.8 + t * 0.6;
        return (
          <path
            key={i}
            d={`M ${sx} ${sy} q ${-22 * s} ${-20 * s} 0 ${-40 * s} q ${20 * s} ${-20 * s} 0 ${-40 * s}`}
            stroke="#ffffff" strokeWidth={9} strokeLinecap="round" fill="none" filter="url(#soft)"
            opacity={opacity * Math.sin(Math.PI * t)}
          />
        );
      })}
    </g>
  );
};

/**
 * A compost thermometer: a long steel probe ending in a round dial (no
 * numbers, just a cool → warm colour arc and a needle). (x, y) = where the
 * probe enters the pile, angle = degrees from straight up (+ leans right),
 * out = visible probe length, reading 0 (cold) … 1 (hot).
 */
export const Thermometer: React.FC<{ x: number; y: number; angle?: number; out?: number; reading: number; r?: number; pulse?: number }> = ({
  x, y, angle = -12, out = 260, reading, r = 70, pulse = 0,
}) => {
  const a0 = 210;
  const sweep = 240;
  const arc = (from: number, to: number, rr: number) => {
    const p0 = (from * Math.PI) / 180;
    const p1 = (to * Math.PI) / 180;
    return `M ${Math.cos(p0) * rr} ${-Math.sin(p0) * rr} A ${rr} ${rr} 0 ${to - from > 180 ? 1 : 0} 0 ${Math.cos(p1) * rr} ${-Math.sin(p1) * rr}`;
  };
  // the dial angle goes clockwise from a0 (cold, lower left) through the top to a0 − sweep (hot, lower right)
  const at = (v: number) => a0 - sweep * v;
  const na = (at(reading) * Math.PI) / 180;
  const zones: [number, number, string][] = [[0, 0.35, '#7fb0bc'], [0.35, 0.62, C.amberGlow], [0.62, 1, '#e0703a']];
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <g filter="url(#shadow)">
        <rect x={-6} y={-out} width={12} height={out} rx={4} fill="#9aa1a6" />
        <rect x={-6} y={-out} width={4} height={out} rx={2} fill="#d5dade" opacity={0.8} />
      </g>
      <g transform={`translate(0 ${-out - r + 8}) rotate(${-angle})`}>
        {pulse > 0 && <circle cx={0} cy={0} r={r * (1.15 + 0.35 * pulse)} fill="none" stroke={C.amberGlow} strokeWidth={6} opacity={0.6 * (1 - pulse)} />}
        <circle cx={0} cy={0} r={r + 10} fill="#7a8187" filter="url(#shadow)" />
        <circle cx={0} cy={0} r={r + 4} fill="#c7ccd0" />
        <circle cx={0} cy={0} r={r} fill="#fbf6ea" />
        {zones.map(([f, t, col]) => (
          <path key={col} d={arc(at(t), at(f), r * 0.78)} stroke={col} strokeWidth={r * 0.16} fill="none" />
        ))}
        {Array.from({ length: 9 }, (_, i) => {
          const ta = (at(i / 8) * Math.PI) / 180;
          return <line key={i} x1={Math.cos(ta) * r * 0.58} y1={-Math.sin(ta) * r * 0.58} x2={Math.cos(ta) * r * 0.66} y2={-Math.sin(ta) * r * 0.66} stroke="#5d6469" strokeWidth={3} strokeLinecap="round" />;
        })}
        <line x1={0} y1={0} x2={Math.cos(na) * r * 0.72} y2={-Math.sin(na) * r * 0.72} stroke="#3a2716" strokeWidth={5} strokeLinecap="round" />
        <circle cx={0} cy={0} r={9} fill={C.amber} />
        <path d={`M ${-r * 0.5} ${-r * 0.55} Q 0 ${-r * 0.85} ${r * 0.5} ${-r * 0.55}`} stroke="#ffffff" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.45} />
      </g>
    </g>
  );
};

/** A plain wooden stick (a dibber pole). (x, y) = the tip; angle = degrees from straight up. */
export const PokeStick: React.FC<{ x: number; y: number; angle?: number; length?: number; width?: number }> = ({ x, y, angle = 10, length = 460, width = 20 }) => (
  <g transform={`translate(${x} ${y}) rotate(${angle})`} filter="url(#shadow)">
    <path d={`M ${-width * 0.2} 0 L ${-width / 2} ${-width * 1.6} L ${-width / 2} ${-length} L ${width / 2} ${-length} L ${width / 2} ${-width * 1.6} L ${width * 0.2} 0 Z`} fill={C.woodLight} />
    <rect x={-width / 2} y={-length} width={width * 0.35} height={length - width * 1.6} fill={C.woodDark} opacity={0.3} />
    <rect x={-width / 2 - 2} y={-length * 0.82} width={width + 4} height={14} rx={4} fill={C.amber} />
  </g>
);

/**
 * A broad shade tree. (x, groundY) = trunk base; the canopy spreads to the
 * right by `reach`. It sways gently and throws dappled shade onto
 * the ground around shadeAt.
 */
export const ShadeTree: React.FC<{ id: string; x: number; groundY: number; height?: number; reach?: number; shadeAt: { x: number; y: number; rx: number; ry: number } }> = ({
  id, x, groundY, height = 640, reach = 420, shadeAt,
}) => {
  const { p } = useLoop();
  const top = groundY - height;
  // leaf clusters along a gentle arc, each a group of small overlapping puffs
  const left = x - 200;
  const span = reach + 300;
  const clusters = Array.from({ length: 9 }, (_, c) => {
    const u = c / 8;
    const cx = left + span * u + (rand(c + 2800) - 0.5) * 40;
    const cy = top + 120 + 50 * Math.pow(2 * u - 1, 2) + (rand(c + 2810) - 0.5) * 50;
    return { cx, cy, r: 95 + rand(c + 2820) * 35 };
  });
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-shade`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#1c1006" stopOpacity="0.42" />
          <stop offset="0.7" stopColor="#1c1006" stopOpacity="0.26" />
          <stop offset="1" stopColor="#1c1006" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* shade + dapples on the ground */}
      <ellipse cx={shadeAt.x} cy={shadeAt.y} rx={shadeAt.rx} ry={shadeAt.ry} fill={`url(#${id}-shade)`} />
      <g filter="url(#soft)" style={{ mixBlendMode: 'screen' }}>
        {Array.from({ length: 14 }, (_, i) => {
          const tw = 0.5 + 0.5 * wave(p, 2, rand(i + 2830));
          const dx = wave(p, 1, rand(i + 2840)) * 12;
          const u = rand(i + 2850) - 0.5;
          const v = rand(i + 2860) - 0.5;
          return <ellipse key={i} cx={shadeAt.x + u * shadeAt.rx * 1.4 + dx} cy={shadeAt.y + v * shadeAt.ry * 1.1} rx={16 + 12 * rand(i + 2870)} ry={6 + 3 * rand(i + 2880)} fill="#ffd98a" opacity={0.12 + 0.28 * tw} />;
        })}
      </g>
      {/* trunk + branches */}
      <path d={`M ${x - 34} ${groundY} C ${x - 20} ${groundY - height * 0.4} ${x - 30} ${groundY - height * 0.6} ${x - 10} ${top + 160} L ${x + 26} ${top + 170} C ${x + 20} ${groundY - height * 0.5} ${x + 30} ${groundY - height * 0.3} ${x + 40} ${groundY} Z`} fill="#5c3a1e" filter="url(#shadow)" />
      <path d={`M ${x - 16} ${groundY - 10} C ${x - 6} ${groundY - height * 0.4} ${x - 14} ${groundY - height * 0.6} ${x} ${top + 170}`} stroke="#7a5230" strokeWidth={8} fill="none" opacity={0.6} />
      <path d={`M ${x + 10} ${top + 260} C ${x + 120} ${top + 220} ${x + reach * 0.6} ${top + 180} ${x + reach} ${top + 150}`} stroke="#5c3a1e" strokeWidth={20} strokeLinecap="round" fill="none" />
      <path d={`M ${x} ${top + 230} C ${x - 60} ${top + 190} ${x - 110} ${top + 150} ${x - 150} ${top + 120}`} stroke="#5c3a1e" strokeWidth={16} strokeLinecap="round" fill="none" />
      {/* canopy: a dark underside, mid-green puffs, then sunlit tops */}
      {[0, 1, 2].map(layer => (
        <g key={layer}>
          {clusters.map((c, ci) => {
            const sway = wave(p, 1, rand(ci + 2890)) * (4 + layer * 2);
            return Array.from({ length: 6 }, (_, j) => {
              const a = (j / 6) * TAU + rand(ci * 7 + j + 2900);
              const rr = c.r * (0.55 + 0.25 * rand(ci * 7 + j + 2910));
              const off = c.r * 0.45;
              const px = c.cx + Math.cos(a) * off + sway;
              const py = c.cy + Math.sin(a) * off * 0.7;
              if (layer === 0) return <circle key={j} cx={px} cy={py + 26} r={rr} fill="#24461f" />;
              if (layer === 1) return <circle key={j} cx={px} cy={py} r={rr * 0.92} fill={(ci + j) % 3 === 0 ? '#4f8a3c' : (ci + j) % 3 === 1 ? '#437a35' : '#3a6b2f'} />;
              return Math.sin(a) < 0 ? <circle key={j} cx={px + rr * 0.15} cy={py - rr * 0.25} r={rr * 0.55} fill="#86b955" opacity={0.55} /> : null;
            });
          })}
        </g>
      ))}
      {/* a few leaf specks on the edge */}
      {Array.from({ length: 40 }, (_, i) => {
        const c = clusters[i % clusters.length];
        const a = rand(i + 2920) * TAU;
        const sway = wave(p, 1, rand((i % clusters.length) + 2890)) * 6;
        return <ellipse key={`s${i}`} cx={c.cx + Math.cos(a) * c.r * 1.05 + sway} cy={c.cy + Math.sin(a) * c.r * 0.85} rx={9} ry={5} transform={`rotate(${a * 57} ${c.cx + Math.cos(a) * c.r * 1.05 + sway} ${c.cy + Math.sin(a) * c.r * 0.85})`} fill={i % 2 ? '#4f8a3c' : '#6fa646'} />;
      })}
    </g>
  );
};
