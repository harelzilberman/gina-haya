import React from 'react';
import { C } from './palette';
import { TAU, clamp01, fract, lerp, rand, smoothstep, useLoop, wave } from './loop';
import { SKIN, SKIN_DARK } from './Garden';
import { SoilSection } from './Sowing';

// ── Transplanting kit: young plants with true leaves and root plugs, a cell
//    tray, a hand trowel, a pushing finger, planting holes in cross-section,
//    a mulch ring, a shade cloth, cast shadows and a bucket of compost ───────

const STEEL = '#8d949a';
const STEEL_DARK = '#5d6469';
const STRAW = ['#e8cd7a', '#d9b45a', '#f0dc98', '#c99d45'];
const TRAY = '#3a3f39';
const TRAY_DARK = '#262a25';
const TRAY_EDGE = '#5f665c';
const PLUG = '#4a3220';
const ROOT = '#efe6cc';

const leafPath = (L: number, W: number) =>
  `M 0 0 C ${W} ${-L * 0.2} ${W * 0.9} ${-L * 0.7} 0 ${-L} C ${-W * 0.9} ${-L * 0.7} ${-W} ${-L * 0.2} 0 0 Z`;

/** One leaf with a midrib and a few side veins; base at (0, 0), pointing up before `rotate`. */
const Leaf: React.FC<{ L: number; W: number; rotate: number; fill: string; at?: { x: number; y: number } }> = ({ L, W, rotate, fill, at = { x: 0, y: 0 } }) => (
  <g transform={`translate(${at.x} ${at.y}) rotate(${rotate})`}>
    <path d={leafPath(L, W)} fill={fill} />
    <path d={`M ${W * 0.08} -2 C ${W * 0.7} ${-L * 0.24} ${W * 0.62} ${-L * 0.7} 0 ${-L}`} fill="none" stroke="#ffffff" strokeWidth={2.5} opacity={0.14} />
    <path d={`M 0 -2 L 0 ${-L * 0.9}`} stroke={C.leafDeep} strokeWidth={2.2} opacity={0.5} strokeLinecap="round" />
    {[0.3, 0.52, 0.72].map(v => (
      <g key={v} stroke={C.leafDeep} strokeWidth={1.6} opacity={0.35} strokeLinecap="round">
        <line x1={0} y1={-L * v} x2={-W * 0.55} y2={-L * (v + 0.12)} />
        <line x1={0} y1={-L * v} x2={W * 0.55} y2={-L * (v + 0.12)} />
      </g>
    ))}
  </g>
);

/**
 * A root plug (the soil block a seedling grows in), roots wrapping its sides
 * and a few white tips poking out below. Top centre at (0, 0).
 */
export const RootPlug: React.FC<{ w: number; h: number; seed?: number }> = ({ w, h, seed = 0 }) => {
  const b = w * 0.36;
  const body = `M ${-w / 2} 0 L ${w / 2} 0 L ${b} ${h - 6} Q ${b} ${h} ${b - 6} ${h} L ${-b + 6} ${h} Q ${-b} ${h} ${-b} ${h - 6} Z`;
  return (
    <g>
      <path d={body} fill={PLUG} />
      <path d={`M ${-w / 2} 0 L ${-b} ${h - 6}`} stroke="#2a1a0c" strokeWidth={3} opacity={0.4} />
      {Array.from({ length: 10 }, (_, i) => (
        <circle key={i} cx={(rand(seed * 17 + i + 3100) - 0.5) * w * 0.7} cy={h * (0.1 + rand(seed * 17 + i + 3110) * 0.8)} r={2 + rand(i + 3120) * 2.5} fill={i % 2 ? '#2a1a0c' : '#6b4a2a'} opacity={0.7} />
      ))}
      {/* roots wrapping the block */}
      {[-0.34, -0.1, 0.14, 0.32].map((u, i) => (
        <path
          key={u}
          d={`M ${u * w} ${h * 0.12} C ${u * w + 10} ${h * 0.4} ${u * w * 0.7 - 8} ${h * 0.7} ${u * w * 0.75 + (i % 2 ? 6 : -6)} ${h + 8 + 10 * rand(seed + i + 3130)}`}
          stroke={ROOT}
          strokeWidth={2.6}
          fill="none"
          opacity={0.75}
          strokeLinecap="round"
        />
      ))}
      <path d={`M ${-b + 4} ${h - 4} Q 0 ${h + 6} ${b - 4} ${h - 4}`} stroke={ROOT} strokeWidth={2.4} fill="none" opacity={0.7} />
    </g>
  );
};

