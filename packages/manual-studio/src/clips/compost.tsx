import React from 'react';
import { Scene } from '../kit/Scene';
import { Motes } from '../kit/Nature';
import { Droplets } from '../kit/Droplets';
import { SprayLance, WateringCan } from '../kit/Tools';
import { Chupchu } from '../kit/Chupchu';
import { CompostPile, DiggingFork, Worm, compostPilePath } from '../kit/Garden';
import { Sparkle, canSpout, window01 } from '../kit/Transplant';
import {
  BalanceScale, FreshPile, MaterialBit, MaterialHeap, PileSection, PokeStick, PrepBox, PrepBundle, Scoop, ShadeTree, Steam,
  StrawCoat, Thermometer, domePath, domeTop, type PileLayer,
} from '../kit/Compost';
import { C } from '../kit/palette';
import { TAU, bump, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

/** A grassy field over the Scene's ground band, so piles sit on grass. */
const Meadow: React.FC<{ y?: number; id: string }> = ({ y = 796, id }) => {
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

// ── compost-gather — a green heap, a brown heap and a small box of preps ─────
export const CompostGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 3, 0.1);
  const green = { x: 290, y: 880, w: 430, h: 260 };
  const brown = { x: 800, y: 870, w: 450, h: 280 };
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }}>
      <Meadow id="cg" />
      <Motes count={14} area={[80, 120, 920, 420]} />
      {scaleAt(green.x, green.y, pop(0), <MaterialHeap id="cgg" {...green} kind="green" seed={1} />)}
      {scaleAt(brown.x, brown.y, pop(1), <MaterialHeap id="cgb" {...brown} kind="brown" seed={2} />)}
      {/* a few more clippings and dry leaves drifting down onto their heaps */}
      {Array.from({ length: 6 }, (_, i) => {
        const isGreen = i % 2 === 0;
        const heap = isGreen ? green : brown;
        const t = fract(p * 2 + i / 6);
        const land = domeTop(heap.x, heap.y, heap.w, heap.h, 0.3 + 0.4 * rand(i + 3100));
        const fall = smoothstep(0, 0.8, t);
        const x = land.x + wave(t, 1, rand(i + 3110)) * 30 * (1 - fall);
        const y = lerp(260 + rand(i + 3120) * 60, land.y + 4, fall);
        const o = Math.min(1, t * 6) * (1 - smoothstep(0.85, 1, t));
        return (
          <g key={i} opacity={o}>
            <MaterialBit kind={isGreen ? 'green' : 'brown'} leaf={i % 3 === 0} x={x} y={y} i={i * 7 + (isGreen ? 3 : 1)} scale={1.2} rot={wave(t, 2) * 40 * (1 - fall)} />
          </g>
        );
      })}
      {scaleAt(540, 1000, pop(2), <PrepBox x={540} y={1000} w={250} glow={bump(p, 5 / 6, 0.12)} />)}
    </Scene>
  );
};

