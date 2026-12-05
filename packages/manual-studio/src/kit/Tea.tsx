import React from 'react';
import { C } from './palette';
import { TAU, fract, lerp, rand, smoothstep, useLoop, wave } from './loop';

// ── Brewing kit (compost tea, liquid feeds): pump, tube, air stone, mesh bag,
//    bubbles, foam, a cutaway bucket, tea drops and broad leaves with dew ─────

/** Brewed-tea colours: deep brown → amber. */
export const TEA = {
  deep: '#3e2810',
  body: '#6e4a22',
  mid: '#946634',
  light: '#c4924c',
  foam: '#f2e4c4',
  foamShade: '#d9c39a',
};

const HOUSING = '#cfc4ab';
const HOUSING_DARK = '#9d927b';
const TUBE = '#dfe9e2';

/** Where an AirPump's air outlet is, for a pump drawn at (x, y) with `scale`. */
export function pumpOutlet(x: number, y: number, scale = 1) {
  return { x: x + 118 * scale, y: y - 58 * scale };
}

/**
 * A small aquarium-style air pump: a rounded housing on rubber feet with a
 * soft amber "on" light and an outlet nozzle on the right. (x, y) = the middle
 * of its base. on: 0 off … 1 running (a fine hum-shake and a pulsing light).
 */
export const AirPump: React.FC<{ x: number; y: number; scale?: number; on?: number }> = ({ x, y, scale = 1, on = 1 }) => {
  const { p } = useLoop();
  const hum = on * 1.6 * Math.sin(TAU * 45 * p);
  const glow = on * (0.65 + 0.35 * (0.5 + 0.5 * wave(p, 2)));
  return (
    <g transform={`translate(${x + hum} ${y}) scale(${scale})`} filter="url(#shadow)">
      {/* feet */}
      {[-70, 70].map(fx => <rect key={fx} x={fx - 16} y={-10} width={32} height={12} rx={5} fill="#3b3430" />)}
      {/* housing */}
      <rect x={-100} y={-112} width={200} height={104} rx={34} fill={HOUSING} />
      <rect x={-100} y={-50} width={200} height={42} rx={20} fill={HOUSING_DARK} opacity={0.55} />
      <path d="M -78 -100 Q 0 -114 78 -100" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.45} />
      {/* vent slots */}
      {[-30, -12, 6].map(vx => <rect key={vx} x={vx - 40} y={-82} width={10} height={30} rx={5} fill={HOUSING_DARK} opacity={0.8} />)}
      {/* outlet nozzle */}
      <rect x={96} y={-66} width={26} height={16} rx={5} fill="#6f6a62" />
      {/* the "on" light */}
      <circle cx={52} cy={-72} r={22} fill={C.amberGlow} opacity={0.35 * glow} filter="url(#soft)" />
      <circle cx={52} cy={-72} r={10} fill={on > 0.05 ? C.amber : '#8b7d63'} />
      <circle cx={49} cy={-75} r={3.5} fill="#fff3d0" opacity={0.6 + 0.4 * glow} />
    </g>
  );
};

