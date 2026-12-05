import React from 'react';
import { C } from './palette';
import { TAU, clamp01, lerp, rand, smoothstep, useLoop, wave } from './loop';
import { SKIN, SKIN_DARK } from './Garden';

// ── Sowing kit: plant-part symbols, seeds, seed packets, a wooden table, a
//    soil cross-section, germinating / emerging seedlings and a patting hand ──

export type PlantPart = 'root' | 'leaf' | 'flower' | 'fruit';

/** The app calendar's flower-day colour (web/src/components/calendar/taskStyles.ts). */
const FLOWER = '#C884C8';

/** Soft background + ring colour per plant part (calendar days, packet art). */
export const PART_TINT: Record<PlantPart, { bg: string; ring: string }> = {
  root:   { bg: '#f3dfc2', ring: '#b8703a' },
  leaf:   { bg: '#e3edc9', ring: C.leaf },
  flower: { bg: '#f0e0f0', ring: FLOWER },
  fruit:  { bg: '#f7dccb', ring: '#cf5a3e' },
};

/** The four icons, drawn in a 140×140 box centred on (0, 0). No text. */
const SymbolShape: React.FC<{ kind: PlantPart }> = ({ kind }) => {
  switch (kind) {
    case 'root':
      return (
        <g>
          <path d="M -2 -26 C -10 -40 -24 -46 -28 -60 C -12 -58 -4 -44 -2 -26 Z" fill={C.leaf} />
          <path d="M 0 -26 C -2 -42 4 -54 2 -68 C 14 -56 10 -40 0 -26 Z" fill={C.leafLight} />
          <path d="M 2 -26 C 10 -38 22 -44 28 -58 C 14 -56 6 -42 2 -26 Z" fill={C.leaf} />
          <path d="M -24 -22 C -26 6 -10 36 0 62 C 10 36 26 6 24 -22 C 12 -31 -12 -31 -24 -22 Z" fill="#e47b2e" />
          <path d="M -13 -17 C -15 5 -7 28 -1 46" stroke="#f7a860" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.8} />
          {[[-20, -6, -9, -4], [10, 4, 21, 2], [-16, 18, -6, 17], [6, 32, 13, 30]].map(([a, b, c, d], i) => (
            <line key={i} x1={a} y1={b} x2={c} y2={d} stroke="#b4561c" strokeWidth={3} strokeLinecap="round" />
          ))}
        </g>
      );
    case 'leaf':
      return (
        <g transform="rotate(-18)">
          <path d="M 0 58 L 0 30" stroke={C.leafDeep} strokeWidth={6} strokeLinecap="round" />
          <path d="M 0 36 C -46 14 -42 -38 0 -62 C 42 -38 46 14 0 36 Z" fill={C.leaf} />
          <path d="M 0 36 C -46 14 -42 -38 0 -62 Z" fill={C.leafLight} opacity={0.55} />
          <path d="M 0 34 L 0 -52" stroke={C.leafDeep} strokeWidth={3.5} strokeLinecap="round" />
          {[-30, -10, 10].map(k => (
            <g key={k} stroke={C.leafDeep} strokeWidth={2.5} strokeLinecap="round" opacity={0.75}>
              <line x1={0} y1={k} x2={-22} y2={k - 16} />
              <line x1={0} y1={k} x2={22} y2={k - 16} />
            </g>
          ))}
        </g>
      );
    case 'flower':
      return (
        <g>
          <path d="M 0 30 Q 6 46 0 64" stroke={C.leaf} strokeWidth={6} strokeLinecap="round" fill="none" />
          {Array.from({ length: 5 }, (_, i) => (
            <g key={i} transform={`rotate(${i * 72})`}>
              <ellipse cx={0} cy={-30} rx={19} ry={29} fill={FLOWER} />
              <ellipse cx={0} cy={-24} rx={8} ry={16} fill="#9d5a9d" opacity={0.55} />
            </g>
          ))}
          <circle cx={0} cy={0} r={17} fill={C.amber} />
          {[0, 1, 2, 3, 4, 5].map(i => (
            <circle key={i} cx={8 * Math.cos((i * TAU) / 6)} cy={8 * Math.sin((i * TAU) / 6)} r={2.4} fill="#b8701e" />
          ))}
        </g>
      );
    case 'fruit':
      return (
        <g>
          <ellipse cx={0} cy={10} rx={48} ry={42} fill="#d9473a" />
          <path d="M -26 -20 C -40 4 -34 34 -10 48" stroke="#b5352a" strokeWidth={4} fill="none" opacity={0.6} />
          <path d="M 26 -20 C 40 4 34 34 10 48" stroke="#b5352a" strokeWidth={4} fill="none" opacity={0.6} />
          <ellipse cx={-18} cy={-6} rx={12} ry={8} fill="#f29a82" opacity={0.85} transform="rotate(-30 -18 -6)" />
          {Array.from({ length: 5 }, (_, i) => (
            <path key={i} d="M 0 -28 C 6 -34 16 -36 24 -32 C 16 -28 8 -26 0 -28 Z" fill={C.leaf} transform={`rotate(${i * 72 - 90} 0 -28) translate(0 0)`} />
          ))}
          <path d="M 0 -30 L 2 -48" stroke={C.leafDeep} strokeWidth={6} strokeLinecap="round" />
        </g>
      );
  }
};

