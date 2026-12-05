import React from 'react';
import { C } from './palette';
import { TAU, lerp, rand } from './loop';

// ── Garlic spray: garlic, a mortar, a spray bottle, pests, a flower, oak ─────

/** Garlic water (strained): a pale straw colour. */
export const GARLIC_WATER = { deep: '#b9a45e', body: '#e6d89a', light: '#f8f0cc' };
/** Clear water in a jar. */
export const CLEAR_WATER = { deep: '#7fb2c9', body: '#bfe0ec', light: '#eaf7fb' };

const SKIN = '#f7f1e3';
const SKIN_SHADE = '#dfd2b6';
const SKIN_STREAK = '#b88aa6';
const FLESH = '#f3e8bf';
const FLESH_SHADE = '#dcc98a';

/**
 * A whole head of garlic. (x, y) = the middle of its base; about 150 × 175
 * at scale 1. Papery skin, clove ridges, faint purple streaks, a root tuft.
 */
export const GarlicBulb: React.FC<{ id: string; x: number; y: number; scale?: number; rotate?: number }> = ({ id, x, y, scale = 1, rotate = 0 }) => {
  const body = 'M 0 -176 C 6 -158 10 -146 30 -132 C 86 -112 96 -42 62 -12 C 40 6 -40 6 -62 -12 C -96 -42 -86 -112 -30 -132 C -10 -146 -6 -158 0 -176 Z';
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <defs>
        <radialGradient id={`${id}-skin`} cx="0.38" cy="0.42" r="0.7">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset="0.55" stopColor={SKIN} />
          <stop offset="1" stopColor={SKIN_SHADE} />
        </radialGradient>
        <clipPath id={`${id}-clip`}><path d={body} /></clipPath>
      </defs>
      <g filter="url(#shadow)">
        <path d={body} fill={`url(#${id}-skin)`} stroke="#cbbd9c" strokeWidth={2} />
      </g>
      <g clipPath={`url(#${id}-clip)`} fill="none" strokeLinecap="round">
        {/* clove ridges */}
        {[-52, -22, 12, 44].map((dx, i) => (
          <path key={i} d={`M ${dx * 0.18} -134 C ${dx * 0.9} -112 ${dx * 1.05} -48 ${dx * 0.55} -2`} stroke={SKIN_SHADE} strokeWidth={4} opacity={0.85} />
        ))}
        {/* purple streaks near the base */}
        {[-40, -14, 18, 46].map((dx, i) => (
          <path key={i} d={`M ${dx * 0.95} -60 C ${dx} -40 ${dx * 0.8} -20 ${dx * 0.55} -4`} stroke={SKIN_STREAK} strokeWidth={3} opacity={0.45} />
        ))}
        {/* light from the upper left */}
        <path d="M -48 -104 C -66 -80 -66 -50 -52 -30" stroke="#ffffff" strokeWidth={9} opacity={0.55} />
      </g>
      {/* papery neck tip */}
      <path d="M -3 -172 L -8 -196 M 2 -174 L 4 -199 M 5 -170 L 12 -190" stroke="#d6c7a2" strokeWidth={3} strokeLinecap="round" />
      {/* root tuft */}
      <g stroke="#c9b48a" strokeWidth={2.5} strokeLinecap="round">
        {Array.from({ length: 9 }, (_, i) => {
          const a = lerp(-0.9, 0.9, i / 8);
          return <line key={i} x1={a * 22} y1={0} x2={a * 34 + Math.sin(i * 1.7) * 4} y2={10 + 6 * rand(i + 4100)} />;
        })}
      </g>
    </g>
  );
};

/**
 * One clove. (x, y) = its middle; ~44 × 80 at scale 1, pointing up.
 * peeled: ivory flesh instead of skin.
 */