/** Smooth path through points (Catmull-Rom → cubic Bézier). */
function smoothPath(pts: { x: number; y: number }[]) {
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

/** A soft, translucent air hose through the given points. */
export const AirTube: React.FC<{ points: { x: number; y: number }[]; width?: number; opacity?: number }> = ({ points, width = 10, opacity = 1 }) => {
  const d = smoothPath(points);
  return (
    <g opacity={opacity}>
      <path d={d} stroke="#7d8a82" strokeWidth={width + 4} strokeLinecap="round" fill="none" opacity={0.55} />
      <path d={d} stroke={TUBE} strokeWidth={width} strokeLinecap="round" fill="none" />
      <path d={d} stroke="#ffffff" strokeWidth={width * 0.3} strokeLinecap="round" fill="none" opacity={0.6} transform="translate(-1.5 -2)" />
    </g>
  );
};

/** A porous air stone (a short blue-grey cylinder). (x, y) = the middle of its base. */
export const AirStone: React.FC<{ x: number; y: number; scale?: number; rotate?: number }> = ({ x, y, scale = 1, rotate = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
    <ellipse cx={0} cy={2} rx={46} ry={10} fill="#1d130a" opacity={0.35} />
    <path d="M -40 -6 L -40 -34 A 40 11 0 0 1 40 -34 L 40 -6 A 40 11 0 0 1 -40 -6 Z" fill="#8f9aa0" />
    <ellipse cx={0} cy={-34} rx={40} ry={11} fill="#b8c2c6" />
    <rect x={-40} y={-34} width={14} height={28} fill="#ffffff" opacity={0.12} />
    {Array.from({ length: 16 }, (_, i) => (
      <circle key={i} cx={-34 + rand(i + 7000) * 68} cy={-30 + rand(i + 7010) * 22} r={1.4 + rand(i + 7020) * 1.6} fill="#5d676c" opacity={0.7} />
    ))}
    {/* hose barb on top */}
    <rect x={-6} y={-52} width={12} height={16} rx={3} fill="#6f6a62" />
  </g>
);

/**
 * A drawstring mesh bag. (x, y) = the top of the gathered neck; the bag hangs
 * below it. fill: 0 empty and limp … 1 plump with compost. The compost shows
 * through a fine net; `wet` darkens it.
 */
export const MeshBag: React.FC<{ id: string; x: number; y: number; w?: number; h?: number; fill?: number; wet?: number; rotate?: number; seed?: number }> = ({
  id, x, y, w = 150, h = 190, fill = 1, wet = 0, rotate = 0, seed = 0,
}) => {
  const f = Math.max(0, Math.min(1, fill));
  const bw = lerp(w * 0.62, w, f);
  const bh = lerp(h * 0.75, h, f);
  const neck = 22;
  // the body: from the neck, swelling out, round bottom
  const body = `M ${-14} ${neck} C ${-bw * 0.55} ${neck + bh * 0.18} ${-bw * 0.56} ${bh * 0.92} 0 ${bh} C ${bw * 0.56} ${bh * 0.92} ${bw * 0.55} ${neck + bh * 0.18} ${14} ${neck} Z`;
  const net = lerp(0.85, 0.6, wet);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <defs>
        <clipPath id={`${id}-bag`}><path d={body} /></clipPath>
        <radialGradient id={`${id}-fill`} cx="0.4" cy="0.45" r="0.65">
          <stop offset="0" stopColor={lerpHex('#5a3c20', '#3a2512', wet)} />
          <stop offset="1" stopColor={lerpHex('#2c1c0d', '#1c1208', wet)} />
        </radialGradient>
      </defs>
      {/* compost inside (fades in as the bag fills) */}
      <path d={body} fill={f > 0.05 ? `url(#${id}-fill)` : 'none'} opacity={f} />
      <g clipPath={`url(#${id}-bag)`}>
        {Array.from({ length: 34 }, (_, i) => (
          <circle
            key={i}
            cx={(rand(seed * 40 + i + 7100) - 0.5) * bw}
            cy={neck + rand(seed * 40 + i + 7110) * bh}
            r={2.5 + rand(seed * 40 + i + 7120) * 4}
            fill={i % 3 === 0 ? '#7a5a38' : i % 3 === 1 ? '#4a3220' : '#160d05'}
            opacity={0.8 * f}
          />
        ))}
        {/* the net: two families of fine diagonals */}
        {Array.from({ length: 22 }, (_, i) => {
          const o = -bw + i * (2 * bw) / 14;
          return (
            <g key={i} stroke={C.cream} strokeWidth={2} opacity={net}>
              <line x1={o} y1={0} x2={o + bh * 0.7} y2={bh + 10} />
              <line x1={o + bh * 0.7 - bw * 0.4} y1={0} x2={o - bw * 0.4} y2={bh + 10} />
            </g>
          );
        })}
      </g>
      {/* limp folds when empty */}
      {f < 0.95 && (
        <g opacity={1 - f}>
          <path d={`M ${-bw * 0.18} ${neck + 10} Q ${-bw * 0.28} ${bh * 0.6} ${-bw * 0.08} ${bh * 0.95}`} stroke={C.cream} strokeWidth={3} fill="none" opacity={0.7} />
          <path d={`M ${bw * 0.2} ${neck + 12} Q ${bw * 0.3} ${bh * 0.55} ${bw * 0.12} ${bh * 0.9}`} stroke={C.cream} strokeWidth={3} fill="none" opacity={0.7} />
        </g>
      )}
      <path d={body} fill="none" stroke={C.cream} strokeWidth={4} opacity={0.85} />
      {/* gathered neck + drawstring */}
      <path d={`M -16 ${neck + 2} L -9 0 L 9 0 L 16 ${neck + 2} Z`} fill={C.cream} opacity={0.9} />
      <rect x={-20} y={8} width={40} height={10} rx={5} fill={C.amber} />
      <path d="M 14 13 q 22 6 26 26" stroke={C.amber} strokeWidth={4} fill="none" strokeLinecap="round" />
    </g>
  );
};

function lerpHex(a: string, b: string, t: number) {
  const k = Math.max(0, Math.min(1, t));
  const pa = [1, 3, 5].map(i => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(lerp(v, pb[i], k)).toString(16).padStart(2, '0')).join('')}`;
}

/** One air bubble: a pale rim, a faint fill and a highlight. */
export const Bubble: React.FC<{ x: number; y: number; r: number; opacity?: number }> = ({ x, y, r, opacity = 1 }) =>
  r < 0.5 || opacity < 0.02 ? null : (
    <g opacity={opacity}>
      <circle cx={x} cy={y} r={r} fill="#ffffff" fillOpacity={0.14} stroke="#fff8e6" strokeWidth={Math.max(1.2, r * 0.18)} strokeOpacity={0.85} />
      <circle cx={x - r * 0.35} cy={y - r * 0.38} r={r * 0.28} fill="#ffffff" opacity={0.9} />
    </g>
  );

/**
 * A stream of bubbles rising from (x, y) up to `topY` (side view), wobbling
 * and growing a little as they rise, popping at the top. cycles: integer.
 */
export const RisingBubbles: React.FC<{
  x: number; y: number; topY: number; count?: number; cycles?: number; size?: number; spread?: number; jitter?: number; seed?: number;
}> = ({ x, y, topY, count = 30, cycles = 2, size = 9, spread = 120, jitter = 40, seed = 0 }) => {
  const { p } = useLoop();
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const k = seed * 100 + i;
        const t = fract(p * cycles + rand(k + 7200));
        const x0 = x + (rand(k + 7210) - 0.5) * jitter;
        const bx = x0 + (rand(k + 7220) - 0.5) * spread * t + wave(t, 2 + (i % 2), rand(k + 7230)) * 7 * t;
        const by = lerp(y, topY, Math.pow(t, 0.85));
        const r = size * (0.5 + rand(k + 7240) * 0.8) * (0.7 + 0.5 * t);
        const o = smoothstep(0, 0.06, t) * (1 - smoothstep(0.94, 1, t));
        return <Bubble key={i} x={bx} y={by} r={r} opacity={o} />;
      })}
    </g>
  );
};

/**
 * Bubbles breaking a water surface seen from above: little domes that swell
 * and pop into rings, scattered around (x, y) within rx × ry. cycles: integer.
 */
export const SurfacePops: React.FC<{ x: number; y: number; rx: number; ry: number; count?: number; cycles?: number; size?: number; seed?: number }> = ({
  x, y, rx, ry, count = 14, cycles = 3, size = 10, seed = 0,
}) => {
  const { p } = useLoop();
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const k = seed * 100 + i;
        const t = fract(p * cycles + rand(k + 7300));
        const a = rand(k + 7310) * TAU;
        const d = Math.sqrt(rand(k + 7320));
        const px = x + Math.cos(a) * rx * d;
        const py = y + Math.sin(a) * ry * d;
        const s = size * (0.6 + rand(k + 7330) * 0.8);
        if (t < 0.45) {
          const u = t / 0.45;
          return <Bubble key={i} x={px} y={py - s * 0.3 * u} r={s * (0.3 + 0.7 * u)} opacity={smoothstep(0, 0.2, u)} />;
        }
        const v = (t - 0.45) / 0.55;
        return (
          <ellipse key={i} cx={px} cy={py} rx={s * (1 + 2.6 * v)} ry={s * (0.4 + 1.0 * v)} fill="none" stroke={C.foam} strokeWidth={2.5} opacity={0.75 * (1 - v)} />
        );
      })}
    </g>
  );
};

/**
 * A light foam of small bubbles on a surface ellipse. amount 0..1: bubbles
 * appear (from the middle outward, in clusters) as it rises and shrink away as
 * it falls, so animating `amount` 0 → 1 → 0 loops cleanly.
 */
export const Foam: React.FC<{ cx: number; cy: number; rx: number; ry: number; amount: number; count?: number; size?: number; seed?: number; tint?: string }> = ({
  cx, cy, rx, ry, amount, count = 90, size = 11, seed = 0, tint = TEA.foam,
}) => {
  const { p } = useLoop();
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const k = seed * 200 + i;
        // clustered: each bubble sits near one of a few cluster centres
        const cl = Math.floor(rand(k + 7400) * 6);
        const ca = rand(seed * 10 + cl + 7410) * TAU;
        const cd = 0.25 + 0.55 * rand(seed * 10 + cl + 7420);
        const a = rand(k + 7430) * TAU;
        const d = Math.sqrt(rand(k + 7440)) * 0.35;
        let ux = Math.cos(ca) * cd + Math.cos(a) * d;
        let uy = Math.sin(ca) * cd + Math.sin(a) * d;
        const len = Math.hypot(ux, uy);
        if (len > 0.9) { ux *= 0.9 / len; uy *= 0.9 / len; }
        // the middle (where the air comes up) foams first
        const th = 0.1 + 0.8 * Math.min(1, Math.hypot(ux, uy)) * 0.6 + 0.3 * rand(k + 7450);
        const g = smoothstep(th - 0.08, th + 0.04, amount);
        if (g <= 0.01) return null;
        const r = size * (0.45 + rand(k + 7460) * 0.9) * g * (1 + 0.04 * wave(p, 2, rand(k + 7470)));
        const x = cx + ux * rx;
        const y = cy + uy * ry;
        // flattened by perspective, a little see-through: a light froth, not a pile
        return (
          <g key={i} opacity={0.8}>
            <ellipse cx={x} cy={y + r * 0.2} rx={r} ry={r * 0.72} fill={TEA.foamShade} opacity={0.6} />
            <ellipse cx={x} cy={y} rx={r} ry={r * 0.72} fill={tint} opacity={0.7} stroke="#fffaf0" strokeWidth={1.2} strokeOpacity={0.8} />
            <circle cx={x - r * 0.3} cy={y - r * 0.28} r={r * 0.22} fill="#ffffff" opacity={0.85} />
          </g>
        );
      })}
    </g>
  );
};

export interface CutawayGeom {
  cx: number;
  /** The water surface ellipse (seen from slightly above). */
  surface: { cx: number; cy: number; rx: number; ry: number };
  /** Inner floor of the bucket. */
  floorY: number;
  /** Half the inner width at height y. */
  halfW: (y: number) => number;
  /** Clip-path id for the inner cut (use on anything that must stay inside). */
  clip: string;
}

/**
 * A wooden stave bucket with its front cut away, so the liquid inside is seen
 * from the side: the back wall, the liquid body, its surface ellipse, and the
 * cut edges of the staves and hoops. level: 0 empty … 1 brim. Children draw
 * inside the liquid (bubbles, a bag, an air stone) via the geometry.
 */
export const CutawayBucket: React.FC<{
  id: string; cx: number; top: number; width: number; height: number; taper?: number; level?: number;
  liquid?: { deep: string; body: string; light: string }; liquidOpacity?: number;
  children?: (g: CutawayGeom) => React.ReactNode; over?: (g: CutawayGeom) => React.ReactNode;
}> = ({ id, cx, top, width, height, taper = 0.8, level = 0.85, liquid = { deep: TEA.deep, body: TEA.body, light: TEA.light }, liquidOpacity = 0.93, children, over }) => {
  const rx = width / 2;
  const ry = width * 0.2;
  const bw = (width * taper) / 2;
  const bottom = top + height;
  const wall = 18;
  const halfOuter = (y: number) => rx + (bw - rx) * ((y - top) / height);
  const halfW = (y: number) => halfOuter(y) - wall;
  const floorY = bottom - wall - 6;
  const sy = lerp(floorY, top + 10, level);
  const srx = halfW(sy);
  const surface = { cx, cy: sy, rx: srx, ry: srx * 0.22 };

  // the cut: the inside of the walls, from the rim line to the floor
  const cutTop = top;
  const cut = `M ${cx - halfW(cutTop)} ${cutTop} L ${cx - halfW(floorY)} ${floorY} Q ${cx} ${floorY + ry * taper * 0.45} ${cx + halfW(floorY)} ${floorY} L ${cx + halfW(cutTop)} ${cutTop} Z`;
  const liquidPath = `M ${cx - halfW(sy)} ${sy} L ${cx - halfW(floorY)} ${floorY} Q ${cx} ${floorY + ry * taper * 0.45} ${cx + halfW(floorY)} ${floorY} L ${cx + halfW(sy)} ${sy} Z`;
  const body = `M ${cx - rx} ${top} L ${cx - bw} ${bottom} A ${bw} ${ry * taper} 0 0 0 ${cx + bw} ${bottom} L ${cx + rx} ${top} A ${rx} ${ry} 0 0 1 ${cx - rx} ${top} Z`;
  const hoop = (t: number) => {
    const y = top + height * t;
    const hw = rx + (bw - rx) * t;
    const hy = ry * (1 + (taper - 1) * t);
    return `M ${cx - hw} ${y} A ${hw} ${hy} 0 0 0 ${cx + hw} ${y}`;
  };
  const g: CutawayGeom = { cx, surface, floorY, halfW, clip: `${id}-cut` };

  return (
    <g>
      <defs>
        <linearGradient id={`${id}-wood`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={C.woodDark} />
          <stop offset="0.28" stopColor={C.woodLight} />
          <stop offset="0.55" stopColor={C.wood} />
          <stop offset="1" stopColor={C.woodDark} />
        </linearGradient>
        <linearGradient id={`${id}-back`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#2e1b0c" />
          <stop offset="0.5" stopColor="#5a3a1f" />
          <stop offset="1" stopColor="#2e1b0c" />
        </linearGradient>
        <linearGradient id={`${id}-liq`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={liquid.light} />
          <stop offset="0.35" stopColor={liquid.body} />
          <stop offset="1" stopColor={liquid.deep} />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#000000" stopOpacity="0.35" />
          <stop offset="0.18" stopColor="#000000" stopOpacity="0" />
          <stop offset="0.82" stopColor="#000000" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id={`${id}-surf`} cx="0.42" cy="0.4" r="0.6">
          <stop offset="0" stopColor={lerpHex(liquid.light, '#ffffff', 0.25)} />
          <stop offset="1" stopColor={liquid.light} />
        </radialGradient>
        <clipPath id={`${id}-cut`}><path d={cut} /></clipPath>
        <mask id={`${id}-outside`}>
          <rect x={cx - rx - 60} y={top - ry - 60} width={width + 120} height={height + ry * 2 + 120} fill="#ffffff" />
          <path d={cut} fill="#000000" />
        </mask>
      </defs>
      <g filter="url(#shadow)">
        <path d={body} fill={`url(#${id}-wood)`} />
      </g>
      {/* staves + hoops, only on the walls left standing */}
      <g mask={`url(#${id}-outside)`}>
        {Array.from({ length: 10 }, (_, i) => {
          const u = (i + 1) / 11;
          const xt = cx - rx + 2 * rx * u;
          const xb = cx - bw + 2 * bw * u;
          const sag = Math.sin(Math.PI * u);
          return <path key={i} d={`M ${xt} ${top + ry * sag} L ${xb} ${bottom + ry * taper * sag}`} stroke={C.woodDark} strokeWidth={2.5} opacity={0.45} />;
        })}
        <path d={hoop(0.22)} stroke="#6f655c" strokeWidth={16} fill="none" />
        <path d={hoop(0.8)} stroke="#6f655c" strokeWidth={16} fill="none" />
        {/* front lip */}
        <path d={`M ${cx - rx} ${top} A ${rx} ${ry} 0 0 0 ${cx + rx} ${top}`} stroke={C.woodLight} strokeWidth={10} fill="none" />
      </g>
      {/* rim: inside of the back wall above the cut */}
      <ellipse cx={cx} cy={top} rx={rx} ry={ry} fill="#3b2412" />
      <path d={`M ${cx - rx} ${top} A ${rx} ${ry} 0 0 1 ${cx + rx} ${top}`} stroke={C.woodDark} strokeWidth={8} fill="none" opacity={0.8} />
      {/* the open cut: back wall, then the liquid */}
      <path d={cut} fill={`url(#${id}-back)`} />
      <g clipPath={`url(#${id}-cut)`}>
        {Array.from({ length: 7 }, (_, i) => {
          const u = (i + 1) / 8;
          return <line key={i} x1={cx - halfW(top) + 2 * halfW(top) * u} y1={top} x2={cx - halfW(floorY) + 2 * halfW(floorY) * u} y2={floorY + 20} stroke="#1f1208" strokeWidth={3} opacity={0.4} />;
        })}
      </g>
      <path d={liquidPath} fill={`url(#${id}-liq)`} opacity={liquidOpacity} />
      <g clipPath={`url(#${id}-cut)`}>{children?.(g)}</g>
      <path d={liquidPath} fill={`url(#${id}-side)`} />
      {/* the surface */}
      <ellipse cx={surface.cx} cy={surface.cy} rx={surface.rx} ry={surface.ry} fill={`url(#${id}-surf)`} opacity={0.96} />
      <ellipse cx={surface.cx - surface.rx * 0.3} cy={surface.cy - surface.ry * 0.3} rx={surface.rx * 0.45} ry={surface.ry * 0.35} fill="#ffffff" opacity={0.18} />
      {over?.(g)}
      {/* cut edges: light end-grain along the walls and the floor */}
      <path d={`M ${cx - halfW(cutTop)} ${cutTop} L ${cx - halfW(floorY)} ${floorY}`} stroke={C.woodLight} strokeWidth={8} strokeLinecap="round" />
      <path d={`M ${cx + halfW(cutTop)} ${cutTop} L ${cx + halfW(floorY)} ${floorY}`} stroke={C.woodLight} strokeWidth={8} strokeLinecap="round" />
      <path d={`M ${cx - halfW(floorY)} ${floorY} Q ${cx} ${floorY + ry * taper * 0.45} ${cx + halfW(floorY)} ${floorY}`} stroke={C.woodLight} strokeWidth={8} fill="none" strokeLinecap="round" />
    </g>
  );
};