/** A plant-part icon (root / leaf / flower / fruit) centred on (x, y), `size` px wide. */
export const PlantSymbol: React.FC<{ kind: PlantPart; x: number; y: number; size?: number; rotate?: number }> = ({ kind, x, y, size = 100, rotate = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${size / 140})`}>
    <SymbolShape kind={kind} />
  </g>
);

/** A round badge holding a plant-part icon; glow 0..1 adds an amber halo + ring. */
export const PartBadge: React.FC<{ id: string; kind: PlantPart; x: number; y: number; size?: number; glow?: number; opacity?: number }> = ({
  id, kind, x, y, size = 140, glow = 0, opacity = 1,
}) => {
  const r = size / 2;
  const t = PART_TINT[kind];
  return (
    <g opacity={opacity}>
      <defs>
        <radialGradient id={`${id}-halo`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.55" stopColor={C.amberGlow} stopOpacity="0.75" />
          <stop offset="1" stopColor={C.amberGlow} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}-bg`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="1" stopColor={t.bg} />
        </radialGradient>
      </defs>
      {glow > 0.01 && <circle cx={x} cy={y} r={r * 1.55} fill={`url(#${id}-halo)`} opacity={glow} />}
      <circle cx={x} cy={y} r={r} fill={`url(#${id}-bg)`} filter="url(#shadow)" />
      <circle cx={x} cy={y} r={r - 4} fill="none" stroke={t.ring} strokeWidth={5} opacity={0.55} />
      {glow > 0.01 && <circle cx={x} cy={y} r={r + 2} fill="none" stroke={C.amber} strokeWidth={7} opacity={glow} />}
      <PlantSymbol kind={kind} x={x} y={y} size={size * 0.72} />
    </g>
  );
};

// ── Seeds ───────────────────────────────────────────────────────────────────

export type SeedShape = 'bean' | 'round' | 'flat' | 'grain';

const SEED_PATH: Record<SeedShape, string> = {
  bean: 'M -0.5 0 C -0.5 -0.32 -0.25 -0.34 0 -0.3 C 0.25 -0.34 0.5 -0.32 0.5 0 C 0.5 0.3 0.3 0.32 0.08 0.21 Q 0 0.17 -0.08 0.21 C -0.3 0.32 -0.5 0.3 -0.5 0 Z',
  round: 'M -0.5 0 A 0.5 0.5 0 1 1 0.5 0 A 0.5 0.5 0 1 1 -0.5 0 Z',
  flat: 'M -0.5 0 C -0.5 -0.24 0.18 -0.3 0.5 0 C 0.18 0.3 -0.5 0.24 -0.5 0 Z',
  grain: 'M -0.5 0 C -0.5 -0.2 -0.2 -0.24 0 -0.24 C 0.2 -0.24 0.5 -0.2 0.5 0 C 0.5 0.2 0.2 0.24 0 0.24 C -0.2 0.24 -0.5 0.2 -0.5 0 Z',
};

