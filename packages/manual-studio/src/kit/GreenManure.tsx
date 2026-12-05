import React from 'react';
import { C } from './palette';
import { clamp01, fract, lerp, rand, smoothstep, useLoop, wave } from './loop';
import { SKIN, SKIN_DARK } from './Garden';
import { Seed, type SeedShape } from './Sowing';

// ── Green manure / cover crops: seed sacks, mixed plants, rain, bees, a scythe ─

/** Blend two #rrggbb colours (t 0 → a … 1 → b). */
export function mixColor(a: string, b: string, t: number) {
  const k = clamp01(t);
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(lerp(v, pb[i], k)).toString(16).padStart(2, '0')).join('')}`;
}

export type ManureKind = 'oat' | 'pea' | 'vetch' | 'bean';
export const MANURE_KINDS: ManureKind[] = ['pea', 'vetch', 'oat', 'bean'];

/** How each kind's seed looks (shape, colour, size in px at scale 1). */
export const MANURE_SEED: Record<ManureKind, { shape: SeedShape; color: string; size: number }> = {
  pea:   { shape: 'round', color: '#9db55a', size: 17 },
  vetch: { shape: 'round', color: '#55434a', size: 11 },
  oat:   { shape: 'grain', color: '#dcc47e', size: 22 },
  bean:  { shape: 'bean',  color: '#b08454', size: 28 },
};

/** One seed of a kind (picked by index i through the mix when kind is omitted). */
export const ManureSeed: React.FC<{ x: number; y: number; i: number; kind?: ManureKind; scale?: number; rotate?: number; opacity?: number }> = ({
  x, y, i, kind, scale = 1, rotate, opacity = 1,
}) => {
  const k = kind ?? MANURE_KINDS[i % 4];
  const s = MANURE_SEED[k];
  return <Seed x={x} y={y} size={s.size * scale * (0.85 + rand(i + 5000) * 0.3)} rotate={rotate ?? (rand(i + 5010) - 0.5) * 160} shape={s.shape} color={s.color} opacity={opacity} />;
};

/** A mound of seeds (of one kind, or the mix) filling an ellipse (cx, cy, rx, ry), domed `h` px. */
export const SeedMound: React.FC<{ x: number; y: number; rx: number; ry: number; h?: number; kind?: ManureKind; count?: number; seed?: number; scale?: number }> = ({
  x, y, rx, ry, h = 30, kind, count = 40, seed = 0, scale = 1,
}) => {
  const base = kind ? MANURE_SEED[kind].color : '#a89462';
  return (
    <g>
      <path d={`M ${x - rx} ${y} Q ${x - rx * 0.6} ${y - ry - h} ${x} ${y - ry - h} Q ${x + rx * 0.6} ${y - ry - h} ${x + rx} ${y} Q ${x} ${y + ry} ${x - rx} ${y} Z`} fill={mixColor(base, '#2a1708', 0.35)} />
      {Array.from({ length: count }, (_, i) => {
        const u = rand(i + seed * 31 + 5100) * 2 - 1;
        const v = rand(i + seed * 31 + 5110);
        const top = y - (ry + h) * (1 - u * u) * 0.9;
        const sy = lerp(top, y + ry * 0.3 * (1 - u * u), v * 0.8);
        return <ManureSeed key={i} x={x + u * rx * 0.92} y={sy} i={i + seed * 7} kind={kind} scale={scale} />;
      })}
    </g>
  );
};

/**
 * A burlap seed sack with its top rolled down, full of one kind of seed.
 * (x, y) = base centre. glow 0..1 adds a soft amber outline.
 */
export const SeedSack: React.FC<{ id: string; x: number; y: number; w?: number; h?: number; kind: ManureKind; seed?: number; glow?: number }> = ({
  id, x, y, w = 200, h = 230, kind, seed = 0, glow = 0,
}) => {
  const top = y - h;
  // a soft, full sack: narrower under the cuff, bulging low, slumping onto the ground
  const body = `M ${x - w * 0.44} ${top + 40} C ${x - w * 0.48} ${top + h * 0.3} ${x - w * 0.56} ${top + h * 0.62} ${x - w * 0.52} ${y - 30} C ${x - w * 0.5} ${y - 6} ${x - w * 0.38} ${y + 4} ${x - w * 0.2} ${y + 2} Q ${x} ${y + 8} ${x + w * 0.22} ${y + 2} C ${x + w * 0.4} ${y + 4} ${x + w * 0.51} ${y - 8} ${x + w * 0.53} ${y - 32} C ${x + w * 0.56} ${top + h * 0.6} ${x + w * 0.48} ${top + h * 0.3} ${x + w * 0.44} ${top + 40} Z`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-jute`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#a8834e" />
          <stop offset="0.45" stopColor="#d2ae72" />
          <stop offset="1" stopColor="#9a7644" />
        </linearGradient>
        <clipPath id={`${id}-clip`}><path d={body} /></clipPath>
      </defs>
      <ellipse cx={x} cy={y + 4} rx={w * 0.56} ry={16} fill="#2a1708" opacity={0.35} filter="url(#soft)" />
      {glow > 0.01 && <path d={body} fill="none" stroke={C.amberGlow} strokeWidth={14} opacity={glow} filter="url(#soft)" />}
      <path d={body} fill={`url(#${id}-jute)`} />
      {/* weave */}
      <g clipPath={`url(#${id}-clip)`}>
        {/* coarse jute: short random fibres rather than a regular weave */}
        <g opacity={0.3}>
          {Array.from({ length: Math.round((w * h) / 260) }, (_, i) => {
            const fx = x + (rand(i + seed * 97 + 5050) - 0.5) * w * 1.2;
            const fy = top + 40 + rand(i + seed * 97 + 5060) * h;
            const a = (rand(i + seed * 97 + 5070) - 0.5) * 0.6 + (i % 2 ? 0 : Math.PI / 2);
            const l = 4 + rand(i + seed * 97 + 5080) * 6;
            return <line key={i} x1={fx} y1={fy} x2={fx + Math.cos(a) * l} y2={fy + Math.sin(a) * l} stroke={i % 3 ? '#7a5a30' : '#f0d49a'} strokeWidth={1.6} strokeLinecap="round" />;
          })}
        </g>
        {/* soft folds and creases */}
        <path d={`M ${x - w * 0.2} ${top + 56} q -18 ${h * 0.35} 4 ${h * 0.72}`} stroke="#6e5028" strokeWidth={12} fill="none" opacity={0.45} filter="url(#softer)" />
        <path d={`M ${x + w * 0.24} ${top + 66} q 16 ${h * 0.3} -6 ${h * 0.6}`} stroke="#6e5028" strokeWidth={10} fill="none" opacity={0.4} filter="url(#softer)" />
        <path d={`M ${x - w * 0.05} ${top + 70} q 10 ${h * 0.2} -2 ${h * 0.4}`} stroke="#f0d49a" strokeWidth={8} fill="none" opacity={0.35} filter="url(#soft)" />
        <path d={`M ${x - w * 0.6} ${y - 6} Q ${x} ${y - 40} ${x + w * 0.6} ${y - 6}`} stroke="#6e5028" strokeWidth={22} fill="none" opacity={0.3} filter="url(#softer)" />
      </g>
      {/* the opening with its heap of seeds */}
      <ellipse cx={x} cy={top + 30} rx={w * 0.44} ry={w * 0.13} fill="#3b2812" />
      <SeedMound x={x} y={top + 32} rx={w * 0.4} ry={w * 0.1} h={w * 0.1} kind={kind} count={Math.round(w / (MANURE_SEED[kind].size * 0.5))} seed={seed} scale={w / 200} />
      {/* the rolled-down cuff */}
      <path d={`M ${x - w * 0.46} ${top + 30} Q ${x} ${top + 30 + w * 0.17} ${x + w * 0.46} ${top + 30} L ${x + w * 0.47} ${top + 56} Q ${x} ${top + 56 + w * 0.17} ${x - w * 0.47} ${top + 56} Z`} fill="#c49c5e" />
      <path d={`M ${x - w * 0.46} ${top + 30} Q ${x} ${top + 30 + w * 0.17} ${x + w * 0.46} ${top + 30}`} stroke="#e2c68e" strokeWidth={6} fill="none" strokeLinecap="round" />
      <path d={`M ${x - w * 0.47} ${top + 56} Q ${x} ${top + 56 + w * 0.17} ${x + w * 0.47} ${top + 56}`} stroke="#8a6838" strokeWidth={4} fill="none" opacity={0.7} />
    </g>
  );
};