const DROP = 'M 0 -1 C 0.45 -0.35 0.62 0.1 0.62 0.32 C 0.62 0.72 0.3 1 0 1 C -0.3 1 -0.62 0.72 -0.62 0.32 C -0.62 0.1 -0.45 -0.35 0 -1 Z';

/** Shared gradient for TeaDrop: render once per clip. */
export const TeaDropDefs: React.FC = () => (
  <defs>
    <radialGradient id="tea-drop" cx="0.35" cy="0.35" r="0.75">
      <stop offset="0" stopColor="#fff4dc" stopOpacity="0.95" />
      <stop offset="0.3" stopColor={TEA.light} />
      <stop offset="1" stopColor={TEA.body} />
    </radialGradient>
  </defs>
);

/** A drop of tea (needs <TeaDropDefs/>). stretch > 1 elongates it as it falls. */
export const TeaDrop: React.FC<{ x: number; y: number; s: number; stretch?: number; opacity?: number }> = ({ x, y, s, stretch = 1, opacity = 1 }) => (
  <g transform={`translate(${x} ${y}) scale(${s} ${s * stretch})`} opacity={opacity}>
    <path d={DROP} fill="url(#tea-drop)" />
  </g>
);

const leafOutline = (L: number, W: number) =>
  `M 0 0 C ${W * 0.9} ${-L * 0.12} ${W * 1.05} ${-L * 0.6} 0 ${-L} C ${-W * 1.05} ${-L * 0.6} ${-W * 0.9} ${-L * 0.12} 0 0 Z`;