/**
 * A young plant ready to transplant: stem, two round seed leaves and two pairs
 * of true leaves. (x, y) = where the stem meets the soil.
 * droop 0 upright … 1 wilting; unfold ≥ 0 adds a new leaf at the top that
 * unfolds from a folded bud (0) to an open leaf (1); plug draws the root plug.
 */
export const Seedling: React.FC<{
  x: number; y: number; scale?: number; droop?: number; unfold?: number; plug?: { w: number; h: number }; seed?: number; opacity?: number; rotate?: number;
}> = ({ x, y, scale = 1, droop = 0, unfold = -1, plug, seed = 0, opacity = 1, rotate = 0 }) => {
  const { p } = useLoop();
  const d = clamp01(droop);
  const H = 120;
  const sway = wave(p, 1, rand(seed + 3200)) * 3 * (1 - 0.6 * d);
  const lean = (rand(seed + 3201) - 0.5) * 10 + 46 * d;
  const tip = { x: lean + sway, y: -H * (1 - 0.22 * d) };
  const ctrl = { x: lean * 0.1 + sway * 0.3, y: -H * 0.55 };
  const stemPt = (s: number) => ({
    x: 2 * s * (1 - s) * ctrl.x + s * s * tip.x,
    y: 2 * s * (1 - s) * ctrl.y + s * s * tip.y,
  });
  const cot = stemPt(0.4);
  const mid = stemPt(0.78);
  const u = clamp01(unfold);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} opacity={opacity}>
      {plug && <RootPlug w={plug.w} h={plug.h} seed={seed} />}
      <path d={`M 0 4 Q ${ctrl.x} ${ctrl.y} ${tip.x} ${tip.y}`} stroke="#6f9a3e" strokeWidth={8} strokeLinecap="round" fill="none" />
      <path d={`M -2 2 Q ${ctrl.x - 2} ${ctrl.y} ${tip.x - 2} ${tip.y}`} stroke="#b4d27a" strokeWidth={2.5} strokeLinecap="round" fill="none" opacity={0.55} />
      {/* seed leaves (they hang lower as it droops) */}
      {[-1, 1].map(side => (
        <g key={`c${side}`} transform={`translate(${cot.x} ${cot.y}) rotate(${side * (72 + 38 * d)})`}>
          <ellipse cx={0} cy={-15} rx={9} ry={16} fill="#a7cf6a" />
        </g>
      ))}
      {/* first pair of true leaves */}
      <Leaf at={mid} L={56} W={22} rotate={-(50 + 80 * d) + sway} fill={C.leaf} />
      <Leaf at={mid} L={52} W={21} rotate={46 + 80 * d + sway} fill={C.leafLight} />
      {/* second, smaller pair at the top */}
      <Leaf at={tip} L={40} W={16} rotate={-(28 + 90 * d) + sway} fill={C.leafLight} />
      <Leaf at={tip} L={36} W={15} rotate={32 + 90 * d + sway} fill={C.leaf} />
      {/* the new leaf: a folded bud that opens out */}
      {unfold >= 0 && (
        <g transform={`translate(${tip.x} ${tip.y}) rotate(${lerp(4, -14, u) + sway + 40 * d})`}>
          <path d={leafPath(lerp(18, 50, u), lerp(3.5, 20, u))} fill={u > 0.5 ? '#9fd062' : '#b6dc7c'} />
          <path d={`M 0 -2 L 0 ${-lerp(18, 50, u) * 0.9}`} stroke={C.leafDeep} strokeWidth={2} opacity={0.3 + 0.3 * u} strokeLinecap="round" />
          {u < 0.6 && <path d={leafPath(lerp(18, 50, u) * 0.95, lerp(2, 9, u))} fill="#cfe89a" opacity={0.7 * (1 - u / 0.6)} transform="translate(2 0)" />}
        </g>
      )}
    </g>
  );
};

/**
 * A plastic cell tray seen from the side. (x, y) = top-left of the rim.
 * cutaway shows the cells in section with their root plugs; otherwise the
 * front wall hides the plugs. Per cell: lift (px the plug is pushed up),
 * present (0 = empty cell … 1 = seedling), droop.
 */