// ── compost-place — a pile site on bare soil in the dappled shade of a tree ──
export const CompostPlace: React.FC = () => {
  const { p } = useLoop();
  const site = { x: 610, y: 880, rx: 250, ry: 60 };
  const ghost = domePath(site.x, site.y, 2 * site.rx * 0.88, 250, 5, 0);
  return (
    <Scene mood="afternoon" light={{ x: 900, y: 170 }}>
      <Meadow id="cp" />
      {/* the bare-soil patch */}
      <defs>
        <radialGradient id="cp-bare" cx="0.5" cy="0.4" r="0.6">
          <stop offset="0" stopColor={C.soilLight} />
          <stop offset="0.7" stopColor={C.soil} />
          <stop offset="1" stopColor={C.soilDeep} />
        </radialGradient>
      </defs>
      <ellipse cx={site.x} cy={site.y} rx={site.rx} ry={site.ry} fill="url(#cp-bare)" />
      {Array.from({ length: 30 }, (_, i) => {
        const a = rand(i + 3200) * TAU;
        const r = Math.sqrt(rand(i + 3210)) * 0.9;
        return <circle key={i} cx={site.x + Math.cos(a) * site.rx * r} cy={site.y + Math.sin(a) * site.ry * r} r={2 + rand(i + 3220) * 3} fill={i % 2 ? C.soilDeep : '#8e6a44'} opacity={0.7} />;
      })}
      {/* grass edging the patch */}
      {Array.from({ length: 26 }, (_, i) => {
        const a = (i / 26) * TAU;
        const gx = site.x + Math.cos(a) * site.rx * 1.02;
        const gy = site.y + Math.sin(a) * site.ry * 1.05 + 4;
        const sway = wave(p, 1, rand(i + 3230)) * 4;
        return <path key={i} d={`M ${gx} ${gy} q ${sway} -12 ${sway * 1.4 + (Math.cos(a) > 0 ? 6 : -6)} -22`} stroke={i % 2 ? C.leaf : C.moss} strokeWidth={4} strokeLinecap="round" fill="none" />;
      })}
      <ShadeTree id="cpt" x={150} groundY={820} height={700} reach={560} shadeAt={{ x: site.x - 20, y: site.y, rx: site.rx * 1.25, ry: site.ry * 1.5 }} />
      {/* where the pile will go: a soft amber outline that draws itself around */}
      <path d={ghost} fill={C.amberGlow} opacity={0.07 + 0.04 * wave(p, 2)} />
      <path d={ghost} fill="none" stroke={C.amberGlow} strokeWidth={6} strokeLinecap="round" strokeDasharray="4 24" strokeDashoffset={-p * 28 * 4} opacity={0.75 + 0.2 * wave(p, 2)} />
      {/* a few leaves drifting down from the canopy */}
      {Array.from({ length: 3 }, (_, i) => {
        const t = fract(p + i / 3);
        const fall = smoothstep(0, 0.85, t);
        const x = 420 + i * 150 + wave(t, 1.5, rand(i + 3240)) * 50 + 60 * t;
        const y = lerp(300, site.y - 10 + i * 8, fall);
        const o = Math.min(1, t * 6) * (1 - smoothstep(0.85, 1, t));
        return <g key={i} opacity={o}><MaterialBit kind={i === 1 ? 'brown' : 'green'} leaf x={x} y={y} i={10 + i * 5} scale={1.3} rot={wave(t, 2, i * 0.3) * 50} /></g>;
      })}
      <Motes count={12} area={[500, 160, 520, 500]} />
    </Scene>
  );
};

// ── compost-ratio — one green scoop balances two to three brown scoops ───────
const BROWN_SLOTS = [-92, 92, 0];
const LANDS = [0.1, 0.26, 0.42];
const LEAVE: [number, number] = [0.8, 0.92];
const TILTS = [-13, -8, -3, 0];

export const CompostRatio: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster (frame 0) shows the balanced scale
  const q = fract(p + 0.6);
  const leave = smoothstep(LEAVE[0], LEAVE[1], q);
  const land = LANDS.map(a => smoothstep(a, a + 0.08, q));
  const n = land.reduce((s, v) => s + v, 0) * (1 - leave);
  const k = Math.min(2, Math.floor(n));
  const target = lerp(TILTS[k], TILTS[k + 1], n - k);
  const wobble = LANDS.reduce((s, a) => {
    const d = q - (a + 0.08);
    return d > 0 ? s + 2.2 * Math.exp(-d * 22) * Math.sin(TAU * d * 5) : s;
  }, 0);
  const tilt = target + wobble;
  const glow = window01(q, 0.54, 0.6, 0.78, 0.84);
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 180 }}>
      <Meadow id="cr" />
      <Motes count={10} area={[80, 80, 920, 300]} />
      {/* the two heaps the scoops come from */}
      <MaterialHeap id="crg" x={110} y={900} w={260} h={140} kind="green" seed={4} />
      <MaterialHeap id="crb" x={980} y={900} w={280} h={150} kind="brown" seed={5} />
      <BalanceScale
        x={540} y={360} tilt={tilt} arm={290} drop={270} panW={300} groundY={980} glow={glow}
        left={<Scoop x={0} y={2} w={86} kind="green" seed={1} />}
        right={(
          <g>
            {BROWN_SLOTS.map((sx, i) => {
              const fall = land[i];
              if (fall <= 0) return null;
              const up = leave * (240 + i * 30);
              return <Scoop key={i} x={sx} y={2 - (1 - fall) * 330 - up} w={86} kind="brown" seed={i + 2} opacity={Math.min(1, fall * 3) * (1 - leave)} />;
            })}
          </g>
        )}
      />
    </Scene>
  );
};