/** A single seed, `size` px long, centred on (x, y). */
export const Seed: React.FC<{ x: number; y: number; size: number; rotate?: number; shape?: SeedShape; color?: string; opacity?: number }> = ({
  x, y, size, rotate = 0, shape = 'bean', color = '#c79a5b', opacity = 1,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${size})`} opacity={opacity}>
    <path d={SEED_PATH[shape]} fill={color} />
    <path d={SEED_PATH[shape]} fill="#2a1708" opacity={0.18} transform="translate(0 0.06) scale(0.96)" style={{ mixBlendMode: 'multiply' }} />
    <ellipse cx={-0.14} cy={-0.1} rx={0.2} ry={0.08} fill="#ffffff" opacity={0.4} />
    {shape === 'bean' && <ellipse cx={0} cy={0.16} rx={0.07} ry={0.035} fill="#f3e6c8" opacity={0.9} />}
  </g>
);

/**
 * A paper seed packet seen from above, centred on (x, y): crimped top, a
 * coloured band, a picture window with a plant-part icon and a row of seeds
 * along the bottom. No text. lift 0..1 raises it toward the camera (bigger,
 * softer shadow); glow adds an amber outline.
 */
export const SeedPacket: React.FC<{
  id: string; x: number; y: number; kind: PlantPart; w?: number; h?: number; rotate?: number; lift?: number; glow?: number; seed?: SeedShape;
}> = ({ id, x, y, kind, w = 210, h = 280, rotate = 0, lift = 0, glow = 0, seed = 'bean' }) => {
  const t = PART_TINT[kind];
  const s = 1 + 0.18 * lift;
  // zigzag lower edge of the seal, right to left
  const crimp = Array.from({ length: 15 }, (_, i) => {
    const u = 1 - i / 14;
    return `L ${-w / 2 + w * u} ${-h / 2 + 30 + (i % 2 ? 6 : 0)}`;
  }).join(' ');
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s})`}>
      <defs>
        <linearGradient id={`${id}-paper`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6ebd0" />
          <stop offset="1" stopColor="#e4d2ab" />
        </linearGradient>
      </defs>
      {/* shadow on the table: further and softer the higher it is */}
      <rect x={-w / 2 + 6 + lift * 26} y={-h / 2 + 12 + lift * 40} width={w} height={h} rx={10} fill="#2a1708" opacity={0.34 - 0.12 * lift} filter="url(#softer)" />
      {glow > 0.01 && <rect x={-w / 2 - 9} y={-h / 2 - 9} width={w + 18} height={h + 18} rx={16} fill="none" stroke={C.amberGlow} strokeWidth={10} opacity={glow} filter="url(#soft)" />}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} fill={`url(#${id}-paper)`} />
      {/* crimped top seal */}
      <path d={`M ${-w / 2} ${-h / 2 + 10} Q ${-w / 2} ${-h / 2} ${-w / 2 + 10} ${-h / 2} L ${w / 2 - 10} ${-h / 2} Q ${w / 2} ${-h / 2} ${w / 2} ${-h / 2 + 10} ${crimp} Z`} fill={t.ring} opacity={0.85} />
      {Array.from({ length: 13 }, (_, i) => (
        <line key={i} x1={-w / 2 + 12 + i * ((w - 24) / 12)} y1={-h / 2 + 6} x2={-w / 2 + 12 + i * ((w - 24) / 12)} y2={-h / 2 + 24} stroke="#000" strokeWidth={2} opacity={0.12} />
      ))}
      {/* picture window */}
      <rect x={-w / 2 + 18} y={-h / 2 + 50} width={w - 36} height={h - 120} rx={12} fill={t.bg} stroke={t.ring} strokeWidth={4} strokeOpacity={0.5} />
      <PlantSymbol kind={kind} x={0} y={-h / 2 + 50 + (h - 120) / 2} size={Math.min(w - 50, h - 130) * 0.95} />
      {/* a row of seeds where the label would be */}
      {Array.from({ length: 5 }, (_, i) => (
        <Seed key={i} x={-w * 0.3 + i * (w * 0.15)} y={h / 2 - 36} size={20} rotate={(rand(i + 1700) - 0.5) * 60} shape={seed} color={t.ring} opacity={0.75} />
      ))}
      {/* side seams */}
      <line x1={-w / 2 + 7} y1={-h / 2 + 34} x2={-w / 2 + 7} y2={h / 2 - 8} stroke="#b59b6c" strokeWidth={2} opacity={0.5} />
      <line x1={w / 2 - 7} y1={-h / 2 + 34} x2={w / 2 - 7} y2={h / 2 - 8} stroke="#b59b6c" strokeWidth={2} opacity={0.5} />
    </g>
  );
};