/**
 * A large, glossy leaf in its own frame: base at (0, 0), tip at (0, -L), half
 * width W. Midrib, side veins and a soft highlight on the lit half. Place it
 * with a transform; points on it are easy to reach in the same frame.
 */
export const BroadLeaf: React.FC<{ id: string; L: number; W: number; tone?: number; lit?: -1 | 1 }> = ({ id, L, W, tone = 0, lit = -1 }) => {
  const base = lerpHex(C.leaf, C.leafDeep, tone);
  const light = lerpHex(C.leafLight, C.leaf, tone * 0.6);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-lf`} x1={lit < 0 ? '0' : '1'} y1="0" x2={lit < 0 ? '1' : '0'} y2="0">
          <stop offset="0" stopColor={light} />
          <stop offset="0.5" stopColor={base} />
          <stop offset="1" stopColor={lerpHex(base, C.leafDeep, 0.6)} />
        </linearGradient>
      </defs>
      <path d={leafOutline(L, W)} fill={`url(#${id}-lf)`} />
      <clipPath id={`${id}-clip`}><path d={leafOutline(L, W)} /></clipPath>
      {/* side veins */}
      <g clipPath={`url(#${id}-clip)`}>
      {Array.from({ length: 6 }, (_, i) => {
        const s = 0.16 + i * 0.13;
        const y0 = -L * s;
        const reach = W * 0.85 * Math.sin(Math.PI * Math.min(1, s + 0.08));
        return (
          <g key={i} stroke={C.leafDeep} strokeWidth={2.5} fill="none" opacity={0.4}>
            <path d={`M 0 ${y0} Q ${reach * 0.5} ${y0 - L * 0.04} ${reach} ${y0 - L * 0.12}`} />
            <path d={`M 0 ${y0} Q ${-reach * 0.5} ${y0 - L * 0.04} ${-reach} ${y0 - L * 0.12}`} />
          </g>
        );
      })}
      </g>
      <path d={`M 0 0 Q ${W * 0.04} ${-L * 0.5} 0 ${-L * 0.96}`} stroke={lerpHex(C.leafLight, '#ffffff', 0.2)} strokeWidth={4} fill="none" opacity={0.55} />
      {/* gloss */}
      <path d={`M ${lit * W * 0.15} ${-L * 0.2} C ${lit * W * 0.7} ${-L * 0.3} ${lit * W * 0.72} ${-L * 0.62} ${lit * W * 0.12} ${-L * 0.86}`} stroke="#ffffff" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.16} />
    </g>
  );
};