// ── compost-layers — brown, green and soil layers stack up; a little water ───
const LAYERS: Omit<PileLayer, 'arrive'>[] = [
  { kind: 'brown', h: 70 }, { kind: 'green', h: 44 }, { kind: 'soil', h: 18 },
  { kind: 'brown', h: 70 }, { kind: 'green', h: 44 }, { kind: 'soil', h: 18 }, { kind: 'brown', h: 58 },
];
export const CompostLayers: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the full stack being watered
  const q = fract(p + 0.82);
  const reset = smoothstep(0.93, 0.995, q);
  const layers = LAYERS.map((L, k) => ({ ...L, arrive: smoothstep(0.04 + k * 0.095, 0.11 + k * 0.095, q), seed: k * 41 + 3 }));
  const water = window01(q, 0.72, 0.76, 0.86, 0.9);
  const wet = smoothstep(0.76, 0.86, q) * (1 - reset);
  const total = LAYERS.reduce((s, L) => s + L.h, 0);
  const base = { x: 540, y: 920, w: 860 };
  const can = { x: 150 - 60 * (1 - water), y: 300, rot: 22 + 4 * wave(p, 3) };
  const spout = canSpout(can.x, can.y, can.rot, 0.85);
  return (
    <Scene mood="morning" light={{ x: 820, y: 200 }}>
      <Meadow id="cl" />
      <Motes count={12} area={[80, 80, 920, 360]} color="#fff6d8" />
      {/* the soil the pile is built on, in section */}
      <rect x={0} y={base.y - 4} width={1080} height={200} fill="#3d2814" />
      {Array.from({ length: 40 }, (_, i) => (
        <circle key={i} cx={rand(i + 3300) * 1080} cy={base.y + 10 + rand(i + 3310) * 150} r={2 + rand(i + 3320) * 3} fill={i % 2 ? '#24160a' : '#5a3d20'} opacity={0.7} />
      ))}
      <path d={`M 0 ${base.y - 4} L 1080 ${base.y - 4}`} stroke={C.moss} strokeWidth={8} />
      <g opacity={1 - reset}>
        <PileSection id="cl" x={base.x} y={base.y} w={base.w} layers={layers} wet={wet} />
      </g>
      <g opacity={water}>
        <WateringCan x={can.x} y={can.y} rotate={can.rot} scale={0.85} />
        <Droplets from={spout} spread={360} groundY={base.y - total * 1.2 + 16} throwX={330} count={12} cycles={3} size={10} jitter={24} />
      </g>
    </Scene>
  );
};

// ── compost-preps — a stick makes holes, five bundles go in, a fine spray ────
const PILE = { x: 540, y: 900, w: 780, h: 390 };
const HOLE_U = [0.2, 0.35, 0.5, 0.65, 0.8];
const holeAt = (k: number) => {
  const t = domeTop(PILE.x, PILE.y, PILE.w, PILE.h, HOLE_U[k]);
  return { x: t.x, y: lerp(t.y, PILE.y, 0.2) };
};
const EVENT = (k: number) => 0.03 + k * 0.12;