export const GarlicClove: React.FC<{ x: number; y: number; scale?: number; rotate?: number; peeled?: boolean }> = ({ x, y, scale = 1, rotate = 0, peeled = false }) => {
  const d = 'M -14 36 C -34 18 -30 -26 2 -42 C 14 -30 26 -6 22 26 C 14 40 -2 42 -14 36 Z';
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
      <path d={d} fill={peeled ? FLESH : SKIN} stroke={peeled ? FLESH_SHADE : '#cbbd9c'} strokeWidth={2} />
      <path d="M 8 -26 C 20 -6 20 16 12 32" stroke={peeled ? FLESH_SHADE : SKIN_SHADE} strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.8} />
      <path d="M -16 -6 C -18 6 -16 18 -10 26" stroke="#ffffff" strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.6} />
      {!peeled && <path d="M -4 26 C 0 30 6 30 10 26" stroke={SKIN_STREAK} strokeWidth={2.5} fill="none" opacity={0.4} />}
    </g>
  );
};

/** A crushed piece of garlic: a small irregular ivory chip (r ≈ size). */
export const GarlicBit: React.FC<{ x: number; y: number; size?: number; seed?: number; rotate?: number; opacity?: number }> = ({ x, y, size = 9, seed = 0, rotate = 0, opacity = 1 }) => {
  const n = 6;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const r = size * (0.65 + 0.5 * rand(seed * 13 + i + 4200));
    return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r * 0.8).toFixed(1)}`;
  });
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} opacity={opacity}>
      <path d={`M ${pts.join(' L ')} Z`} fill={FLESH} stroke={FLESH_SHADE} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={-size * 0.25} cy={-size * 0.2} r={size * 0.22} fill="#fffbea" opacity={0.8} />
    </g>
  );
};

const STONE = { deep: '#6f685b', body: '#a49c88', light: '#d2cab3' };

/**
 * A stone mortar with crushed garlic inside and a pestle leaning in it.
 * (x, y) = the middle of its base; w = rim width.
 */
export const Mortar: React.FC<{ id: string; x: number; y: number; w?: number; pestle?: number; fill?: number }> = ({ id, x, y, w = 260, pestle = 0, fill = 1 }) => {
  const hw = w / 2;
  const h = w * 0.55;
  const bowl = `M ${-hw} ${-h} C ${-hw} ${-h * 0.35} ${-hw * 0.62} 0 ${-hw * 0.45} 0 L ${hw * 0.45} 0 C ${hw * 0.62} 0 ${hw} ${-h * 0.35} ${hw} ${-h} Z`;
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs>
        <linearGradient id={`${id}-stone`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={STONE.deep} />
          <stop offset="0.32" stopColor={STONE.light} />
          <stop offset="0.7" stopColor={STONE.body} />
          <stop offset="1" stopColor={STONE.deep} />
        </linearGradient>
      </defs>
      <ellipse cx={8} cy={4} rx={hw * 0.9} ry={14} fill="#1d1008" opacity={0.35} filter="url(#soft)" />
      {/* foot */}
      <path d={`M ${-hw * 0.5} 0 L ${-hw * 0.55} 10 L ${hw * 0.55} 10 L ${hw * 0.5} 0 Z`} fill={STONE.deep} />
      <g filter="url(#shadow)">
        <path d={bowl} fill={`url(#${id}-stone)`} />
      </g>
      {/* the hollow, with crushed garlic */}
      <ellipse cx={0} cy={-h} rx={hw} ry={h * 0.2} fill={STONE.light} />
      <ellipse cx={0} cy={-h + 3} rx={hw * 0.86} ry={h * 0.16} fill={STONE.deep} />
      {fill > 0 && Array.from({ length: 16 }, (_, i) => {
        const a = rand(i + 4300) * TAU;
        const d = Math.sqrt(rand(i + 4310));
        return <GarlicBit key={i} x={Math.cos(a) * hw * 0.62 * d} y={-h + 6 + Math.sin(a) * h * 0.1 * d} size={8 + 5 * rand(i + 4320)} seed={i} rotate={rand(i + 4330) * 180} opacity={fill} />;
      })}
      {/* pestle, leaning out to the right; `pestle` (0..1) presses it down */}
      <g transform={`translate(${hw * 0.12} ${-h + 4 + pestle * 16}) rotate(${38 - pestle * 6})`}>
        <path d="M -20 -10 C -26 -80 -18 -190 -12 -250 C -10 -268 10 -268 12 -250 C 18 -190 26 -80 20 -10 C 16 8 -16 8 -20 -10 Z" fill={STONE.body} />
        <path d="M -10 -24 C -14 -90 -8 -190 -4 -246" stroke={STONE.light} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.8} />
      </g>
      {/* rim highlight */}
      <path d={`M ${-hw * 0.94} ${-h - 2} C ${-hw * 0.6} ${-h - h * 0.2} ${hw * 0.2} ${-h - h * 0.21} ${hw * 0.6} ${-h - h * 0.16}`} stroke="#efe9d6" strokeWidth={4} fill="none" opacity={0.7} />
    </g>
  );
};