// ── Surfaces ─────────────────────────────────────────────────────────────────

const PLANK = ['#b07a46', '#a26e3d', '#b9854f', '#9a6738', '#ad7744', '#a8733f', '#b4804b'];

/** A wooden table top seen from above, filling (x, y, w, h), with a warm light pool. */
export const WoodTable: React.FC<{ id: string; x?: number; y?: number; w?: number; h?: number; plank?: number; light?: { x: number; y: number } }> = ({
  id, x = 0, y = 0, w = 1080, h = 1080, plank = 168, light = { x: 700, y: 320 },
}) => {
  const rows = Math.ceil(h / plank);
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-pool`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#fff1cf" stopOpacity="0.38" />
          <stop offset="1" stopColor="#fff1cf" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-clip`}><rect x={x} y={y} width={w} height={h} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        {Array.from({ length: rows }, (_, r) => {
          const py = y + r * plank;
          const seam = x + rand(r + 1800) * w;
          return (
            <g key={r}>
              <rect x={x} y={py} width={w} height={plank} fill={PLANK[r % PLANK.length]} />
              {Array.from({ length: 6 }, (_, k) => {
                const gy = py + 14 + (k + rand(r * 7 + k + 1810)) * ((plank - 28) / 6);
                const amp = 4 + rand(r * 7 + k + 1820) * 8;
                const ph = rand(r * 7 + k + 1830) * 300;
                return (
                  <path key={k} d={`M ${x - 20} ${gy} C ${x + 200 + ph} ${gy - amp} ${x + 500 + ph} ${gy + amp} ${x + w + 20} ${gy - amp * 0.5}`} stroke="#6e4321" strokeWidth={2} fill="none" opacity={0.22} />
                );
              })}
              {rand(r + 1840) > 0.45 && (
                <g transform={`translate(${x + rand(r + 1850) * w} ${py + plank * (0.3 + rand(r + 1860) * 0.4)})`}>
                  <ellipse rx={22} ry={9} fill="#6e4321" opacity={0.35} />
                  <ellipse rx={36} ry={15} fill="none" stroke="#6e4321" strokeWidth={2} opacity={0.2} />
                </g>
              )}
              <line x1={seam} y1={py} x2={seam} y2={py + plank} stroke="#4a2e15" strokeWidth={4} opacity={0.5} />
              <rect x={x} y={py + plank - 5} width={w} height={5} fill="#4a2e15" opacity={0.55} />
              <rect x={x} y={py} width={w} height={3} fill="#e0b27a" opacity={0.35} />
            </g>
          );
        })}
      </g>
      <circle cx={light.x} cy={light.y} r={620} fill={`url(#${id}-pool)`} />
    </g>
  );
};