export const CompostPreps: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the stick at work and a couple of preps in
  const q = fract(p + 0.3);
  const holes = HOLE_U.map((_, k) => holeAt(k));
  const frames: number[][] = [];
  holes.forEach((h, k) => {
    const s = EVENT(k);
    frames.push([s, h.x, h.y - 140], [s + 0.03, h.x, h.y + 50], [s + 0.045, h.x, h.y + 50], [s + 0.075, h.x, h.y - 140]);
  });
  // lifted up out of the frame (out of the spray's way) while the pile is sprayed
  frames.push([0.62, 560, -70], [0.9, 560, -70], [0.99, holes[0].x, holes[0].y - 140]);
  const [sx, sy] = pose(q, frames);
  const nearest = holes.reduce((m, h) => (Math.abs(h.x - sx) < Math.abs(m.x - sx) ? h : m), holes[0]);
  const spray = window01(q, 0.64, 0.68, 0.88, 0.92);
  const marks = 1 - smoothstep(0.9, 0.98, q);
  const lance = { x: 860 + 80 * (1 - spray), y: 300 - 60 * (1 - spray) };
  return (
    <Scene mood="afternoon" light={{ x: 880, y: 200 }}>
      <Meadow id="cpr" />
      <Motes count={10} area={[80, 80, 920, 300]} />
      <FreshPile id="cpp" {...PILE} seed={2} />
      {holes.map((h, k) => {
        const s = EVENT(k);
        const open = smoothstep(s + 0.02, s + 0.04, q) * (1 - smoothstep(s + 0.15, s + 0.19, q));
        const drop = smoothstep(s + 0.08, s + 0.14, q);
        const placed = smoothstep(s + 0.15, s + 0.2, q) * marks;
        const by = lerp(h.y - 300, h.y + 34, drop);
        return (
          <g key={k}>
            {open > 0.01 && <ellipse cx={h.x} cy={h.y} rx={24 * open} ry={11 * open} fill="#1c1006" />}
            {/* the bundle drops in and disappears into the hole */}
            {drop > 0 && drop < 1 && (
              <g>
                <clipPath id={`cpr-b${k}`}><rect x={h.x - 80} y={0} width={160} height={h.y} /></clipPath>
                <g clipPath={`url(#cpr-b${k})`}><PrepBundle x={h.x} y={by} r={20} kind={k} rotate={(1 - drop) * 30} /></g>
              </g>
            )}
            {/* a soft amber mark where a prep now sits */}
            {placed > 0.01 && (
              <g opacity={placed}>
                <circle cx={h.x} cy={h.y} r={26} fill={C.amberGlow} opacity={0.3 + 0.15 * wave(p, 2, k / 5)} filter="url(#soft)" />
                <Sparkle x={h.x} y={h.y - 4} s={9 + 3 * wave(p, 2, k / 5)} />
              </g>
            )}
          </g>
        );
      })}
      {/* the stick: its tip disappears into the pile as it pushes in */}
      <clipPath id="cpr-stick"><rect x={-40} y={-40} width={1160} height={nearest.y + 40} /></clipPath>
      <g clipPath="url(#cpr-stick)"><PokeStick x={sx} y={sy} angle={0} length={480} /></g>
      <g opacity={spray}>
        <ellipse cx={PILE.x + 40} cy={PILE.y - PILE.h + 40} rx={360} ry={90} fill="#ffffff" opacity={0.18} filter="url(#softer)" />
        <Droplets from={{ x: lance.x, y: lance.y }} spread={620} groundY={PILE.y - PILE.h + 60} throwX={-320} count={56} cycles={3} size={4} jitter={120} />
        <SprayLance x={lance.x} y={lance.y} rotate={-40} length={520} />
      </g>
    </Scene>
  );
};

// ── compost-cover — straw settles over the pile ─────────────────────────────
export const CompostCover: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the pile mostly covered
  const q = fract(p + 0.7);
  const settle = smoothstep(0.03, 0.8, q);
  const fade = 1 - smoothstep(0.92, 0.995, q);
  const pile = { x: 540, y: 900, w: 780, h: 380 };
  return (
    <Scene mood="morning" light={{ x: 820, y: 220 }}>
      <Meadow id="cc" />
      <Motes count={14} area={[80, 80, 920, 420]} color="#fff6d8" />
      <FreshPile id="ccp" {...pile} seed={3} />
      <g opacity={fade}>
        <StrawCoat {...pile} density={2.4} seed={10} settle={settle} stagger={0.85} />
      </g>
    </Scene>
  );
};