/**
 * A clear plastic spray bottle (head off), with a little funnel lined with
 * cloth in its mouth when `funnel`. (x, y) = the middle of its base.
 * level 0..1 fills the body. Returns the mouth height via bottleMouthY.
 */
export const BOTTLE = { w: 200, h: 330, neck: 62 };
export const bottleMouthY = (h = BOTTLE.h) => -h - 34;

export const SprayBottle: React.FC<{
  id: string; x: number; y: number; scale?: number; level?: number; liquid?: { deep: string; body: string; light: string };
  head?: boolean; inside?: React.ReactNode; over?: React.ReactNode;
}> = ({ id, x, y, scale = 1, level = 0.4, liquid = GARLIC_WATER, head = false, inside, over }) => {
  const { w, h, neck } = BOTTLE;
  const hw = w / 2;
  const body = `M ${-hw} -24 C ${-hw} -4 ${-hw + 14} 4 ${-hw + 34} 4 L ${hw - 34} 4 C ${hw - 14} 4 ${hw} -4 ${hw} -24 L ${hw} ${-h * 0.72} C ${hw} ${-h * 0.86} ${neck / 2 + 18} ${-h * 0.9} ${neck / 2} ${-h} L ${neck / 2} ${-h - 34} L ${-neck / 2} ${-h - 34} L ${-neck / 2} ${-h} C ${-neck / 2 - 18} ${-h * 0.9} ${-hw} ${-h * 0.86} ${-hw} ${-h * 0.72} Z`;
  const ly = lerp(-4, -h * 0.7, level);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <defs>
        <clipPath id={`${id}-clip`}><path d={body} /></clipPath>
        <linearGradient id={`${id}-liq`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={liquid.light} />
          <stop offset="1" stopColor={liquid.body} />
        </linearGradient>
      </defs>
      <ellipse cx={8} cy={8} rx={hw + 20} ry={16} fill="#1d1008" opacity={0.3} filter="url(#soft)" />
      <path d={body} fill="#eef6f4" opacity={0.42} />
      <g clipPath={`url(#${id}-clip)`}>
        {level > 0.01 && (
          <g>
            <rect x={-hw - 4} y={ly} width={w + 8} height={h} fill={`url(#${id}-liq)`} opacity={0.92} />
            <ellipse cx={0} cy={ly} rx={hw} ry={10} fill={liquid.light} />
          </g>
        )}
        {inside}
        {/* label band */}
        <rect x={-hw - 4} y={-h * 0.52} width={w + 8} height={h * 0.2} fill="#4f6b3a" opacity={0.82} />
        <rect x={-hw - 4} y={-h * 0.52} width={w + 8} height={7} fill={C.amber} opacity={0.9} />
        {/* gloss */}
        <rect x={-hw + 20} y={-h * 0.8} width={20} height={h * 0.72} rx={10} fill="#ffffff" opacity={0.4} />
      </g>
      <path d={body} fill="none" stroke="#9fb6b0" strokeWidth={3} opacity={0.8} />
      {/* thread ring */}
      <rect x={-neck / 2 - 4} y={-h - 30} width={neck + 8} height={10} rx={4} fill="#d8e4e1" opacity={0.85} />
      {head && <TriggerHead x={0} y={-h - 34} />}
      {over}
    </g>
  );
};

/**
 * A spray bottle's trigger head. (x, y) = the cap's underside middle when on
 * the bottle; the nozzle points right. On its side: rotate it.
 */