/**
 * Soil in cross-section from a surface line down to the bottom of the frame:
 * dark topsoil, brown middle, ochre subsoil with stones. `top(x)` gives the
 * surface (defaults to a flat line at `y`). `scroll` slides the texture left
 * (seamless when it changes by a multiple of 600 px per loop).
 */
export const SoilSection: React.FC<{ id: string; y: number; top?: (x: number) => number; scroll?: number; grass?: boolean }> = ({
  id, y, top, scroll = 0, grass = true,
}) => {
  const { p } = useLoop();
  const TILE = 600;
  const off = ((scroll % TILE) + TILE) % TILE;
  const surf = top ?? (() => y);
  const pts: string[] = [];
  for (let sx = -20; sx <= 1100; sx += 10) pts.push(`${sx === -20 ? 'M' : 'L'} ${sx} ${surf(sx).toFixed(1)}`);
  const outline = `${pts.join(' ')} L 1100 1100 L -20 1100 Z`;
  const tiled = (n: number, seed: number, draw: (x: number, i: number) => React.ReactNode) =>
    [0, 1, 2].flatMap(t => Array.from({ length: n }, (_, i) => draw(rand(i + seed) * TILE + t * TILE - off - 60, i + t * 1000)));
  return (
    <g>
      <defs>
        <clipPath id={`${id}-clip`}><path d={outline} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <rect x={-20} y={y - 120} width={1120} height={380} fill="#3d2814" />
        <rect x={-20} y={y + 260} width={1120} height={220} fill="#6e4c2b" />
        <rect x={-20} y={y + 480} width={1120} height={600} fill="#a8804f" />
        <path d={`M -20 ${y + 260} Q 540 ${y + 274} 1100 ${y + 256}`} stroke="#2a1a0c" strokeWidth={3} opacity={0.35} fill="none" />
        <path d={`M -20 ${y + 480} Q 540 ${y + 470} 1100 ${y + 486}`} stroke="#5a3d20" strokeWidth={3} opacity={0.35} fill="none" />
        {tiled(34, 1900, (cx, i) => (
          <circle key={`c${i}`} cx={cx} cy={y - 40 + rand((i % 1000) + 1910) * 290} r={2 + rand((i % 1000) + 1920) * 3.5} fill={i % 2 ? '#24160a' : '#5a3d20'} opacity={0.7} />
        ))}
        {tiled(10, 1930, (cx, i) => (
          <circle key={`m${i}`} cx={cx} cy={y + 280 + rand((i % 1000) + 1940) * 180} r={2 + rand((i % 1000) + 1950) * 3} fill="#4e3319" opacity={0.6} />
        ))}
        {tiled(7, 1960, (cx, i) => (
          <ellipse key={`s${i}`} cx={cx} cy={y + 510 + rand((i % 1000) + 1970) * 200} rx={14 + rand((i % 1000) + 1980) * 16} ry={9 + rand((i % 1000) + 1990) * 8} fill="#cdb48a" opacity={0.85} />
        ))}
      </g>
      {grass && Array.from({ length: 46 }, (_, i) => {
        const gx = (i + 0.5) * (1080 / 46) + (rand(i + 2000) - 0.5) * 10;
        const gy = surf(gx);
        const hgt = 14 + rand(i + 2010) * 22;
        const sway = wave(p, 1, rand(i + 2020)) * 5;
        return <path key={i} d={`M ${gx} ${gy + 2} Q ${gx + sway} ${gy - hgt * 0.6} ${gx + sway * 1.6} ${gy - hgt}`} stroke={i % 2 ? C.leaf : C.moss} strokeWidth={4} strokeLinecap="round" fill="none" />;
      })}
    </g>
  );
};

// ── Seedlings ────────────────────────────────────────────────────────────────