// ── Plants ──────────────────────────────────────────────────────────────────

const LEAF: Record<ManureKind, [string, string]> = {
  oat:   ['#7ea64e', '#a6c76a'],
  pea:   ['#6fa577', '#9cc99a'],
  vetch: ['#4f8a3c', '#7fb25a'],
  bean:  ['#5f8c55', '#8fb582'],
};
const MULCH = '#9a8a48';
const FLOWER: Record<ManureKind, [string, string]> = {
  oat:   ['#e6dca0', '#c9bb72'],
  pea:   ['#f7f2f6', '#e7a6c8'],
  vetch: ['#9a5cc4', '#c896e6'],
  bean:  ['#f6f2ea', '#a58ab8'],
};
export const DEFAULT_HEIGHT: Record<ManureKind, number> = { oat: 230, pea: 170, vetch: 165, bean: 215 };

/**
 * One green-manure plant (oat, pea, vetch or field bean), side view. (x, y) =
 * where it leaves the soil. grow 0..1 scales it up from a sprout; bloom 0..1
 * opens its flowers; lay 0..1 tips it over onto the ground in direction `dir`
 * (cut and laid as mulch), and the leaves dull toward straw as it lies.
 */
export const ManurePlant: React.FC<{
  kind: ManureKind; x: number; y: number; h?: number; grow?: number; bloom?: number; lay?: number; dir?: 1 | -1; seed?: number; shade?: number; scale?: number;
}> = ({ kind, x, y, h, grow = 1, bloom = 0, lay = 0, dir = 1, seed = 0, shade = 0, scale = 1 }) => {
  const { p } = useLoop();
  if (grow <= 0.01) return null;
  const H = (h ?? DEFAULT_HEIGHT[kind]) * (0.85 + rand(seed + 5200) * 0.3);
  const lean = (rand(seed + 5201) - 0.5) * 24;
  const sway = wave(p, 1, rand(seed + 5202)) * 5 * (1 - lay);
  const dull = 0.55 * smoothstep(0.3, 1, lay) + shade;
  const [dk, lt] = LEAF[kind].map(c => mixColor(mixColor(c, MULCH, 0.55 * smoothstep(0.3, 1, lay)), '#1f3a18', shade));
  const stemCol = mixColor(mixColor(C.leafDeep, MULCH, 0.5 * smoothstep(0.3, 1, lay)), '#1f3a18', shade * 0.6);
  const tip = { x: lean + sway, y: -H };
  const at = (s: number) => ({ x: (lean + sway) * s * s, y: -H * s });
  const stem = `M 0 0 Q ${lean * 0.2} ${-H * 0.5} ${tip.x} ${tip.y}`;
  const g = (0.15 + 0.85 * grow) * scale;
  const b = clamp01(bloom) * (1 - 0.45 * smoothstep(0.3, 1, lay));
  const rot = dir * 80 * smoothstep(0, 1, lay);
  const [fA, fB] = FLOWER[kind];
  const flower = (fx: number, fy: number, k: number) => {
    if (b <= 0.02) return null;
    const s = b * (0.8 + rand(seed + k + 5203) * 0.4);
    if (kind === 'pea') {
      return (
        <g key={`f${k}`} transform={`translate(${fx} ${fy}) scale(${s})`}>
          {/* standard petal (a fan with a notch), two wings and a pink keel */}
          <path d="M 0 -2 C -16 -2 -18 -20 -6 -20 Q 0 -16 0 -13 Q 0 -16 6 -20 C 18 -20 16 -2 0 -2 Z" fill={fA} />
          <path d="M 0 -4 L 0 -14 M -5 -5 L -9 -14 M 5 -5 L 9 -14" stroke={fB} strokeWidth={1.4} opacity={0.6} />
          <ellipse cx={-6} cy={2} rx={6} ry={5} fill={fA} />
          <ellipse cx={6} cy={2} rx={6} ry={5} fill={fA} />
          <path d="M -3 4 Q 0 10 3 4 Z" fill={fB} />
        </g>
      );
    }
    if (kind === 'vetch') {
      return (
        <g key={`f${k}`} transform={`translate(${fx} ${fy}) rotate(${-20 + rand(seed + k) * 40}) scale(${s})`}>
          <line x1={0} y1={0} x2={0} y2={-46} stroke={stemCol} strokeWidth={3} />
          {Array.from({ length: 6 }, (_, j) => (
            <ellipse key={j} cx={5} cy={-8 - j * 7} rx={8} ry={4} fill={j % 2 ? fA : fB} transform={`rotate(${-18} 5 ${-8 - j * 7})`} />
          ))}
        </g>
      );
    }
    if (kind === 'bean') {
      // a small cluster of white, tube-shaped flowers with a faint violet blush
      return (
        <g key={`f${k}`} transform={`translate(${fx} ${fy}) scale(${s})`}>
          {[-24, 10, 40].map((a, j) => (
            <g key={j} transform={`rotate(${a}) translate(0 ${-6 - j * 2})`}>
              <path d="M 0 0 C -6 -4 -7 -16 0 -20 C 7 -16 6 -4 0 0 Z" fill={fA} />
              <path d="M 0 -6 C -2 -10 -2 -14 0 -16" stroke={fB} strokeWidth={2.2} fill="none" strokeLinecap="round" />
            </g>
          ))}
        </g>
      );
    }
    // oat: a drooping, open panicle
    return (
      <g key={`f${k}`} transform={`translate(${fx} ${fy}) scale(${s})`}>
        {[-1, 1, -1, 1].map((side, j) => (
          <g key={j}>
            <path d={`M 0 ${j * 12} q ${side * 14} 2 ${side * 20} 18`} stroke={fB} strokeWidth={2} fill="none" />
            <ellipse cx={side * 20} cy={j * 12 + 22} rx={4} ry={8} fill={fA} />
          </g>
        ))}
      </g>
    );
  };
  let body: React.ReactNode;
  if (kind === 'oat') {
    body = (
      <g>
        {[-1, 1, -1, 1, -1].map((side, j) => {
          const L = H * (0.55 + 0.25 * rand(seed + j + 5210));
          const bx = side * L * (0.3 + 0.2 * rand(seed + j + 5220)) + sway * 0.5;
          return <path key={j} d={`M ${side * 3} 0 Q ${bx * 0.25} ${-L * 0.7} ${bx} ${-L}`} stroke={j % 2 ? lt : dk} strokeWidth={7 - j * 0.5} strokeLinecap="round" fill="none" />;
        })}
        <path d={stem} stroke={mixColor(dk, '#c9bb72', 0.3 * b)} strokeWidth={4} fill="none" />
        {flower(tip.x, tip.y, 0)}
      </g>
    );
  } else if (kind === 'pea') {
    body = (
      <g>
        <path d={stem} stroke={lt} strokeWidth={5} fill="none" />
        {[0.25, 0.48, 0.7, 0.88].map((s, j) => {
          const n = at(s);
          const r = 1 - s * 0.4;
          return (
            <g key={j} transform={`translate(${n.x} ${n.y})`}>
              <ellipse cx={-17 * r} cy={-6} rx={17 * r} ry={11 * r} fill={j % 2 ? dk : lt} transform={`rotate(-25 ${-17 * r} -6)`} />
              <ellipse cx={17 * r} cy={-6} rx={17 * r} ry={11 * r} fill={j % 2 ? lt : dk} transform={`rotate(25 ${17 * r} -6)`} />
            </g>
          );
        })}
        <path d={`M ${tip.x} ${tip.y} c 8 -10 18 -6 16 2 c -2 6 -10 4 -8 -1`} stroke={lt} strokeWidth={2.5} fill="none" />
        {flower(at(0.62).x + 16, at(0.62).y - 10, 1)}
        {flower(at(0.8).x - 14, at(0.8).y - 12, 2)}
      </g>
    );
  } else if (kind === 'vetch') {
    body = (
      <g>
        <path d={stem} stroke={stemCol} strokeWidth={3.5} fill="none" />
        {[0.22, 0.4, 0.58, 0.76, 0.92].map((s, j) => {
          const n = at(s);
          const side = j % 2 ? 1 : -1;
          const L = 62 * (1 - s * 0.35);
          return (
            <g key={j} transform={`translate(${n.x} ${n.y}) rotate(${side * 58})`}>
              <line x1={0} y1={0} x2={0} y2={-L} stroke={stemCol} strokeWidth={2} />
              {Array.from({ length: 5 }, (_, k) => (
                <g key={k}>
                  <ellipse cx={-6} cy={-10 - k * (L / 6)} rx={7} ry={3.2} fill={k % 2 ? dk : lt} transform={`rotate(20 -6 ${-10 - k * (L / 6)})`} />
                  <ellipse cx={6} cy={-10 - k * (L / 6)} rx={7} ry={3.2} fill={k % 2 ? lt : dk} transform={`rotate(-20 6 ${-10 - k * (L / 6)})`} />
                </g>
              ))}
              <path d={`M 0 ${-L} c 0 -10 10 -12 10 -4 c 0 4 -6 4 -5 0`} stroke={lt} strokeWidth={1.8} fill="none" />
            </g>
          );
        })}
        {flower(at(0.7).x + 4, at(0.7).y, 1)}
        {flower(tip.x, tip.y + 4, 2)}
      </g>
    );
  } else {
    body = (
      <g>
        <path d={stem} stroke={stemCol} strokeWidth={8} fill="none" strokeLinecap="round" />
        {[0.28, 0.48, 0.66, 0.84, 1].map((s, j) => {
          const n = at(s);
          const side = j % 2 ? 1 : -1;
          const r = 1 - s * 0.3;
          return (
            <g key={j} transform={`translate(${n.x} ${n.y}) rotate(${side * 40})`}>
              <ellipse cx={0} cy={-24 * r} rx={11 * r} ry={24 * r} fill={dk} transform={`rotate(-22 0 0)`} />
              <ellipse cx={0} cy={-24 * r} rx={11 * r} ry={24 * r} fill={lt} transform={`rotate(22 0 0)`} />
            </g>
          );
        })}
        {[0.4, 0.58, 0.76].map((s, j) => {
          const n = at(s);
          return flower(n.x + (j % 2 ? -10 : 10), n.y + 2, j);
        })}
      </g>
    );
  }
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${g})`} opacity={smoothstep(0.01, 0.1, grow)}>
      {dull > 0.4 && <ellipse cx={0} cy={2} rx={6} ry={3} fill={C.soilDeep} opacity={0.4} />}
      {body}
    </g>
  );
};

/** y of FieldSoil's curved far edge at x (it follows the Scene ground curve). */
export function fieldEdgeY(x: number, yBack = 812) {
  const P = [[-40, yBack - 4], [260, yBack - 30], [760, yBack - 12], [1120, yBack - 28]];
  const at = (t: number) => {
    const m = 1 - t;
    const c = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
    return [0, 1].map(k => c.reduce((s, w, i) => s + w * P[i][k], 0));
  };
  let prev = at(0);
  if (x <= prev[0]) return prev[1];
  for (let i = 1; i <= 48; i++) {
    const cur = at(i / 48);
    if (cur[0] >= x) return lerp(prev[1], cur[1], (x - prev[0]) / (cur[0] - prev[0]));
    prev = cur;
  }
  return prev[1];
}

export interface CropSpot { x: number; y: number; kind: ManureKind; seed: number; row: number; depth: number }

/**
 * Positions for a mixed cover crop over a strip (x1..x2), from the back line
 * (yBack) to the front line (yFront), in `rows` rows, sorted back to front.
 * depth 0 = back row … 1 = front row.
 */
export function cropSpots(x1: number, x2: number, yBack: number, yFront: number, rows: number, perRow: number, seed = 0, kinds: ManureKind[] = MANURE_KINDS): CropSpot[] {
  const out: CropSpot[] = [];
  for (let r = 0; r < rows; r++) {
    const depth = rows === 1 ? 1 : r / (rows - 1);
    for (let i = 0; i < perRow; i++) {
      const k = r * perRow + i + seed * 1000;
      const u = (i + 0.2 + rand(k + 5300) * 0.6) / perRow;
      const x = lerp(x1, x2, u);
      out.push({
        x,
        // the back rows follow the curved far edge of the field
        y: lerp(yBack, yFront, depth) + (fieldEdgeY(x, yBack) - yBack) * (1 - depth) + (rand(k + 5310) - 0.5) * 14,
        kind: kinds[Math.floor(rand(k + 5320) * kinds.length)],
        seed: k,
        row: r,
        depth,
      });
    }
  }
  return out.sort((a, b) => a.y - b.y);
}

/**
 * A green under-carpet (the low, dense leaf layer) over (x1..x2, yTop..yBottom);
 * cover 0..1. Its top follows FieldSoil's far edge when yTop is the field's yBack.
 */
export const LeafCarpet: React.FC<{ id: string; x1: number; x2: number; yTop: number; yBottom: number; cover: number; seed?: number; dull?: number }> = ({
  id, x1, x2, yTop, yBottom, cover, seed = 0, dull = 0,
}) => {
  const n = Math.round((x2 - x1) / 18);
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const x = lerp(x1, x2, i / n);
    return `${i ? 'L' : 'M'} ${x.toFixed(1)} ${(fieldEdgeY(x, yTop) - (6 + 8 * rand(i + seed + 5400)) * cover).toFixed(1)}`;
  }).join(' ');
  const col = mixColor('#3d6b2c', MULCH, dull);
  const col2 = mixColor('#5d8f3e', '#b8a462', dull);
  return (
    <g opacity={smoothstep(0, 0.15, cover)}>
      <defs>
        <linearGradient id={`${id}-carpet`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={col2} />
          <stop offset="1" stopColor={col} />
        </linearGradient>
      </defs>
      {/* the solid layer only closes over the soil late; early on it is loose leaves */}
      <path d={`${pts} L ${x2} ${yBottom} L ${x1} ${yBottom} Z`} fill={`url(#${id}-carpet)`} opacity={smoothstep(0.35, 1, cover)} />
      {Array.from({ length: Math.round(n * 2.2) }, (_, i) => {
        const lx = lerp(x1, x2, rand(i + seed + 5410));
        const ly = lerp(fieldEdgeY(lx, yTop) + 6, yBottom, rand(i + seed + 5420));
        const s = (5 + rand(i + seed + 5430) * 7) * cover;
        return <ellipse key={i} cx={lx} cy={ly} rx={s * 1.6} ry={s} fill={i % 3 ? col2 : mixColor('#8dbf5a', '#d2bd76', dull)} opacity={0.6 * cover} transform={`rotate(${(rand(i + seed + 5440) - 0.5) * 70} ${lx} ${ly})`} />;
      })}
    </g>
  );
};