// ── compost-check — a thermometer in the pile reads warm; faint steam ───────
export const CompostCheck: React.FC = () => {
  const { p } = useLoop();
  const pile = { x: 560, y: 900, w: 780, h: 370 };
  const entry = domeTop(pile.x, pile.y, pile.w, pile.h, 0.4);
  const reading = 0.78 + 0.035 * wave(p, 2) + 0.015 * wave(p, 5);
  const pulse = fract(p * 2);
  return (
    <Scene mood="morning" light={{ x: 840, y: 220 }}>
      <Meadow id="cch" />
      <FreshPile id="cchp" {...pile} seed={4} />
      <StrawCoat {...pile} density={2.4} seed={30} />
      {/* warmth inside the pile */}
      <ellipse cx={pile.x} cy={pile.y - pile.h * 0.4} rx={pile.w * 0.3} ry={pile.h * 0.32} fill={C.amberGlow} opacity={0.14 + 0.06 * wave(p, 1)} filter="url(#softer)" style={{ mixBlendMode: 'screen' }} />
      <Steam x={pile.x + 40} y={pile.y - pile.h + 10} w={pile.w * 0.6} count={6} rise={260} cycles={1} opacity={0.42} />
      <Thermometer x={entry.x} y={entry.y + 50} angle={-14} out={300} reading={reading} r={74} pulse={pulse} />
      <Motes count={10} area={[600, 80, 400, 300]} />
    </Scene>
  );
};

/** A point on CompostPile's left Bézier (t 0 base … 1 top). */
function pileLeft(x: number, y: number, w: number, h: number, t: number) {
  const P = [[x - w / 2, y], [x - w * 0.42, y - h * 0.7], [x - w * 0.2, y - h], [x, y - h]];
  const m = 1 - t;
  const c = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t];
  return { x: c.reduce((s, k, i) => s + k * P[i][0], 0), y: c.reduce((s, k, i) => s + k * P[i][1], 0) };
}

// ── compost-done — Chupchu beside the finished pile, a worm peeks out ───────
export const CompostDone: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + 0.45);
  const pile = { x: 700, y: 900, w: 640, h: 370 };
  const s = pileLeft(pile.x, pile.y, pile.w, pile.h, 0.78);
  const out = window01(q, 0.12, 0.32, 0.74, 0.92);
  const look = wave(q, 2) * 0.35 * out;
  const heading = -Math.PI / 2 - 0.45 + look;
  const ext = -24 + 140 * out;
  const head = { x: s.x + Math.cos(heading) * ext, y: s.y + Math.sin(heading) * ext };
  const outline = compostPilePath(pile.x, pile.y, pile.w, pile.h);
  return (
    <Scene mood="morning" light={{ x: 760, y: 240 }} overlay={<Chupchu x={230} y={470} size={290} mood="happy" />}>
      <Meadow id="cd" />
      <Motes count={18} area={[80, 80, 920, 560]} color="#fff6d8" />
      <DiggingFork x={1010} y={905} rotate={-14} scale={0.85} />
      <CompostPile id="cdp" {...pile} steam={false} />
      {/* rich, crumbly texture on the finished compost */}
      <clipPath id="cd-in"><path d={outline} /></clipPath>
      <g clipPath="url(#cd-in)">
        {Array.from({ length: 260 }, (_, i) => {
          const cx = pile.x + (rand(i + 3400) - 0.5) * pile.w;
          const cy = pile.y - rand(i + 3410) * pile.h;
          const r = 2 + rand(i + 3420) * 6;
          return <circle key={i} cx={cx} cy={cy} r={r} fill={i % 5 === 0 ? '#8a6640' : i % 2 ? '#2a1a0c' : '#4a3220'} opacity={0.75} />;
        })}
        <path d={outline} fill="none" stroke="#8a6640" strokeWidth={18} opacity={0.35} filter="url(#soft)" transform="translate(6 10)" />
      </g>
      <ellipse cx={s.x + 4} cy={s.y + 8} rx={24} ry={9} fill="#120a04" transform={`rotate(-28 ${s.x + 4} ${s.y + 8})`} />
      <clipPath id="cd-out"><path clipRule="evenodd" d={`M -20 -20 H 1100 V 1100 H -20 Z ${outline}`} /></clipPath>
      <g clipPath="url(#cd-out)">
        <Worm x={head.x} y={head.y} angle={heading} phase={p * 2} length={200} width={20} />
      </g>
      {/* a few sparkles over the finished pile */}
      {Array.from({ length: 6 }, (_, i) => {
        const t = fract(p * 2 + i / 6);
        const a = (i / 6) * TAU + p * TAU;
        return <Sparkle key={i} x={pile.x + 40 + Math.cos(a) * 300} y={pile.y - 240 + Math.sin(a) * 140} s={11 * Math.sin(Math.PI * t)} />;
      })}
    </Scene>
  );
};