export const SeedlingTray: React.FC<{
  x: number; y: number; cells: number; cellW?: number; cellH?: number; cutaway?: boolean;
  lift?: number[]; present?: number[]; plantScale?: number; seed?: number; droop?: number;
}> = ({ x, y, cells, cellW = 110, cellH = 100, cutaway = false, lift = [], present = [], plantScale = 0.85, seed = 0, droop = 0 }) => {
  const w = cells * cellW;
  const plugW = cellW * 0.68;
  const plugH = cellH - 14;
  const cellPath = (cx: number) =>
    `M ${cx - cellW * 0.4} ${y + 4} L ${cx + cellW * 0.4} ${y + 4} L ${cx + cellW * 0.28} ${y + cellH - 4} L ${cx - cellW * 0.28} ${y + cellH - 4} Z`;
  const centres = Array.from({ length: cells }, (_, i) => x + cellW * (i + 0.5));
  const plant = (i: number, withPlug: boolean) => {
    const pr = present[i] ?? 1;
    if (pr <= 0.01) return null;
    return (
      <Seedling
        key={i}
        x={centres[i]}
        y={y + 8 - (lift[i] ?? 0)}
        scale={withPlug ? plantScale : plantScale * (0.9 + 0.2 * rand(seed + i + 3250))}
        plug={withPlug ? { w: plugW / plantScale, h: plugH / plantScale } : undefined}
        seed={seed + i}
        opacity={pr}
        droop={droop}
      />
    );
  };
  if (cutaway) {
    return (
      <g>
        {/* back wall */}
        <rect x={x} y={y - 6} width={w} height={cellH + 6} rx={6} fill={TRAY_DARK} filter="url(#shadow)" />
        {centres.map(cx => <path key={cx} d={cellPath(cx)} fill="#1b1e1a" />)}
        {/* drain holes */}
        {centres.map(cx => <rect key={`h${cx}`} x={cx - 9} y={y + cellH - 8} width={18} height={8} fill="#11130f" />)}
        {centres.map((_, i) => plant(i, true))}
        {/* cut edges of the cell walls */}
        {Array.from({ length: cells + 1 }, (_, i) => {
          const ex = x + i * cellW;
          return (
            <path
              key={i}
              d={`M ${ex - cellW * 0.1} ${y - 6} L ${ex + cellW * 0.1} ${y - 6} L ${ex + cellW * 0.22} ${y + cellH - 4} L ${ex - cellW * 0.22} ${y + cellH - 4} Z`}
              fill={TRAY}
              stroke={TRAY_EDGE}
              strokeWidth={2}
            />
          );
        })}
        <rect x={x - 6} y={y + cellH - 6} width={w + 12} height={10} rx={4} fill={TRAY} stroke={TRAY_EDGE} strokeWidth={2} />
        <rect x={x - 8} y={y - 10} width={w + 16} height={8} rx={4} fill={TRAY_EDGE} />
      </g>
    );
  }
  const wallH = cellH * 0.62;
  return (
    <g>
      {/* tray top seen slightly from above: soil in each cell */}
      <path d={`M ${x + 14} ${y - 22} L ${x + w + 14} ${y - 22} L ${x + w} ${y} L ${x} ${y} Z`} fill={TRAY_DARK} />
      {centres.map(cx => <ellipse key={cx} cx={cx + 7} cy={y - 10} rx={cellW * 0.38} ry={9} fill={PLUG} />)}
      {centres.map((_, i) => plant(i, false))}
      <g filter="url(#shadow)">
        <rect x={x} y={y} width={w} height={wallH} rx={6} fill={TRAY} />
      </g>
      <rect x={x} y={y} width={w} height={7} rx={3} fill={TRAY_EDGE} />
      {centres.map(cx => (
        <path key={`r${cx}`} d={`M ${cx - cellW * 0.36} ${y + 12} L ${cx - cellW * 0.28} ${y + wallH - 8} L ${cx + cellW * 0.28} ${y + wallH - 8} L ${cx + cellW * 0.36} ${y + 12}`} fill="none" stroke={TRAY_DARK} strokeWidth={3} opacity={0.6} />
      ))}
      <rect x={x + 8} y={y + 10} width={w * 0.5} height={4} rx={2} fill="#ffffff" opacity={0.08} />
    </g>
  );
};

/**
 * A hand trowel. (x, y) = the blade tip; rotate 0 points the tip straight
 * down with the handle up, 90 lays it flat with the tip to the left (the
 * blade's upper face is then on top). load 0..1 heaps soil or compost on it.
 */