// ── Weather ─────────────────────────────────────────────────────────────────

/** A soft cloud of puffs. (x, y) = the flat bottom centre; tone: 'rain' grey-blue or 'fair' warm white. */
export const Cloud: React.FC<{ id: string; x: number; y: number; w?: number; tone?: 'rain' | 'fair'; seed?: number; opacity?: number }> = ({
  id, x, y, w = 360, tone = 'fair', seed = 0, opacity = 1,
}) => {
  const { p } = useLoop();
  const [hi, lo] = tone === 'rain' ? ['#c9cfd6', '#8a95a3'] : ['#fffaf0', '#ecdcc0'];
  const dx = wave(p, 1, rand(seed + 5500)) * 10;
  // [u, v, r]: centre (fractions of w, v up from the base) and radius
  const puffs = [
    [-0.3, 0.13, 0.15], [-0.12, 0.24, 0.22], [0.08, 0.28, 0.24], [0.26, 0.2, 0.18], [0.38, 0.11, 0.12],
    [-0.4, 0.07, 0.09], [-0.18, 0.08, 0.12], [0.02, 0.08, 0.13], [0.2, 0.08, 0.12],
  ];
  return (
    <g transform={`translate(${x + dx} ${y})`} opacity={opacity}>
      <defs>
        <radialGradient id={`${id}-cl`} cx="0.4" cy="0.3" r="0.75">
          <stop offset="0" stopColor={hi} />
          <stop offset="1" stopColor={lo} />
        </radialGradient>
      </defs>
      <g filter="url(#soft)">
        {puffs.map(([u, v, r], i) => (
          <circle key={i} cx={u * w} cy={-v * w} r={r * w * (0.92 + 0.12 * rand(seed + i + 5510))} fill={`url(#${id}-cl)`} />
        ))}
      </g>
    </g>
  );
};