export const TriggerHead: React.FC<{ x: number; y: number; rotate?: number; scale?: number; squeeze?: number }> = ({ x, y, rotate = 0, scale = 1, squeeze = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    {/* cap */}
    <rect x={-38} y={-34} width={76} height={36} rx={8} fill="#4f6b3a" />
    {[-24, -10, 4, 18].map(dx => <rect key={dx} x={dx} y={-30} width={5} height={28} rx={2} fill="#3d5530" />)}
    {/* body + nozzle */}
    <path d="M -30 -34 L -26 -96 C -24 -112 -8 -118 14 -116 L 92 -108 C 104 -106 106 -90 96 -86 L 30 -76 L 24 -34 Z" fill="#7d9a5c" />
    <path d="M -18 -40 L -16 -96 C -14 -104 -4 -108 10 -106" stroke="#a9c288" strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.8} />
    <rect x={92} y={-108} width={20} height={22} rx={5} fill={C.amber} />
    {/* trigger */}
    <path d={`M 30 -76 C ${46 - squeeze * 10} -70 ${52 - squeeze * 12} -48 ${44 - squeeze * 12} -28 C ${40 - squeeze * 12} -22 ${32 - squeeze * 10} -26 ${34 - squeeze * 8} -34 C ${38 - squeeze * 8} -48 ${34 - squeeze * 4} -62 24 -66 Z`} fill={C.amber} />
    {/* dip tube stub */}
    <line x1={0} y1={2} x2={0} y2={18} stroke="#d8e4e1" strokeWidth={5} opacity={0.8} />
  </g>
);

/** Nozzle tip of a TriggerHead in its own frame. */
export const TRIGGER_NOZZLE = { x: 112, y: -97 };

/**
 * An aphid, seen from above: a soft pear-shaped body, six legs, antennae and
 * two little tail tubes. (x, y) = its middle; it faces `rotate` (0 = up).
 */