export const Trowel: React.FC<{ x: number; y: number; rotate?: number; scale?: number; load?: number; loadColor?: string }> = ({
  x, y, rotate = 0, scale = 1, load = 0, loadColor = '#2b1b0d',
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    {/* handle + ferrule */}
    <rect x={-17} y={-330} width={34} height={150} rx={16} fill={C.woodLight} />
    <rect x={-17} y={-330} width={11} height={150} rx={5} fill={C.woodDark} opacity={0.3} />
    <rect x={-19} y={-190} width={38} height={18} rx={5} fill={STEEL_DARK} />
    {/* neck */}
    <path d="M 0 -174 C 0 -158 -6 -146 -4 -126" stroke={STEEL_DARK} strokeWidth={10} strokeLinecap="round" fill="none" />
    {/* blade */}
    <path d="M 0 0 C 26 -30 36 -86 30 -124 Q 0 -136 -30 -124 C -36 -86 -26 -30 0 0 Z" fill={STEEL} />
    <path d="M 0 -6 C 14 -40 18 -90 14 -122" stroke="#c7ccd0" strokeWidth={5} fill="none" opacity={0.7} strokeLinecap="round" />
    <path d="M 0 -10 L 0 -120" stroke={STEEL_DARK} strokeWidth={3} opacity={0.5} />
    {/* the load on the blade's upper face */}
    {load > 0.01 && (
      <g opacity={Math.min(1, load * 3)}>
        <path d={`M -4 -14 C ${-30 - 34 * load} -40 ${-30 - 36 * load} -100 -6 -122 Z`} fill={loadColor} />
        {Array.from({ length: 7 }, (_, i) => (
          <circle key={i} cx={-12 - rand(i + 3300) * 30 * load} cy={-24 - rand(i + 3310) * 90} r={3 + rand(i + 3320) * 3} fill={i % 2 ? '#4a3220' : '#1c1108'} />
        ))}
      </g>
    )}
  </g>
);

/**
 * A hand reaching in from the lower right with the forefinger pointing up,
 * pushing a plug out of its cell from below. (x, y) = the fingertip.
 */
export const PushHand: React.FC<{ x: number; y: number; scale?: number }> = ({ x, y, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#shadow)">
    {/* sleeve + forearm */}
    <path d="M 40 150 C 140 170 260 200 420 250 L 400 350 C 250 300 120 260 20 220 Z" fill={SKIN_DARK} />
    <path d="M 300 210 L 600 290 L 570 420 L 280 330 Z" fill="#a8774a" />
    <path d="M 300 210 L 280 330" stroke="#8a5f38" strokeWidth={18} strokeLinecap="round" />
    {/* fist */}
    <path d="M -44 110 C -50 80 -20 66 20 68 C 70 70 96 100 90 150 C 86 196 40 214 -6 208 C -40 204 -52 170 -44 110 Z" fill={SKIN} />
    {[120, 148, 176].map(ky => (
      <path key={ky} d={`M -44 ${ky} C -26 ${ky - 8} -4 ${ky - 6} 12 ${ky + 2}`} stroke={SKIN_DARK} strokeWidth={3} fill="none" opacity={0.5} />
    ))}
    {/* thumb across the curled fingers */}
    <path d="M 70 104 C 40 112 14 124 -6 140" stroke={SKIN_DARK} strokeWidth={30} strokeLinecap="round" fill="none" />
    <path d="M 70 104 C 40 112 14 124 -6 140" stroke="#e8b08a" strokeWidth={26} strokeLinecap="round" fill="none" />
    {/* forefinger, pointing up */}
    <path d="M 2 96 L 2 14" stroke={SKIN_DARK} strokeWidth={34} strokeLinecap="round" />
    <path d="M 2 96 L 2 14" stroke={SKIN} strokeWidth={30} strokeLinecap="round" />
    <ellipse cx={-4} cy={10} rx={8} ry={6} fill="#f6dcc8" opacity={0.85} />
    <line x1={-12} y1={52} x2={14} y2={52} stroke={SKIN_DARK} strokeWidth={2} opacity={0.45} />
  </g>
);

// ── Planting holes in cross-section ──────────────────────────────────────────

/** A planting hole along a row. depth: px below the ground line; pile: height of the dug soil beside it. */
export interface Hole {
  x: number;
  depth: number;
  /** Mound of dug soil to the right of the hole (px). */
  pile?: number;
  /** Compost at the bottom of the hole (px thick). */
  compost?: number;
  /** 0..1 the damp zone soaking out around the hole. */
  wet?: number;
  /** 0..1 water standing in the hole (fraction of the hole's depth). */
  pool?: number;
  /** 0..1 small drops seeping down and out from the hole into the soil. */
  seep?: number;
}

export const HOLE_HALF = 120;
const PILE_DX = 215;

/** The ground line of a row of holes: (x) → y. */
export function holeSurface(groundY: number, holes: Hole[]) {
  return (x: number) => {
    let y = groundY;
    for (const h of holes) {
      const u = Math.abs((x - h.x) / HOLE_HALF);
      // a bowl with a broad bottom and steep-ish sides
      if (u < 1) y += h.depth * Math.pow(1 - u * u * u, 1.5);
      if (h.pile) y -= h.pile * Math.exp(-Math.pow((x - h.x - PILE_DX) / 70, 2));
    }
    return y;
  };
}

/** Polygon between the ground line and a level inside one hole (the part of the hole below `level`). */
function fillBelow(surf: (x: number) => number, hx: number, level: number) {
  const pts: string[] = [];
  for (let xx = hx - HOLE_HALF; xx <= hx + HOLE_HALF; xx += 4) {
    const sy = surf(xx);
    if (sy > level) pts.push(`${xx.toFixed(1)} ${sy.toFixed(1)}`);
  }
  if (pts.length < 2) return null;
  const first = pts[0].split(' ')[0];
  const last = pts[pts.length - 1].split(' ')[0];
  return `M ${first} ${level} L ${pts.join(' L ')} L ${last} ${level} Z`;
}

/**
 * A row in cross-section: SoilSection with planting holes cut into it, the
 * far wall of each hole, dug-soil piles, compost at the bottom, a damp zone
 * soaking outward, standing water, and grass along the edge. `scroll` slides
 * the soil texture (seamless every 600 px); pass hole x positions already scrolled.
 */
export const PlantingRow: React.FC<{ id: string; groundY: number; holes: Hole[]; scroll?: number }> = ({ id, groundY, holes, scroll = 0 }) => {
  const { p } = useLoop();
  const surf = holeSurface(groundY, holes);
  const pts: string[] = [];
  for (let sx = -20; sx <= 1100; sx += 8) pts.push(`${sx === -20 ? 'M' : 'L'} ${sx} ${surf(sx).toFixed(1)}`);
  const outline = `${pts.join(' ')} L 1100 1100 L -20 1100 Z`;
  const off = ((scroll % 600) + 600) % 600;
  const nearHole = (gx: number) => holes.some(h => Math.abs(gx - h.x) < HOLE_HALF + 14 || (h.pile ?? 0) > 4 && Math.abs(gx - h.x - PILE_DX) < 70);
  return (
    <g>
      <defs>
        <clipPath id={`${id}-clip`}><path d={outline} /></clipPath>
        <linearGradient id={`${id}-wall`} x1="0" y1={groundY} x2="0" y2={groundY + 180} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8a6040" />
          <stop offset="1" stopColor="#4a3018" />
        </linearGradient>
        <radialGradient id={`${id}-wet`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#140c06" stopOpacity="0.85" />
          <stop offset="0.6" stopColor="#1a120c" stopOpacity="0.6" />
          <stop offset="1" stopColor="#1a120c" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-pool`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={C.waterLight} stopOpacity="0.9" />
          <stop offset="1" stopColor={C.water} stopOpacity="0.95" />
        </linearGradient>
      </defs>
      {/* the far wall, seen through the holes */}
      {holes.map((h, i) => h.depth > 1 && (
        <rect key={`w${i}`} x={h.x - HOLE_HALF - 4} y={groundY + 1} width={HOLE_HALF * 2 + 8} height={h.depth + 30} fill={`url(#${id}-wall)`} />
      ))}
      <SoilSection id={`${id}-s`} y={groundY} top={surf} scroll={scroll} grass={false} />
      {/* the cut edge of each hole, so its shape reads against the dark topsoil */}
      {holes.map((h, i) => {
        if (h.depth < 4) return null;
        const d: string[] = [];
        for (let xx = h.x - HOLE_HALF; xx <= h.x + HOLE_HALF; xx += 6) d.push(`${d.length ? 'L' : 'M'} ${xx} ${surf(xx).toFixed(1)}`);
        return <path key={`e${i}`} d={d.join(' ')} stroke="#a07a4e" strokeWidth={3} fill="none" opacity={0.55} />;
      })}
      {holes.map((h, i) => {
        const bottom = groundY + h.depth;
        const c = h.compost ?? 0;
        const compost = c > 0.5 ? fillBelow(surf, h.x, bottom - c) : null;
        const pool = (h.pool ?? 0) > 0.01 ? fillBelow(surf, h.x, bottom - (h.pool ?? 0) * h.depth * 0.75) : null;
        const wet = h.wet ?? 0;
        return (
          <g key={`h${i}`}>
            {wet > 0.01 && (
              <g clipPath={`url(#${id}-clip)`}>
                <ellipse cx={h.x} cy={bottom - 10} rx={HOLE_HALF * (0.7 + 1.1 * wet)} ry={50 + 150 * wet} fill={`url(#${id}-wet)`} opacity={Math.min(1, wet * 2)} />
              </g>
            )}
            {(h.seep ?? 0) > 0.01 && Array.from({ length: 14 }, (_, k) => {
              const t = fract(p * 2 + rand(k + 3450));
              const a = Math.PI / 2 + (rand(k + 3460) - 0.5) * 2.4;
              const r = 10 + t * (80 + 70 * rand(k + 3470));
              const sx = h.x + (rand(k + 3480) - 0.5) * HOLE_HALF * 0.9 + Math.cos(a) * r;
              const sy = bottom + 4 + Math.sin(a) * r;
              return <circle key={`s${k}`} cx={sx} cy={sy} r={3 + rand(k + 3490) * 2} fill={C.waterLight} opacity={(h.seep ?? 0) * Math.sin(Math.PI * t) * 0.85} />;
            })}
            {compost && (
              <g>
                <path d={compost} fill="#2b1b0d" />
                {Array.from({ length: 10 }, (_, k) => {
                  const cx = h.x + (rand(k + 3400) - 0.5) * HOLE_HALF * 0.9;
                  const cy = Math.min(surf(cx) - 4, bottom - c * rand(k + 3410));
                  return cy > bottom - c - 2 ? <circle key={k} cx={cx} cy={cy} r={2.5 + rand(k + 3420) * 3} fill={k % 2 ? '#4a3220' : '#6b4a2c'} /> : null;
                })}
              </g>
            )}
            {pool && (
              <g>
                <path d={pool} fill={`url(#${id}-pool)`} />
                <line x1={h.x - HOLE_HALF} y1={bottom - (h.pool ?? 0) * h.depth * 0.75} x2={h.x + HOLE_HALF} y2={bottom - (h.pool ?? 0) * h.depth * 0.75} stroke={C.foam} strokeWidth={3} opacity={0.6} clipPath={`url(#${id}-poolclip${i})`} />
                <clipPath id={`${id}-poolclip${i}`}><path d={pool} /></clipPath>
              </g>
            )}
          </g>
        );
      })}
      {/* grass along the edge (not in the holes or on the piles), sliding with the soil */}
      {[0, 1, 2].flatMap(t => Array.from({ length: 22 }, (_, i) => {
        const gx = rand(i + 3500) * 600 + t * 600 - off - 60;
        if (gx < -20 || gx > 1100 || nearHole(gx)) return null;
        const gy = surf(gx);
        const hgt = 14 + rand(i + 3510) * 22;
        const sw = wave(p, 1, rand(i + 3520)) * 5;
        return <path key={`${t}-${i}`} d={`M ${gx} ${gy + 3} Q ${gx + sw} ${gy - hgt * 0.6} ${gx + sw * 1.6} ${gy - hgt}`} stroke={i % 2 ? C.leaf : C.moss} strokeWidth={4} strokeLinecap="round" fill="none" />;
      }))}
    </g>
  );
};

// ── Mulch, shade, shadows, compost ───────────────────────────────────────────

/**
 * A ring of straw mulch around a plant, seen at a low angle. (x, y) = the
 * stem's base. Draw part="back" before the plant and part="front" after.
 */
export const MulchRing: React.FC<{ x: number; y: number; rx?: number; ry?: number; density?: number; seed?: number; part?: 'back' | 'front' | 'all'; settle?: number }> = ({
  x, y, rx = 130, ry = 30, density = 46, seed = 0, part = 'all', settle = 1,
}) => (
  <g>
    {part !== 'front' && <ellipse cx={x} cy={y + 2} rx={rx * 1.02} ry={ry * 1.05} fill="#3a2716" opacity={0.35} />}
    {Array.from({ length: density }, (_, i) => {
      const a = rand(i + seed + 3600) * TAU;
      const front = Math.sin(a) > 0;
      if ((part === 'back' && front) || (part === 'front' && !front)) return null;
      const r = 0.42 + 0.58 * Math.sqrt(rand(i + seed + 3610));
      const cx = x + Math.cos(a) * rx * r;
      const cy = y + Math.sin(a) * ry * r - 4;
      const ang = (rand(i + seed + 3620) - 0.5) * 70 + (Math.cos(a) > 0 ? 10 : -10);
      const len = 26 + rand(i + seed + 3630) * 30;
      const drop = (1 - settle) * (60 + rand(i + seed + 3640) * 80);
      const c = Math.cos((ang * Math.PI) / 180) * len / 2;
      const s = Math.sin((ang * Math.PI) / 180) * len / 2;
      return (
        <line key={i} x1={cx - c} y1={cy - drop - s} x2={cx + c} y2={cy - drop + s} stroke={STRAW[i % STRAW.length]} strokeWidth={4.5} strokeLinecap="round" opacity={smoothstep(0, 0.3, settle)} />
      );
    })}
  </g>
);

/**
 * A light shade cloth stretched between four posts, seen from the front and
 * a little above. Front edge at height y between x1 and x2; the back edge is
 * `depth` higher and a touch to the right. It billows gently and throws a
 * soft, dappled shade on the ground at groundY.
 */
export const ShadeCloth: React.FC<{ id: string; x1: number; x2: number; y: number; groundY: number; depth?: number; sag?: number }> = ({
  id, x1, x2, y, groundY, depth = 70, sag = 26,
}) => {
  const { p } = useLoop();
  const b = sag + 8 * wave(p, 1);
  const b2 = sag * 0.7 + 6 * wave(p, 1, 0.2);
  const dx = 40;
  const mx = (x1 + x2) / 2;
  const cloth = `M ${x1} ${y} Q ${mx} ${y + b * 2} ${x2} ${y} L ${x2 + dx} ${y - depth} Q ${mx + dx} ${y - depth + b2 * 2} ${x1 + dx} ${y - depth} Z`;
  const post = (px: number, top: number, bottom: number, back: boolean) => (
    <g opacity={back ? 0.8 : 1}>
      <line x1={px} y1={top - 10} x2={px} y2={bottom} stroke={back ? C.wood : C.woodLight} strokeWidth={back ? 11 : 14} strokeLinecap="round" />
      <line x1={px - 3} y1={top - 10} x2={px - 3} y2={bottom} stroke={C.woodDark} strokeWidth={4} opacity={0.3} />
    </g>
  );
  return (
    <g>
      <defs>
        <pattern id={`${id}-mesh`} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(8)">
          <path d="M 0 0 L 14 0 M 0 0 L 0 14" stroke="#24301f" strokeWidth={2.4} opacity={0.55} />
        </pattern>
        <radialGradient id={`${id}-shade`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#1c1006" stopOpacity="0.4" />
          <stop offset="0.75" stopColor="#1c1006" stopOpacity="0.25" />
          <stop offset="1" stopColor="#1c1006" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* shade on the ground with a few dapples of light through the mesh */}
      <ellipse cx={mx + 10} cy={groundY + 10} rx={(x2 - x1) * 0.55} ry={56} fill={`url(#${id}-shade)`} />
      {Array.from({ length: 9 }, (_, i) => {
        const tw = 0.5 + 0.5 * wave(p, 2, rand(i + 3700));
        return <ellipse key={i} cx={x1 + 40 + rand(i + 3710) * (x2 - x1 - 80)} cy={groundY - 6 + rand(i + 3720) * 40} rx={10 + 6 * rand(i + 3730)} ry={3.5} fill="#fff1c4" opacity={0.12 + 0.22 * tw} />;
      })}
      {post(x1 + dx, y - depth, groundY - 40, true)}
      {post(x2 + dx, y - depth, groundY - 40, true)}
      <path d={cloth} fill="#556b48" opacity={0.6} />
      <path d={cloth} fill={`url(#${id}-mesh)`} />
      <path d={`M ${x1 + dx} ${y - depth} Q ${mx + dx} ${y - depth + b2 * 2} ${x2 + dx} ${y - depth}`} stroke="#3c4c33" strokeWidth={5} fill="none" opacity={0.8} />
      <path d={`M ${x1} ${y} Q ${mx} ${y + b * 2} ${x2} ${y}`} stroke="#3c4c33" strokeWidth={7} fill="none" />
      {/* sunlight caught on the cloth */}
      <path d={`M ${x1 + 60} ${y - 20} Q ${mx} ${y + b * 1.6 - 16} ${x2 - 40} ${y - 26}`} stroke="#fff1c4" strokeWidth={10} fill="none" opacity={0.14} filter="url(#soft)" />
      {post(x1, y, groundY, false)}
      {post(x2, y, groundY, false)}
      {[x1, x2].map(px => <circle key={px} cx={px} cy={y} r={8} fill={C.amber} />)}
    </g>
  );
};

/**
 * Cast shadow: draws `children` as a soft dark silhouette flattened onto the
 * ground from a base point (x, y). length = shadow length / object height
 * (positive throws it to the left, i.e. a sun on the right).
 */
export const CastShadow: React.FC<{ id: string; x: number; y: number; length: number; squash?: number; opacity?: number; children: React.ReactNode }> = ({
  id, x, y, length, squash = 0.1, opacity = 0.35, children,
}) => (
  <g opacity={opacity}>
    <defs>
      <filter id={`${id}-sil`} x="-50%" y="-50%" width="200%" height="200%">
        <feFlood floodColor="#1c1006" />
        <feComposite in2="SourceAlpha" operator="in" />
        <feGaussianBlur stdDeviation="9" />
      </filter>
    </defs>
    <g filter={`url(#${id}-sil)`}>
      <g transform={`translate(${x} ${y}) matrix(1 0 ${length} ${-squash} 0 0) translate(${-x} ${-y})`}>{children}</g>
    </g>
  </g>
);

/** Compost heaped in a bucket: pass Bucket's inner rim. */
export const CompostHeap: React.FC<{ rim: { cx: number; cy: number; rx: number; ry: number }; heap?: number; dip?: { x: number; d: number } }> = ({ rim, heap = 40, dip }) => {
  const { cx, cy, rx, ry } = rim;
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const u = i / 40;
    const xx = cx - rx + 2 * rx * u;
    // a rounded dome over most of the rim, settling into the edges
    let yy = cy - heap * Math.pow(Math.sin(Math.PI * u), 0.6) * (0.92 + 0.08 * Math.sin(u * 23));
    if (dip) yy += dip.d * Math.exp(-Math.pow((xx - dip.x) / 40, 2));
    pts.push(`${i ? 'L' : 'M'} ${xx.toFixed(1)} ${yy.toFixed(1)}`);
  }
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#24170b" />
      <path d={`${pts.join(' ')} A ${rx} ${ry} 0 0 1 ${cx - rx} ${cy} Z`} fill="#2f1f10" />
      {Array.from({ length: 26 }, (_, i) => {
        const u = rand(i + 3800);
        const xx = cx - rx * 0.9 + 1.8 * rx * u;
        const yy = cy - heap * Math.pow(Math.sin(Math.PI * (0.05 + 0.9 * u)), 0.6) * (0.15 + 0.8 * rand(i + 3810)) + ry * 0.3 * rand(i + 3820);
        return <circle key={i} cx={xx} cy={yy} r={2.5 + rand(i + 3830) * 4} fill={i % 3 === 0 ? '#7a5a38' : i % 3 === 1 ? '#4a3220' : '#160d05'} opacity={0.85} />;
      })}
    </g>
  );
};