/**
 * Rain: slanted streaks falling through area [x, y, w, h], each ending in a
 * small splash ring at the bottom. cycles = falls per loop (integer → seamless).
 */
export const Rain: React.FC<{
  area: [number, number, number, number]; count?: number; cycles?: number; slant?: number; length?: number; opacity?: number; color?: string; splash?: boolean; seed?: number; width?: number;
}> = ({ area, count = 40, cycles = 3, slant = -0.18, length = 46, opacity = 0.6, color = '#dfeaf2', splash = true, seed = 0, width = 3 }) => {
  const { p } = useLoop();
  const [ax, ay, aw, ah] = area;
  const FALL = 0.86;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const t = fract(p * cycles + rand(i + seed + 5600));
        const x0 = ax + rand(i + seed + 5610) * aw;
        const yEnd = ay + ah - rand(i + seed + 5620) * ah * 0.12;
        if (t < FALL) {
          const u = t / FALL;
          const y = lerp(ay - length, yEnd, u);
          const x = x0 + slant * (y - ay);
          return <line key={i} x1={x} y1={y - length} x2={x + slant * length} y2={y} stroke={color} strokeWidth={width} strokeLinecap="round" opacity={opacity * Math.min(1, u * 5)} />;
        }
        if (!splash) return null;
        const v = (t - FALL) / (1 - FALL);
        const x = x0 + slant * (yEnd - ay) + slant * length;
        return <ellipse key={i} cx={x} cy={yEnd} rx={4 + 12 * v} ry={1.5 + 3.5 * v} fill="none" stroke={color} strokeWidth={2} opacity={opacity * (1 - v)} />;
      })}
    </g>
  );
};