export const Aphid: React.FC<{ x: number; y: number; size?: number; rotate?: number; step?: number; opacity?: number; tone?: number }> = ({
  x, y, size = 1, rotate = 0, step = 0, opacity = 1, tone = 0,
}) => {
  const body = tone > 0.5 ? '#6f9e38' : '#93c552';
  const deep = '#4b7224';
  const leg = (side: -1 | 1, k: number) => {
    const swing = Math.sin(step + k * 2.1 + (side > 0 ? Math.PI : 0)) * 4;
    const y0 = -4 + k * 7;
    return `M ${side * 6} ${y0} L ${side * 15} ${y0 - 4 + swing} L ${side * 19} ${y0 + 4 + swing}`;
  };
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${size})`} opacity={opacity}>
      <ellipse cx={1.5} cy={3} rx={11} ry={14} fill="#1d2a10" opacity={0.25} />
      <g stroke={deep} strokeWidth={1.6} fill="none" strokeLinecap="round">
        {([-1, 1] as const).flatMap(sd => [0, 1, 2].map(k => <path key={`${sd}${k}`} d={leg(sd, k)} />))}
        <path d="M -3 -15 C -8 -24 -12 -28 -16 -34" />
        <path d="M 3 -15 C 8 -24 12 -28 16 -34" />
        <line x1={-5} y1={12} x2={-8} y2={20} strokeWidth={2.4} />
        <line x1={5} y1={12} x2={8} y2={20} strokeWidth={2.4} />
      </g>
      <path d="M 0 -16 C 8 -16 11 -6 11 4 C 11 14 6 18 0 18 C -6 18 -11 14 -11 4 C -11 -6 -8 -16 0 -16 Z" fill={body} stroke={deep} strokeWidth={1.2} />
      <ellipse cx={0} cy={-12} rx={5} ry={4} fill={deep} opacity={0.7} />
      <ellipse cx={-3.5} cy={0} rx={3} ry={6} fill="#ffffff" opacity={0.35} />
    </g>
  );
};

/** Black sooty mold: an irregular, soft-edged dark patch with specks. */
export const SootyPatch: React.FC<{ x: number; y: number; r: number; seed?: number; opacity?: number; squash?: number; rotate?: number }> = ({
  x, y, r, seed = 0, opacity = 1, squash = 0.6, rotate = 0,
}) => {
  const n = 12;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU;
    const rr = r * (0.62 + 0.45 * rand(seed * 17 + i + 4400));
    return [Math.cos(a) * rr, Math.sin(a) * rr * squash] as const;
  });
  // closed smooth curve through the points (midpoint quadratic)
  const mid = (a: readonly number[], b: readonly number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d = `M ${mid(pts[n - 1], pts[0]).join(' ')}`;
  for (let i = 0; i < n; i++) d += ` Q ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mid(pts[i], pts[(i + 1) % n]).map(v => v.toFixed(1)).join(' ')}`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} opacity={opacity}>
      <path d={d} fill="#1b1814" opacity={0.55} filter="url(#soft)" transform="scale(1.12)" />
      <path d={d} fill="#262019" opacity={0.85} />
      {Array.from({ length: 9 }, (_, i) => {
        const a = rand(seed * 7 + i + 4450) * TAU;
        const rr = r * (0.9 + 0.5 * rand(seed * 7 + i + 4460));
        return <circle key={i} cx={Math.cos(a) * rr} cy={Math.sin(a) * rr * squash} r={2 + 3 * rand(seed + i + 4470)} fill="#2a231a" opacity={0.7} />;
      })}
    </g>
  );
};

/**
 * An open five-petalled flower on a stem. (x, y) = the flower's centre; the
 * stem runs down to `stemTo` (world y). sway in degrees.
 */
export const OpenFlower: React.FC<{ id: string; x: number; y: number; size?: number; stemTo?: number; sway?: number; petal?: string }> = ({
  id, x, y, size = 1, stemTo, sway = 0, petal = '#fbeaf1',
}) => (
  <g>
    {stemTo != null && (
      <g>
        <path d={`M ${x} ${y + 10} Q ${x - 18} ${(y + stemTo) / 2} ${x - 6} ${stemTo}`} stroke={C.leafDeep} strokeWidth={9} fill="none" strokeLinecap="round" />
        <path d={`M ${x - 12} ${(y + stemTo) / 2 + 30} q -60 -10 -82 -52 q 46 -6 82 42 Z`} fill={C.leaf} />
        <path d={`M ${x - 8} ${(y + stemTo) / 2 + 70} q 58 -14 80 -58 q -48 0 -80 50 Z`} fill={C.leafDeep} />
      </g>
    )}
    <g transform={`translate(${x} ${y}) rotate(${sway}) scale(${size})`}>
      <defs>
        <radialGradient id={`${id}-petal`} cx="0.5" cy="0.9" r="0.9">
          <stop offset="0" stopColor="#e9a9c2" />
          <stop offset="0.45" stopColor={petal} />
          <stop offset="1" stopColor="#ffffff" />
        </radialGradient>
      </defs>
      <g filter="url(#shadow)">
        {Array.from({ length: 5 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 72})`}>
            <path d="M 0 -6 C -34 -20 -38 -70 0 -86 C 38 -70 34 -20 0 -6 Z" fill={`url(#${id}-petal)`} stroke="#e4b4c8" strokeWidth={1.5} />
            <path d="M 0 -14 L 0 -66" stroke="#e7a9c0" strokeWidth={2} opacity={0.6} />
          </g>
        ))}
      </g>
      <circle cx={0} cy={0} r={22} fill="#f3c03a" />
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * TAU;
        return <circle key={i} cx={Math.cos(a) * 13} cy={Math.sin(a) * 13} r={3.5} fill="#c98a1c" />;
      })}
      <circle cx={-6} cy={-6} r={6} fill="#ffe58a" opacity={0.8} />
    </g>
  </g>
);

/** Oak leaf colours: deep, glossy green. */
const OAK = { deep: '#2c5122', body: '#4a7f32', light: '#86b85a' };

/** Half-width of an oak leaf at s (0 stalk … 1 tip): rounded lobes on an oval. */
function oakHalfWidth(s: number, W: number, lobes: number) {
  const env = Math.sin(Math.PI * Math.pow(s, 0.85));
  const lobe = 0.58 + 0.42 * Math.pow(Math.abs(Math.cos(Math.PI * lobes * s + 0.25)), 0.7);
  return W * env * lobe;
}