/**
 * A seed germinating on a flat surface, seen from above (paper towel, tray).
 * grow 0..1: the seed swells, a white root pushes out and curls, root hairs
 * appear, then a pale shoot with two small seed leaves. `angle` turns it.
 */
export const Germinating: React.FC<{ x: number; y: number; grow: number; angle?: number; size?: number; flip?: boolean; color?: string }> = ({
  x, y, grow, angle = 0, size = 40, flip = false, color = '#c79a5b',
}) => {
  const g = clamp01(grow);
  const swell = 1 + 0.14 * smoothstep(0, 0.25, g);
  const root = smoothstep(0.12, 0.78, g);
  const hairs = smoothstep(0.55, 0.95, g);
  const shoot = smoothstep(0.5, 0.9, g);
  const coty = smoothstep(0.72, 1, g);
  const s0 = size * 0.42;
  const L = size * 2.3 * root;
  const sideY = flip ? -1 : 1;
  const rootPt = (u: number) => {
    // quadratic from the seed end, curling to one side
    const p0 = { x: s0, y: 0 };
    const p1 = { x: s0 + L * 0.65, y: sideY * L * 0.06 };
    const p2 = { x: s0 + L * 0.85, y: sideY * L * 0.55 };
    const a = (1 - u) * (1 - u);
    const b = 2 * u * (1 - u);
    const c = u * u;
    return { x: a * p0.x + b * p1.x + c * p2.x, y: a * p0.y + b * p1.y + c * p2.y };
  };
  const r2 = rootPt(1);
  const Lsh = size * 1.3 * shoot;
  const tip = { x: s0 - Lsh * 0.15, y: -sideY * Lsh };
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      {root > 0.01 && (
        <g>
          <path d={`M ${s0} 0 Q ${s0 + L * 0.65} ${sideY * L * 0.06} ${r2.x} ${r2.y}`} stroke="#d9caa4" strokeWidth={size * 0.24} strokeLinecap="round" fill="none" />
          <path d={`M ${s0} 0 Q ${s0 + L * 0.65} ${sideY * L * 0.06} ${r2.x} ${r2.y}`} stroke="#f7f0dc" strokeWidth={size * 0.17} strokeLinecap="round" fill="none" />
          {hairs > 0.01 && Array.from({ length: 18 }, (_, i) => {
            const u = 0.35 + (i / 17) * 0.55;
            const pt = rootPt(u);
            const nxt = rootPt(Math.min(1, u + 0.02));
            const dx = nxt.x - pt.x;
            const dy = nxt.y - pt.y;
            const len = Math.hypot(dx, dy) || 1;
            const side = i % 2 ? 1 : -1;
            const hl = size * (0.14 + rand(i + 2100) * 0.12) * hairs;
            return <line key={i} x1={pt.x} y1={pt.y} x2={pt.x + (-dy / len) * hl * side} y2={pt.y + (dx / len) * hl * side} stroke="#fffaf0" strokeWidth={1.6} opacity={0.85 * hairs} />;
          })}
        </g>
      )}
      {shoot > 0.01 && (
        <path d={`M ${s0 * 0.8} ${-sideY * size * 0.08} Q ${s0 + Lsh * 0.25} ${-sideY * Lsh * 0.6} ${tip.x} ${tip.y}`} stroke="#b9cf7c" strokeWidth={size * 0.15} strokeLinecap="round" fill="none" />
      )}
      <g transform={`scale(${swell})`}>
        <Seed x={0} y={0} size={size} shape="bean" color={color} />
        {root > 0.02 && <path d={`M ${size * 0.36} ${-size * 0.08} L ${size * 0.12} ${size * 0.02}`} stroke="#6e4321" strokeWidth={1.8} opacity={0.6} />}
      </g>
      {coty > 0.01 && (
        <g transform={`translate(${tip.x} ${tip.y})`}>
          <ellipse cx={-size * 0.22 * coty} cy={-sideY * size * 0.06 * coty} rx={size * 0.3 * coty} ry={size * 0.16 * coty} fill={C.leafLight} transform={`rotate(${-20 * sideY})`} />
          <ellipse cx={size * 0.22 * coty} cy={-sideY * size * 0.06 * coty} rx={size * 0.3 * coty} ry={size * 0.16 * coty} fill="#a7cf6a" transform={`rotate(${20 * sideY})`} />
        </g>
      )}
    </g>
  );
};