// ── Bees ────────────────────────────────────────────────────────────────────

/** A small honeybee, wings a-blur. (x, y) = body centre; angle in degrees (0 = facing right). */
export const Bee: React.FC<{ x: number; y: number; angle?: number; scale?: number; seed?: number }> = ({ x, y, angle = 0, scale = 1, seed = 0 }) => {
  const { p } = useLoop();
  const flap = wave(p, 45, rand(seed + 5700));
  const flip = Math.abs(((angle % 360) + 360) % 360 - 180) < 90;
  return (
    <g transform={`translate(${x} ${y}) rotate(${flip ? angle - 180 : angle}) scale(${flip ? -scale : scale} ${scale})`}>
      <ellipse cx={0} cy={10} rx={14} ry={4} fill="#2a1708" opacity={0.12} />
      <g transform={`rotate(${-20 + 25 * flap} -2 -6)`}>
        <ellipse cx={-6} cy={-18} rx={8} ry={14} fill="#ffffff" opacity={0.6} transform="rotate(-25 -6 -18)" />
      </g>
      <ellipse cx={-4} cy={0} rx={16} ry={10} fill="#f2b632" />
      <path d="M -10 -9 Q -12 0 -10 9" stroke="#3a2a14" strokeWidth={4} fill="none" />
      <path d="M -2 -10 Q -4 0 -2 10" stroke="#3a2a14" strokeWidth={4} fill="none" />
      <path d="M -18 -2 L -24 0 L -18 2 Z" fill="#3a2a14" />
      <circle cx={14} cy={-1} r={7.5} fill="#3a2a14" />
      <circle cx={16.5} cy={-3} r={1.8} fill="#ffffff" opacity={0.8} />
      <path d="M 18 -6 q 4 -8 10 -9 M 16 -7 q 1 -9 6 -12" stroke="#3a2a14" strokeWidth={1.6} fill="none" />
      <g transform={`rotate(${-10 - 25 * flap} 0 -6)`}>
        <ellipse cx={0} cy={-20} rx={9} ry={16} fill="#ffffff" opacity={0.75} stroke="#c9d8e0" strokeWidth={1} transform="rotate(-15 0 -20)" />
      </g>
    </g>
  );
};