export function oakOutline(L: number, W: number, lobes = 4.5): string {
  const N = 60;
  const right: string[] = [];
  const left: string[] = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N;
    const w = oakHalfWidth(s, W, lobes);
    const y = -s * L;
    right.push(`${w.toFixed(1)} ${y.toFixed(1)}`);
    left.unshift(`${(-oakHalfWidth(s, W, lobes + 0.15)).toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M 0 0 L ${right.join(' L ')} L ${left.join(' L ')} Z`;
}

/** A glossy oak leaf pointing up from (0, 0). */
export const OakLeaf: React.FC<{ id: string; L: number; W: number; tone?: number; gloss?: number }> = ({ id, L, W, tone = 0, gloss = 0.35 }) => {
  const d = oakOutline(L, W);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-oak`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={tone > 0.5 ? OAK.body : OAK.light} />
          <stop offset="0.5" stopColor={OAK.body} />
          <stop offset="1" stopColor={OAK.deep} />
        </linearGradient>
        <clipPath id={`${id}-clip`}><path d={d} /></clipPath>
      </defs>
      <path d={d} fill={`url(#${id}-oak)`} />
      <g clipPath={`url(#${id}-clip)`} stroke={OAK.deep} strokeWidth={2.4} fill="none" opacity={0.5}>
        {Array.from({ length: 5 }, (_, i) => {
          const s = 0.18 + i * 0.16;
          const y0 = -L * s;
          const reach = W * 0.95;
          return (
            <g key={i}>
              <path d={`M 0 ${y0} Q ${reach * 0.5} ${y0 - L * 0.03} ${reach} ${y0 - L * 0.09}`} />
              <path d={`M 0 ${y0 + L * 0.03} Q ${-reach * 0.5} ${y0} ${-reach} ${y0 - L * 0.06}`} />
            </g>
          );
        })}
      </g>
      <path d={`M 0 0 Q ${W * 0.05} ${-L * 0.5} 0 ${-L * 0.97}`} stroke="#d9eab0" strokeWidth={4} fill="none" opacity={0.6} />
      {/* gloss */}
      <path d={`M ${-W * 0.18} ${-L * 0.22} C ${-W * 0.62} ${-L * 0.34} ${-W * 0.6} ${-L * 0.6} ${-W * 0.14} ${-L * 0.8}`} stroke="#ffffff" strokeWidth={8} strokeLinecap="round" fill="none" opacity={gloss} />
    </g>
  );
};

/** A small acorn hanging from (x, y). */
export const Acorn: React.FC<{ x: number; y: number; scale?: number; rotate?: number }> = ({ x, y, scale = 1, rotate = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <line x1={0} y1={0} x2={0} y2={14} stroke={C.woodDark} strokeWidth={5} strokeLinecap="round" />
    <path d="M -22 40 C -24 70 -10 88 0 92 C 10 88 24 70 22 40 Z" fill="#b5893d" />
    <path d="M -10 46 C -12 64 -6 78 0 84" stroke="#e0b866" strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.7} />
    <path d="M -26 42 C -26 22 -12 12 0 12 C 12 12 26 22 26 42 Z" fill="#7a5a2c" />
    {Array.from({ length: 7 }, (_, i) => <circle key={i} cx={-18 + i * 6} cy={30 + (i % 2) * 5} r={3} fill="#5c4220" />)}
  </g>
);

/** A drifting wisp of garlic scent: a soft pale curl. t 0..1 along its life. */
export const ScentWisp: React.FC<{ x: number; y: number; t: number; len?: number; opacity?: number }> = ({ x, y, t, len = 160, opacity = 0.7 }) => {
  const o = opacity * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  const dx = len * t;
  return (
    <g opacity={o} fill="none" strokeLinecap="round">
      <path d={`M ${x + dx - len * 0.5} ${y} c ${len * 0.18} -26 ${len * 0.34} 26 ${len * 0.52} 0 s ${len * 0.34} 26 ${len * 0.5} 0`} stroke="#fff6d6" strokeWidth={10} filter="url(#soft)" />
      <path d={`M ${x + dx - len * 0.5} ${y} c ${len * 0.18} -26 ${len * 0.34} 26 ${len * 0.52} 0 s ${len * 0.34} 26 ${len * 0.5} 0`} stroke="#f3e3a8" strokeWidth={4} />
    </g>
  );
};
