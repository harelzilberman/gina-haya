import React from 'react';
import { C } from './palette';
import { TAU, fract, rand, useLoop, wave } from './loop';

// ── Garden kit for the bed-prep clips: tools, compost, worms, weeds, straw ───

const STEEL = '#8d949a';
const STEEL_DARK = '#5d6469';
export const SKIN = '#e2a77f';
export const SKIN_DARK = '#c48660';
const STRAW = ['#e8cd7a', '#d9b45a', '#f0dc98', '#c99d45'];

/** A point on SoilBed's curved top edge (same quadratic as Nature.tsx), u: 0..1. */
export function bedTop(x: number, y: number, w: number, u: number) {
  const a = y + 24;
  const b = y - 18;
  return { x: x + w * u, y: (1 - u) * (1 - u) * a + 2 * u * (1 - u) * b + u * u * a };
}

/** A digging fork: D-grip, wooden shaft, steel shoulder and four tines. (x, y) = tine tips. */
export const DiggingFork: React.FC<{ x: number; y: number; rotate?: number; scale?: number }> = ({ x, y, rotate = 0, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <rect x={-9} y={-520} width={18} height={330} rx={8} fill={C.woodLight} />
    <rect x={-9} y={-520} width={6} height={330} rx={3} fill={C.woodDark} opacity={0.35} />
    <path d="M -34 -560 L 34 -560 L 22 -515 L -22 -515 Z" fill="none" stroke={C.woodLight} strokeWidth={12} strokeLinejoin="round" />
    <path d="M -14 -200 L 14 -200 L 40 -160 L -40 -160 Z" fill={STEEL_DARK} />
    {[-33, -11, 11, 33].map(tx => (
      <path key={tx} d={`M ${tx} -162 L ${tx * 1.05} -10 Q ${tx * 1.05} 0 ${tx * 1.05 - 2} 2`} stroke={STEEL} strokeWidth={9} strokeLinecap="round" fill="none" />
    ))}
  </g>
);

/**
 * A broadfork (grelinette): a crossbar with five long tines and two handles.
 * (x, y) = where the crossbar meets the ground; `rotate` rocks it around that point.
 */
export const Broadfork: React.FC<{ x: number; y: number; rotate?: number; scale?: number; tine?: number }> = ({ x, y, rotate = 0, scale = 1, tine = 250 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
    {/* handles */}
    {[-1, 1].map(side => (
      <g key={side}>
        <line x1={side * 118} y1={-24} x2={side * 175} y2={-560} stroke={C.woodLight} strokeWidth={20} strokeLinecap="round" />
        <line x1={side * 118} y1={-24} x2={side * 175} y2={-560} stroke={C.woodDark} strokeWidth={6} strokeLinecap="round" opacity={0.3} transform="translate(-5 0)" />
        <rect x={side * 175 - 42} y={-578} width={84} height={22} rx={11} fill={C.wood} />
      </g>
    ))}
    {/* crossbar + tines */}
    <rect x={-150} y={-40} width={300} height={30} rx={8} fill={STEEL_DARK} />
    <rect x={-150} y={-40} width={300} height={9} rx={4} fill={STEEL} opacity={0.8} />
    {[-120, -60, 0, 60, 120].map(tx => (
      <path key={tx} d={`M ${tx} -12 L ${tx} ${tine - 20} Q ${tx} ${tine} ${tx + 8} ${tine + 4}`} stroke={STEEL} strokeWidth={13} strokeLinecap="round" fill="none" />
    ))}
  </g>
);

/** A garden rake. (x, y) = the middle of the head (teeth down); rotate leans the handle. */
export const Rake: React.FC<{ x: number; y: number; rotate?: number; scale?: number; handle?: number }> = ({ x, y, rotate = 0, scale = 1, handle = 560 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <line x1={0} y1={-20} x2={0} y2={-20 - handle} stroke={C.woodLight} strokeWidth={16} strokeLinecap="round" />
    <line x1={-4} y1={-20} x2={-4} y2={-20 - handle} stroke={C.woodDark} strokeWidth={5} strokeLinecap="round" opacity={0.3} />
    <rect x={-110} y={-28} width={220} height={16} rx={6} fill={STEEL_DARK} />
    {Array.from({ length: 12 }, (_, i) => {
      const tx = -100 + (200 * i) / 11;
      return <line key={i} x1={tx} y1={-14} x2={tx} y2={20} stroke={STEEL} strokeWidth={6} strokeLinecap="round" />;
    })}
  </g>
);

/** A wheelbarrow, optionally heaped with compost. (x, y) = where the wheel touches the ground. */
export const Wheelbarrow: React.FC<{ x: number; y: number; scale?: number; load?: boolean }> = ({ x, y, scale = 1, load = true }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#shadow)">
    {/* handles + legs */}
    <line x1={-40} y1={-120} x2={-360} y2={-150} stroke={C.wood} strokeWidth={14} strokeLinecap="round" />
    <line x1={-250} y1={-118} x2={-262} y2={0} stroke={C.woodDark} strokeWidth={12} strokeLinecap="round" />
    {load && (
      <g>
        <path d="M -290 -200 Q -230 -300 -130 -290 Q -40 -300 10 -205 Z" fill={C.soilWet} />
        {Array.from({ length: 14 }, (_, i) => (
          <circle key={i} cx={-270 + rand(i + 300) * 260} cy={-215 - rand(i + 310) * 60} r={3 + rand(i + 320) * 4} fill={i % 3 ? C.soil : '#4a3420'} opacity={0.8} />
        ))}
      </g>
    )}
    {/* tray */}
    <path d="M -310 -210 L 30 -210 L -30 -90 L -230 -90 Z" fill="#c4683b" />
    <path d="M -310 -210 L 30 -210 L 22 -194 L -302 -194 Z" fill="#e08a55" />
    <path d="M -250 -150 L -30 -150" stroke="#a65530" strokeWidth={4} opacity={0.5} />
    {/* wheel */}
    <circle cx={0} cy={-46} r={46} fill="#3b3430" />
    <circle cx={0} cy={-46} r={30} fill="#6c625a" />
    {[0, 1, 2, 3].map(i => (
      <line key={i} x1={0} y1={-46} x2={30 * Math.cos((i * TAU) / 8)} y2={-46 + 30 * Math.sin((i * TAU) / 8)} stroke="#3b3430" strokeWidth={4} />
    ))}
    <circle cx={0} cy={-46} r={7} fill="#3b3430" />
    <line x1={0} y1={-46} x2={-60} y2={-110} stroke={C.woodDark} strokeWidth={10} strokeLinecap="round" />
  </g>
);

/** Outline of CompostPile (base centre x, y). */
export const compostPilePath = (x: number, y: number, w: number, h: number) =>
  `M ${x - w / 2} ${y} C ${x - w * 0.42} ${y - h * 0.7} ${x - w * 0.2} ${y - h} ${x} ${y - h} C ${x + w * 0.22} ${y - h} ${x + w * 0.44} ${y - h * 0.65} ${x + w / 2} ${y} Z`;

/** A mature compost heap with a little warm steam. (x, y) = the base centre. */
export const CompostPile: React.FC<{ id: string; x: number; y: number; w: number; h: number; steam?: boolean }> = ({ id, x, y, w, h, steam = true }) => {
  const { p } = useLoop();
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-cp`} cx="0.45" cy="0.3" r="0.8">
          <stop offset="0" stopColor="#6b4a2c" />
          <stop offset="0.5" stopColor="#3f2a17" />
          <stop offset="1" stopColor="#24170b" />
        </radialGradient>
      </defs>
      <path
        d={compostPilePath(x, y, w, h)}
        fill={`url(#${id}-cp)`}
        filter="url(#shadow)"
      />
      {Array.from({ length: 40 }, (_, i) => {
        const u = rand(i + 400);
        const v = rand(i + 410);
        const cx = x + (u - 0.5) * w * 0.85;
        const top = y - h * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2)) * 0.95;
        const cy = top + (y - top) * v * 0.9 + 8;
        return <circle key={i} cx={cx} cy={cy} r={2 + rand(i + 420) * 4} fill={i % 4 === 0 ? '#7a5a38' : '#2a1a0c'} opacity={0.7} />;
      })}
      {steam && Array.from({ length: 4 }, (_, i) => {
        const t = fract(p * 2 + i / 4);
        const sx = x + (i - 1.5) * w * 0.18 + wave(t, 1, rand(i + 430)) * 16;
        const sy = y - h - 10 - t * 150;
        return (
          <path key={i} d={`M ${sx} ${sy} q -20 -18 0 -36 q 18 -18 0 -36`} stroke="#ffffff" strokeWidth={8} strokeLinecap="round" fill="none" filter="url(#soft)" opacity={0.3 * Math.sin(Math.PI * t)} />
        );
      })}
    </g>
  );
};

/**
 * An earthworm: a segmented, wiggling body. (x, y) = head, `angle` = heading
 * (radians), `phase` advances the wiggle (use whole cycles per loop).
 */
export const Worm: React.FC<{ x: number; y: number; angle: number; phase: number; length?: number; width?: number; opacity?: number }> = ({
  x, y, angle, phase, length = 150, width = 15, opacity = 1,
}) => {
  const n = 18;
  const seg = length / n;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const amp = 9 * Math.sin((Math.PI * i) / n);
    const off = amp * Math.sin(TAU * phase - i * 0.55);
    return { x: x - dx * i * seg - dy * off, y: y - dy * i * seg + dx * off };
  });
  const d = pts.map((pt, i) => `${i ? 'L' : 'M'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  return (
    <g opacity={opacity}>
      <path d={d} stroke="#9c5a52" strokeWidth={width + 3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={d} stroke="#cf857a" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <path d={d} stroke="#efb3a6" strokeWidth={width * 0.3} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.6} transform={`translate(${-dy * 3} ${dx * 3 - 2})`} />
      {/* clitellum band + segment rings */}
      {pts.slice(1, -1).map((pt, i) => (i % 2 === 0 ? (
        <circle key={i} cx={pt.x} cy={pt.y} r={width * 0.5} fill="none" stroke="#9c5a52" strokeWidth={1.4} opacity={0.45} />
      ) : null))}
      <circle cx={pts[4].x} cy={pts[4].y} r={width * 0.62} fill="#b8645a" />
    </g>
  );
};

/**
 * A weed with its roots. (x, y) = the root collar (soil level). `roots`: 0 still
 * planted (roots hidden) … 1 pulled out (roots shown).
 */
export const Weed: React.FC<{ x: number; y: number; scale?: number; rotate?: number; seed?: number; roots?: number }> = ({ x, y, scale = 1, rotate = 0, seed = 0, roots = 1 }) => {
  const { p } = useLoop();
  const sway = wave(p, 2, rand(seed)) * 3;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      {/* roots (hidden while it is still in the soil) */}
      <g stroke="#e8d7b0" strokeLinecap="round" fill="none" opacity={roots} transform={`scale(1 ${0.4 + 0.6 * roots})`}>
        <path d="M 0 0 C 4 30 -6 60 2 100" strokeWidth={7} />
        <path d="M 0 20 C -20 36 -30 54 -44 70" strokeWidth={4} />
        <path d="M 2 34 C 22 48 30 66 40 86" strokeWidth={4} />
        <path d="M 1 60 C -12 74 -16 88 -24 104" strokeWidth={3} />
        <path d="M 2 70 C 14 80 18 94 22 110" strokeWidth={3} />
      </g>
      {/* leaves */}
      {[-70, -35, 0, 35, 70].map((a, i) => (
        <g key={a} transform={`rotate(${a + sway})`}>
          <path d={`M 0 0 C -16 -30 -14 -70 0 -${86 - (i % 2) * 18} C 14 -70 16 -30 0 0 Z`} fill={i % 2 ? C.leaf : C.leafLight} />
          <path d={`M 0 -4 L 0 -${70 - (i % 2) * 16}`} stroke={C.leafDeep} strokeWidth={2} opacity={0.5} />
        </g>
      ))}
    </g>
  );
};

/** A gardening glove pinching something at (x, y). */
export const Glove: React.FC<{ x: number; y: number; rotate?: number; scale?: number }> = ({ x, y, rotate = 0, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <path d="M -30 -10 C -40 -60 -20 -110 20 -120 L 70 -120 C 90 -100 80 -60 60 -40 L 30 -6 Z" fill="#d98a3a" />
    <path d="M 20 -120 L 70 -120 L 74 -150 L 16 -150 Z" fill="#b56a24" />
    <path d="M -30 -10 C -36 6 -10 14 4 2 L 10 -30" fill="#e39a4c" stroke="#b56a24" strokeWidth={3} />
    <path d="M 30 -6 C 44 4 30 22 14 12" fill="#e39a4c" stroke="#b56a24" strokeWidth={3} />
  </g>
);

/** A woven basket. Draw `part="back"` before what falls in and `part="front"` after. */
export const Basket: React.FC<{ x: number; y: number; w: number; h: number; part: 'back' | 'front' }> = ({ x, y, w, h, part }) => {
  if (part === 'back') {
    return <ellipse cx={x} cy={y} rx={w / 2} ry={w * 0.12} fill="#6e4a24" />;
  }
  const body = `M ${x - w / 2} ${y} L ${x - w * 0.4} ${y + h} Q ${x} ${y + h + w * 0.08} ${x + w * 0.4} ${y + h} L ${x + w / 2} ${y} Q ${x} ${y + w * 0.12} ${x - w / 2} ${y} Z`;
  return (
    <g filter="url(#shadow)">
      <defs>
        <clipPath id="basket-clip"><path d={body} /></clipPath>
      </defs>
      <path d={body} fill="#b9863f" />
      <g clipPath="url(#basket-clip)">
        {Array.from({ length: 6 }, (_, r) => (
          <path key={`r${r}`} d={`M ${x - w / 2} ${y + 14 + r * (h / 6)} Q ${x} ${y + 30 + r * (h / 6)} ${x + w / 2} ${y + 14 + r * (h / 6)}`} stroke="#8f6229" strokeWidth={5} fill="none" opacity={0.7} />
        ))}
        {Array.from({ length: 11 }, (_, c) => (
          <line key={`c${c}`} x1={x - w / 2 + (w * c) / 10} y1={y} x2={x - w * 0.4 + (w * 0.8 * c) / 10} y2={y + h + 20} stroke="#d9a75a" strokeWidth={4} opacity={0.6} />
        ))}
      </g>
      <path d={`M ${x - w / 2} ${y} Q ${x} ${y + w * 0.12} ${x + w / 2} ${y}`} stroke="#8f6229" strokeWidth={14} strokeLinecap="round" fill="none" />
    </g>
  );
};

/**
 * A hand, palm up, seen from the side, holding a ball of soil. close: 0 open … 1
 * fist. crumble: 0 whole ball … 1 broken into crumbs (after the hand opens).
 */
export const SoilHand: React.FC<{ x: number; y: number; close: number; crumble: number; scale?: number }> = ({ x, y, close, crumble, scale = 1 }) => {
  const fingers = [
    { px: 92, py: -6, len: 96, w: 30 },
    { px: 84, py: 14, len: 104, w: 31 },
    { px: 72, py: 32, len: 96, w: 30 },
    { px: 58, py: 48, len: 80, w: 27 },
  ];
  const ballR = 62 * (1 - 0.06 * close);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      {/* forearm + palm */}
      <path d="M -330 150 C -250 120 -160 90 -100 70 L -60 130 C -130 160 -230 200 -320 230 Z" fill={SKIN_DARK} />
      <path d="M -120 40 C -110 -10 -40 -30 40 -24 C 90 -20 112 10 104 44 C 96 84 50 104 -10 104 C -70 104 -126 84 -120 40 Z" fill={SKIN} filter="url(#shadow)" />
      <path d="M -90 50 C -40 64 30 64 80 40" stroke={SKIN_DARK} strokeWidth={4} fill="none" opacity={0.5} />
      {/* the soil ball, or its crumbs */}
      <g>
        <circle cx={0} cy={-30 - ballR * 0.75} r={ballR} fill={C.soil} opacity={1 - crumble} />
        <path d={`M ${-ballR * 0.5} ${-30 - ballR * 1.2} q 20 30 4 60 q -10 24 14 44`} stroke={C.soilDeep} strokeWidth={5} fill="none" opacity={(1 - crumble) * Math.min(1, crumble * 4 + 0.3)} />
        {Array.from({ length: 16 }, (_, i) => {
          const a = rand(i + 500) * TAU;
          const r0 = rand(i + 510) * ballR * 0.8;
          const bx = Math.cos(a) * r0;
          const by = -30 - ballR * 0.75 + Math.sin(a) * r0;
          const fall = crumble * (40 + rand(i + 520) * 60);
          const spread = crumble * (rand(i + 530) - 0.5) * 120;
          const sz = 10 + rand(i + 540) * 16;
          return <circle key={i} cx={bx + spread} cy={Math.min(by + fall, -8 - sz * 0.4)} r={sz * (0.5 + 0.5 * crumble)} fill={i % 3 ? C.soil : C.soilLight} opacity={crumble} />;
        })}
        {Array.from({ length: 8 }, (_, i) => (
          <circle key={`t${i}`} cx={(rand(i + 560) - 0.5) * ballR * 1.4} cy={-30 - ballR * 0.75 + (rand(i + 570) - 0.5) * ballR * 1.4} r={3} fill={C.soilDeep} opacity={0.6 * (1 - crumble)} />
        ))}
      </g>
      {/* thumb: lies along the palm when open, folds over the ball when closed */}
      <g transform={`translate(-78 4) rotate(${-100 + 55 * close})`}>
        <rect x={-18} y={-18} width={92} height={36} rx={18} fill={SKIN} stroke={SKIN_DARK} strokeWidth={2} />
        <line x1={46} y1={-14} x2={46} y2={14} stroke={SKIN_DARK} strokeWidth={2} opacity={0.5} />
      </g>
      {/* fingers: each pivots at its knuckle and curls over the ball */}
      {fingers.map((f, i) => {
        const a = -10 - close * (150 - i * 6);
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

/**
 * A hand reaching in from the upper right, thumb and forefinger pinching at
 * (x, y) — for "a pinch of" powders. rub (−1 … 1) slides the thumb along the
 * finger, the way you rub a pinch to let it fall.
 */
export const PinchHand: React.FC<{ x: number; y: number; scale?: number; rub?: number }> = ({ x, y, scale = 1, rub = 0 }) => {
  const r = rub * 7;
  const stroke = (d: string, w: number, fill: string) => (
    <>
      <path d={d} stroke={SKIN_DARK} strokeWidth={w + 4} strokeLinecap="round" fill="none" />
      <path d={d} stroke={fill} strokeWidth={w} strokeLinecap="round" fill="none" />
    </>
  );
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#shadow)">
      {/* sleeve + forearm from off-frame */}
      <path d="M 150 -250 C 260 -330 420 -470 560 -600 L 700 -440 C 560 -330 380 -200 250 -120 Z" fill={SKIN_DARK} />
      <path d="M 300 -360 L 620 -660 L 760 -500 L 430 -230 Z" fill="#a8774a" />
      <path d="M 300 -360 L 430 -230" stroke="#8a5f38" strokeWidth={18} strokeLinecap="round" />
      {/* middle finger, tucked behind */}
      {stroke('M 112 -150 C 84 -118 64 -88 58 -56', 28, '#d4956c')}
      {/* forefinger reaches down to the pinch (its base hides under the hand) */}
      {stroke('M 96 -160 C 44 -128 10 -76 2 -12', 31, SKIN)}
      <ellipse cx={-2} cy={-22} rx={7} ry={11} fill="#f6dcc8" opacity={0.85} transform="rotate(12 -2 -22)" />
      {/* back of the hand */}
      <ellipse cx={150} cy={-170} rx={92} ry={66} fill={SKIN} transform="rotate(-36 150 -170)" />
      <path d="M 104 -214 C 140 -236 190 -236 220 -214" stroke={SKIN_DARK} strokeWidth={3} fill="none" opacity={0.35} />
      {/* thumb: comes in from below and meets the fingertip */}
      <ellipse cx={168} cy={-112} rx={46} ry={34} fill="#e8b08a" transform="rotate(-30 168 -112)" />
      {stroke(`M 168 -110 C 118 -64 70 -18 ${16 + r} ${4 - r * 0.3}`, 33, '#e8b08a')}
      <ellipse cx={24 + r} cy={0} rx={11} ry={7} fill="#f6dcc8" opacity={0.85} transform={`rotate(-38 ${24 + r} 0)`} />
    </g>
  );
};

/** Straw / dry-leaf mulch along a SoilBed's top. density: pieces per 100 px. */
export const StrawLayer: React.FC<{ x: number; y: number; w: number; thickness?: number; density?: number; seed?: number }> = ({ x, y, w, thickness = 26, density = 9, seed = 0 }) => {
  const n = Math.round((w / 100) * density);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const u = (i + rand(i + seed)) / n;
        const t = bedTop(x, y, w, Math.min(0.995, Math.max(0.005, u)));
        const dy = -rand(i + seed + 1) * thickness + 14;
        const a = (rand(i + seed + 2) - 0.5) * 50;
        const len = 34 + rand(i + seed + 3) * 40;
        return (
          <line
            key={i}
            x1={t.x - (len / 2) * Math.cos((a * Math.PI) / 180)}
            y1={t.y + dy - (len / 2) * Math.sin((a * Math.PI) / 180)}
            x2={t.x + (len / 2) * Math.cos((a * Math.PI) / 180)}
            y2={t.y + dy + (len / 2) * Math.sin((a * Math.PI) / 180)}
            stroke={STRAW[i % STRAW.length]}
            strokeWidth={5}
            strokeLinecap="round"
          />
        );
      })}
    </g>
  );
};

/** A layer of dark compost along a SoilBed's top (thickness in px, `bump` = a heap at u). */
export const CompostLayer: React.FC<{ x: number; y: number; w: number; thickness?: number; heapAt?: number; heap?: number }> = ({ x, y, w, thickness = 18, heapAt = -1, heap = 0 }) => {
  const steps = 60;
  const top: string[] = [];
  const bottom: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const t = bedTop(x, y, w, u);
    const h = thickness * (0.85 + 0.15 * Math.sin(u * 37)) + heap * Math.exp(-Math.pow((u - heapAt) / 0.09, 2));
    top.push(`${i ? 'L' : 'M'} ${t.x.toFixed(1)} ${(t.y - h + 6).toFixed(1)}`);
    bottom.unshift(`L ${t.x.toFixed(1)} ${(t.y + 8).toFixed(1)}`);
  }
  return (
    <g>
      <path d={`${top.join(' ')} ${bottom.join(' ')} Z`} fill="#2b1b0d" />
      {Array.from({ length: Math.round(w / 14) }, (_, i) => {
        const u = rand(i + 600);
        const t = bedTop(x, y, w, u);
        return <circle key={i} cx={t.x} cy={t.y - rand(i + 610) * thickness * 0.8 + 2} r={2 + rand(i + 620) * 3} fill={i % 3 ? '#4a3220' : '#1c1108'} />;
      })}
    </g>
  );
};