// ── Tools + hands ───────────────────────────────────────────────────────────

/**
 * A scythe: long wooden snath with two grips, a curved steel blade. (x, y) =
 * the heel where blade and snath meet (near the ground); the blade reaches
 * left along the ground, the snath rises to the upper right. rotate tilts it.
 */
export const Scythe: React.FC<{ x: number; y: number; rotate?: number; scale?: number }> = ({ x, y, rotate = 0, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    {/* snath */}
    <path d="M 0 0 C 60 -160 120 -330 150 -470 S 210 -640 250 -720" stroke={C.woodLight} strokeWidth={16} strokeLinecap="round" fill="none" />
    <path d="M -4 -4 C 56 -164 116 -334 146 -474 S 206 -644 246 -724" stroke={C.woodDark} strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.3} />
    {/* grips */}
    <path d="M 120 -320 l 70 -14" stroke={C.wood} strokeWidth={14} strokeLinecap="round" />
    <path d="M 226 -650 l 64 -6" stroke={C.wood} strokeWidth={14} strokeLinecap="round" />
    {/* ring + blade */}
    <rect x={-14} y={-14} width={28} height={22} rx={5} fill="#5d6469" />
    <path d="M 4 0 C -90 -6 -220 -2 -340 26 C -230 4 -110 14 2 16 Z" fill="#8d949a" />
    <path d="M 4 0 C -90 -6 -220 -2 -340 26" stroke="#d8dee2" strokeWidth={3} fill="none" />
    <path d="M -40 8 C -120 6 -200 10 -280 20" stroke="#5d6469" strokeWidth={2} fill="none" opacity={0.6} />
  </g>
);