/** Where a WateringCan's spout points, for a can drawn at (x, y) with rotate/scale (mirror = drawn flipped). */
export function canSpout(x: number, y: number, rotate: number, scale = 1, mirror = false) {
  const a = (rotate * Math.PI) / 180;
  const lx = 200;
  const ly = -104;
  const sx = (lx * Math.cos(a) - ly * Math.sin(a)) * scale;
  const sy = (lx * Math.sin(a) + ly * Math.cos(a)) * scale;
  return { x: x + (mirror ? -sx : sx), y: y + sy };
}

/** A small amber four-point sparkle. */
export const Sparkle: React.FC<{ x: number; y: number; s: number; opacity?: number }> = ({ x, y, s, opacity = 0.9 }) =>
  s <= 0.2 ? null : (
    <path
      d={`M ${x} ${y - s} L ${x + s * 0.3} ${y - s * 0.3} L ${x + s} ${y} L ${x + s * 0.3} ${y + s * 0.3} L ${x} ${y + s} L ${x - s * 0.3} ${y + s * 0.3} L ${x - s} ${y} L ${x - s * 0.3} ${y - s * 0.3} Z`}
      fill={C.amberGlow}
      opacity={opacity}
    />
  );

/** 0 → 1 between a and b, back to 0 between c and d (a window of visibility). */
export const window01 = (q: number, a: number, b: number, c: number, d: number) => smoothstep(a, b, q) * (1 - smoothstep(c, d, q));