/**
 * A seedling breaking the soil surface, side view. (x, y) = the soil surface.
 * grow 0..1: the soil bulges and cracks, a hooked stem pushes up, then it
 * straightens, sheds its seed coat and opens two seed leaves.
 */
export const Emerging: React.FC<{ id: string; x: number; y: number; grow: number; scale?: number; seed?: number }> = ({ id, x, y, grow, scale = 1, seed = 0 }) => {
  const { p } = useLoop();
  const g = clamp01(grow);
  const mound = smoothstep(0, 0.3, g);
  const H = 80 * smoothstep(0.2, 0.55, g);
  const t = smoothstep(0.55, 0.95, g);
  const sway = wave(p, 1, rand(seed + 2200)) * 3 * t;
  const tipX = 34 * (1 - t) + sway;
  const tipY = lerp(-H * 0.55, -100, t);
  const stem = `M 0 4 C 0 ${-H * 1.2 * (1 - t) - 60 * t} ${34 * (1 - t) + sway * 0.5} ${-H * 1.25 * (1 - t) - 82 * t} ${tipX} ${tipY}`;
  // seed leaves: hang down closed in the hook, then open out sideways
  const leafA = lerp(98, 198, t);
  const leafB = lerp(82, -18, t);
  const ls = 0.62 + 0.38 * t;
  const coat = 1 - smoothstep(0.55, 0.8, t);
  const coatFall = smoothstep(0.55, 0.95, t);
  const leaf = (a: number, fill: string) => (
    <path d={`M 0 0 C ${10 * ls} ${-13 * ls} ${34 * ls} ${-15 * ls} ${44 * ls} 0 C ${34 * ls} ${15 * ls} ${10 * ls} ${13 * ls} 0 0 Z`} fill={fill} transform={`rotate(${a})`} />
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <defs>
        {/* everything of the seedling below the surface stays hidden */}
        <clipPath id={`${id}-above`}><rect x={-160} y={-320} width={320} height={324} /></clipPath>
      </defs>
      {/* the bulge + cracks in the surface */}
      <ellipse cx={4} cy={2} rx={34 + 10 * mound} ry={4 + 10 * mound} fill="#5b3d22" />
      <ellipse cx={4} cy={0} rx={26 + 8 * mound} ry={2 + 8 * mound} fill="#6e4a2a" opacity={mound} />
      {mound > 0.05 && [-1, 1].map(side => (
        <path key={side} d={`M ${4 + side * 3} ${-7 * mound} l ${side * (10 + 4 * side)} ${3 + side} l ${side * 5} ${7}`} stroke="#24160a" strokeWidth={2} strokeLinecap="round" fill="none" opacity={0.6 * mound * (1 - t * 0.5)} />
      ))}
      {H > 1 && (
        <g clipPath={`url(#${id}-above)`}>
          <path d={stem} stroke="#7aa648" strokeWidth={9} strokeLinecap="round" fill="none" />
          <path d={stem} stroke="#b4d27a" strokeWidth={3} strokeLinecap="round" fill="none" opacity={0.6} transform="translate(-2 0)" />
          <g transform={`translate(${tipX} ${tipY})`}>
            {leaf(leafA, C.leafLight)}
            {leaf(leafB, C.leaf)}
            {coat > 0.01 && (
              <g transform={`translate(${coatFall * 30} ${coatFall * 60}) rotate(${coatFall * 80})`} opacity={coat}>
                <path d="M -12 14 C -14 34 14 34 12 14 Z" fill="#a77a45" transform={`rotate(${-10 + 10 * t})`} />
              </g>
            )}
          </g>
        </g>
      )}
      {/* crumbs pushed aside */}
      {[0, 1, 2, 3].map(i => (
        <circle key={i} cx={4 + (i < 2 ? -1 : 1) * (14 + 10 * (i % 2) + 10 * mound)} cy={-2 - 6 * mound * (i % 2 ? 0.6 : 1)} r={4 + (i % 2) * 2} fill="#4a3220" opacity={mound} />
      ))}
    </g>
  );
};