/**
 * A hand, palm up, from the lower left, holding a handful of mixed seeds.
 * close 0 open flat … 1 cupped. load 0..1 = how many seeds are in it.
 * (x, y) = the middle of the palm.
 */
export const SeedHand: React.FC<{ x: number; y: number; close: number; load: number; scale?: number; rotate?: number }> = ({ x, y, close, load, scale = 1, rotate = 0 }) => {
  const fingers = [
    { px: 92, py: -6, len: 92, w: 28 },
    { px: 84, py: 14, len: 100, w: 29 },
    { px: 72, py: 32, len: 92, w: 28 },
    { px: 58, py: 48, len: 76, w: 25 },
  ];
  const n = Math.round(18 * load);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <path d="M -360 190 C -270 150 -170 100 -100 70 L -60 130 C -140 170 -250 230 -340 270 Z" fill={SKIN_DARK} />
      <path d="M -350 210 C -300 186 -250 166 -210 150 L -186 226 C -230 246 -280 266 -330 290 Z" fill="#8a6a9a" opacity={0.85} />
      <path d="M -120 40 C -110 -10 -40 -30 40 -24 C 90 -20 112 10 104 44 C 96 84 50 104 -10 104 C -70 104 -126 84 -120 40 Z" fill={SKIN} filter="url(#shadow)" />
      <path d="M -90 50 C -40 64 30 64 80 40" stroke={SKIN_DARK} strokeWidth={4} fill="none" opacity={0.5} />
      {/* the handful of seeds */}
      {Array.from({ length: n }, (_, i) => {
        const a = rand(i + 5800) * Math.PI;
        const r = rand(i + 5810) * 70;
        return <ManureSeed key={i} x={-10 + Math.cos(a) * r} y={-22 - Math.sin(a) * r * 0.45 - rand(i + 5820) * 12} i={i} scale={1.1} />;
      })}
      <g transform={`translate(-78 4) rotate(${-100 + 50 * close})`}>
        <rect x={-18} y={-18} width={92} height={36} rx={18} fill={SKIN} stroke={SKIN_DARK} strokeWidth={2} />
      </g>
      {fingers.map((f, i) => {
        const a = -10 - close * (110 - i * 6);
        return (
          <g key={i} transform={`translate(${f.px} ${f.py}) rotate(${a})`}>
            <rect x={-f.w / 2} y={-f.w / 2} width={f.len} height={f.w} rx={f.w / 2} fill={i % 2 ? SKIN : '#e8b08a'} stroke={SKIN_DARK} strokeWidth={2} />
            <line x1={f.len * 0.45} y1={-f.w / 2 + 4} x2={f.len * 0.45} y2={f.w / 2 - 4} stroke={SKIN_DARK} strokeWidth={2} opacity={0.5} />
          </g>
        );
      })}
    </g>
  );
};

/** A low wooden bowl, (x, y) = rim centre. Draw `part="back"` before the contents, `"front"` after. */
export const WoodBowl: React.FC<{ x: number; y: number; w?: number; part: 'back' | 'front' }> = ({ x, y, w = 260, part }) => {
  if (part === 'back') return <ellipse cx={x} cy={y} rx={w / 2} ry={w * 0.14} fill="#4a2e16" />;
  return (
    <g filter="url(#shadow)">
      <path d={`M ${x - w / 2} ${y} Q ${x - w * 0.46} ${y + w * 0.38} ${x} ${y + w * 0.4} Q ${x + w * 0.46} ${y + w * 0.38} ${x + w / 2} ${y} Q ${x} ${y + w * 0.14} ${x - w / 2} ${y} Z`} fill={C.wood} />
      <path d={`M ${x - w * 0.4} ${y + w * 0.12} Q ${x - w * 0.3} ${y + w * 0.32} ${x - w * 0.05} ${y + w * 0.36}`} stroke={C.woodLight} strokeWidth={6} fill="none" opacity={0.6} strokeLinecap="round" />
      <path d={`M ${x - w / 2} ${y} Q ${x} ${y + w * 0.14} ${x + w / 2} ${y}`} stroke={C.woodLight} strokeWidth={8} fill="none" strokeLinecap="round" />
    </g>
  );
};

/**
 * A bare, worked soil field filling the ground from yBack (its far edge, which
 * follows the Scene ground curve) to the bottom of the frame, in soft
 * perspective: crumbs grow toward the front. raked(x) 0..1 draws fine rake
 * lines where the rake has passed; wet darkens it.
 */
export const FieldSoil: React.FC<{ id: string; yBack?: number; raked?: (x: number) => number; wet?: number }> = ({ id, yBack = 812, raked, wet = 0 }) => {
  const y = yBack;
  const edge = `M -40 ${y - 4} C 260 ${y - 30} 760 ${y - 12} 1120 ${y - 28}`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-field`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8a6542" />
          <stop offset="0.35" stopColor={C.soil} />
          <stop offset="1" stopColor="#3a2614" />
        </linearGradient>
      </defs>
      <path d={`${edge} L 1120 1120 L -40 1120 Z`} fill={`url(#${id}-field)`} />
      {wet > 0 && <path d={`${edge} L 1120 1120 L -40 1120 Z`} fill={C.soilWet} opacity={wet * 0.4} />}
      {/* soft furrows across the field */}
      {Array.from({ length: 9 }, (_, r) => {
        const d = (r + 1) / 10;
        const fy = lerp(y - 6, 1100, d * d);
        return <path key={r} d={`M -40 ${fy} C 300 ${fy - 22 * (1 - d)} 760 ${fy - 8 * (1 - d)} 1120 ${fy - 20 * (1 - d)}`} stroke="#2e1e10" strokeWidth={2 + 5 * d} fill="none" opacity={0.18} />;
      })}
      {Array.from({ length: 150 }, (_, i) => {
        const d = rand(i + 5900);
        const cy = lerp(y, 1090, d * d);
        const cx = rand(i + 5910) * 1080;
        return <ellipse key={i} cx={cx} cy={cy} rx={(1.5 + 4 * d) * (0.7 + rand(i + 5920) * 0.6)} ry={(1 + 2.6 * d)} fill={i % 3 ? '#2e1e10' : '#9a7350'} opacity={0.55} />;
      })}
      {raked && Array.from({ length: 70 }, (_, i) => {
        const d = rand(i + 5930);
        const cy = lerp(y + 10, 1080, d);
        const cx = rand(i + 5940) * 1080;
        const len = 30 + 50 * d;
        const o = raked(cx);
        return o > 0.01 ? <line key={i} x1={cx - len / 2} y1={cy} x2={cx + len / 2} y2={cy - 2} stroke="#2a1a0c" strokeWidth={1.5 + 2 * d} strokeLinecap="round" opacity={0.4 * o} /> : null;
      })}
    </g>
  );
};