// ── Hands ────────────────────────────────────────────────────────────────────

/**
 * A flat hand, palm down, seen from the side, patting the soil. (x, y) = the
 * middle of the palm's underside; fingers point left, the forearm goes up to
 * the upper right.
 */
export const PatHand: React.FC<{ x: number; y: number; scale?: number; rotate?: number }> = ({ x, y, scale = 1, rotate = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    {/* sleeve + forearm */}
    <path d="M 40 -40 C 90 -120 140 -230 190 -360 L 290 -320 C 240 -200 180 -90 120 -10 Z" fill={SKIN_DARK} />
    <path d="M 170 -300 L 220 -460 L 340 -420 L 280 -270 Z" fill="#a8774a" />
    <path d="M 170 -300 L 280 -270" stroke="#8a5f38" strokeWidth={16} strokeLinecap="round" />
    {/* far fingers, a touch higher and darker */}
    <rect x={-170} y={-44} width={150} height={30} rx={15} fill="#d4956c" />
    {/* palm */}
    <path d="M -40 0 C -40 -40 10 -62 70 -56 C 120 -50 132 -20 120 0 Z" fill={SKIN} />
    {/* near fingers */}
    <rect x={-186} y={-30} width={170} height={30} rx={15} fill={SKIN} stroke={SKIN_DARK} strokeWidth={2} />
    {[-130, -84].map(lx => <line key={lx} x1={lx} y1={-26} x2={lx} y2={-4} stroke={SKIN_DARK} strokeWidth={2} opacity={0.45} />)}
    {/* thumb, tucked alongside */}
    <path d="M 30 -16 C -10 -14 -40 -12 -62 -8" stroke={SKIN_DARK} strokeWidth={30} strokeLinecap="round" fill="none" />
    <path d="M 30 -16 C -10 -14 -40 -12 -62 -8" stroke="#e8b08a" strokeWidth={26} strokeLinecap="round" fill="none" />
    <path d="M -20 -48 C 20 -58 70 -56 100 -44" stroke="#f0c6a4" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.6} />
  </g>
);

/** Glints of water on a damp surface: tiny highlights that twinkle in turn. */
export const WetGlints: React.FC<{ area: [number, number, number, number]; count?: number; seed?: number }> = ({ area, count = 16, seed = 0 }) => {
  const { p } = useLoop();
  const [ax, ay, aw, ah] = area;
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const tw = Math.max(0, Math.sin(TAU * (2 * p + rand(i + seed + 2300))));
        const gx = ax + rand(i + seed + 2310) * aw;
        const gy = ay + rand(i + seed + 2320) * ah;
        const s = 3 + 9 * tw * tw;
        return (
          <g key={i} opacity={0.25 + 0.75 * tw}>
            <circle cx={gx} cy={gy} r={3 + rand(i + seed + 2330) * 3} fill="#ffffff" opacity={0.55} />
            {tw > 0.4 && <path d={`M ${gx} ${gy - s} L ${gx + s * 0.25} ${gy} L ${gx} ${gy + s} L ${gx - s * 0.25} ${gy} Z M ${gx - s} ${gy} L ${gx} ${gy + s * 0.25} L ${gx + s} ${gy} L ${gx} ${gy - s * 0.25} Z`} fill="#fff6dc" />}
          </g>
        );
      })}
    </g>
  );
};
