import React from 'react';
import { Scene } from '../kit/Scene';
import { Bucket } from '../kit/Bucket';
import { WaterSurface } from '../kit/Water';
import { WateringCan } from '../kit/Tools';
import { Motes, SoilBed } from '../kit/Nature';
import { LeafyPlant, Dew } from '../kit/Plants';
import { LightBeams } from '../kit/Sky';
import { Chupchu } from '../kit/Chupchu';
import { bedTop } from '../kit/Garden';
import { WoodBowl } from '../kit/GreenManure';
import { CompostHeap, Sparkle, canSpout } from '../kit/Transplant';
import {
  AirPump, AirStone, AirTube, BroadLeaf, CutawayBucket, Foam, MeshBag, RisingBubbles, SurfacePops, TEA, TeaDrop, TeaDropDefs, pumpOutlet,
} from '../kit/Tea';
import { C } from '../kit/palette';
import { TAU, bump, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

// ── tea-gather — a bucket of water, a small air pump, compost and a mesh bag ─
export const TeaGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 4, 0.1);
  const pump = { x: 400, y: 905, s: 0.72 };
  const out = pumpOutlet(pump.x, pump.y, pump.s);
  const stone = { x: 580, y: 925 };
  const bowl = { x: 700, y: 790, w: 270 };
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Motes count={14} area={[420, 120, 600, 440]} />
      {/* a wooden plank to lay things on */}
      <g filter="url(#shadow)">
        <path d="M 60 820 L 1010 790 L 1030 890 L 40 930 Z" fill={C.woodLight} />
        <path d="M 40 930 L 1030 890 L 1030 915 L 42 955 Z" fill={C.woodDark} />
        {[0.2, 0.45, 0.7].map(u => (
          <path key={u} d={`M ${60 + 950 * u} ${820 - 30 * u} L ${50 + 980 * u} ${930 - 40 * u}`} stroke={C.woodDark} strokeWidth={3} opacity={0.35} />
        ))}
      </g>
      {/* back row: the bucket of water and a bowl of compost */}
      {scaleAt(230, 810, pop(0), (
        <Bucket id="tgb" cx={230} top={600} width={290} height={210}>
          {rim => <WaterSurface id="tgw" {...rim} arms={0} rippleCycles={1} />}
        </Bucket>
      ))}
      {scaleAt(bowl.x, bowl.y + 60, pop(2), (
        <g>
          <WoodBowl x={bowl.x} y={bowl.y} w={bowl.w} part="back" />
          <CompostHeap rim={{ cx: bowl.x, cy: bowl.y, rx: bowl.w * 0.47, ry: bowl.w * 0.13 }} heap={70} />
          <WoodBowl x={bowl.x} y={bowl.y} w={bowl.w} part="front" />
        </g>
      ))}
      {/* front row: the pump with its hose and air stone, and the empty mesh bag */}
      {scaleAt(480, 900, pop(1), (
        <g>
          <AirTube points={[out, { x: out.x + 40, y: out.y + 6 }, { x: 520, y: 940 }, { x: 560, y: 948 }, { x: stone.x, y: stone.y - 36 }]} width={9} />
          <AirStone x={stone.x} y={stone.y} scale={0.62} />
          <AirPump x={pump.x} y={pump.y} scale={pump.s} on={0.6} />
        </g>
      ))}
      {/* the empty bag, standing a little slumped at the end of the plank */}
      {scaleAt(905, 905, pop(3), (
        <g>
          <ellipse cx={905} cy={912} rx={70} ry={12} fill="#2a1708" opacity={0.3} filter="url(#soft)" />
          <MeshBag id="tgm" x={898} y={744} w={160} h={200} fill={0.35} rotate={6} />
        </g>
      ))}
    </Scene>
  );
};

// ── tea-setup — a compost bag lowered into the water, the air stone bubbling ─
const SETUP_REST = 520;
const SETUP_TOP = 140;

export const TeaSetup: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the bag touching the water
  const q = fract(p + 0.34);
  const bucket = { cx: 600, top: 560, width: 640, height: 330 };
  const bagX = 650;
  const bagH = 190;
  const [neck] = pose(q, [[0, SETUP_TOP], [0.06, SETUP_TOP], [0.5, SETUP_REST]]);
  const settle = smoothstep(0.5, 0.56, q);
  const bob = settle * 5 * wave(q, 3) * (1 - smoothstep(0.78, 0.84, q));
  const reset = smoothstep(0.84, 0.99, q);
  const pump = { x: 160, y: 960, s: 0.9 };
  const out = pumpOutlet(pump.x, pump.y, pump.s);
  return (
    <Scene mood="morning" light={{ x: 860, y: 190 }}>
      <Motes count={12} area={[640, 80, 380, 360]} color="#fff6d8" />
      <Bucket id="tsb" cx={bucket.cx} top={bucket.top} width={bucket.width} height={bucket.height}>
        {rim => {
          const enter = rim.cy - bagH; // neck height at which the bag touches the water
          const te = (() => {
            // first q where the neck passes `enter` (search the pose; cheap)
            for (let k = 0; k <= 200; k++) if (pose(k / 200, [[0, SETUP_TOP], [0.06, SETUP_TOP], [0.5, SETUP_REST]])[0] >= enter) return k / 200;
            return 0.3;
          })();
          const wet = smoothstep(te, te + 0.15, q);
          const tint = smoothstep(te, 0.84, q) * (1 - reset);
          const below = `M ${rim.cx - rim.rx} ${rim.cy} A ${rim.rx} ${rim.ry} 0 0 0 ${rim.cx + rim.rx} ${rim.cy} Z`;
          const bag = (key: string, y: number, w: number, o: number) => (
            <g key={key} opacity={o}>
              {/* the string, from above the frame */}
              <line x1={bagX} y1={-20} x2={bagX} y2={y + 4} stroke={C.amber} strokeWidth={4} opacity={0.9} />
              <g clipPath="url(#tss-above)"><MeshBag id={`tsm${key}`} x={bagX} y={y} h={bagH} fill={1} wet={w} /></g>
              {/* under water: dimmer, softened and a little squashed by refraction */}
              <g clipPath="url(#tss-below)">
                <g opacity={0.42} filter="url(#soft)" transform={`translate(0 ${rim.cy}) scale(1 0.86) translate(0 ${-rim.cy})`}>
                  <MeshBag id={`tsn${key}`} x={bagX} y={y} h={bagH} fill={1} wet={1} />
                </g>
              </g>
            </g>
          );
          return (
            <>
              <defs>
                <clipPath id="tss-above"><rect x={0} y={-40} width={1080} height={rim.cy + 40} /></clipPath>
                <clipPath id="tss-below"><path d={below} /></clipPath>
                <clipPath id="tss-water"><ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} /></clipPath>
                <radialGradient id="tss-tea" cx="0.5" cy="0.5" r="0.5">
                  <stop offset="0" stopColor={TEA.light} />
                  <stop offset="0.6" stopColor={TEA.mid} />
                  <stop offset="1" stopColor={TEA.body} />
                </radialGradient>
              </defs>
              <WaterSurface id="tsw" {...rim} arms={0} rippleCycles={2} />
              {/* the tea starting to colour the water, spreading out from the bag */}
              <g clipPath="url(#tss-water)">
                <ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} fill="url(#tss-tea)" opacity={0.85 * tint} />
                <ellipse cx={bagX} cy={rim.cy + 30} rx={lerp(40, rim.rx * 0.9, tint)} ry={lerp(16, rim.ry * 0.9, tint)} fill={TEA.light} opacity={0.6 * Math.min(1, tint * 3)} filter="url(#softer)" />
              </g>
              {/* the air stone, bubbling under the surface */}
              <SurfacePops x={390} y={rim.cy + 22} rx={46} ry={18} count={18} cycles={4} size={9} seed={1} />
              {/* rings where the bag enters */}
              {[0, 1, 2].map(i => {
                const t = (q - te - i * 0.05) / 0.22;
                if (t <= 0 || t >= 1) return null;
                return <ellipse key={i} cx={bagX} cy={rim.cy + 6} rx={40 + 170 * t} ry={14 + 60 * t} fill="none" stroke={C.foam} strokeWidth={3} opacity={0.7 * (1 - t)} />;
              })}
              {reset < 1 && bag('a', neck + bob, wet, 1 - reset)}
              {reset > 0 && bag('b', SETUP_TOP, 0, reset)}
            </>
          );
        }}
      </Bucket>
      {/* the hose from the pump, over the rim and down into the water */}
      <AirTube points={[out, { x: out.x + 50, y: out.y - 20 }, { x: 262, y: 700 }, { x: 290, y: 566 }, { x: 330, y: 548 }, { x: 372, y: 576 }]} width={10} />
      <AirPump x={pump.x} y={pump.y} scale={pump.s} on={1} />
    </Scene>
  );
};

// ── tea-brew — a steady stream of bubbles, a light foam building on top ──────
export const TeaBrew: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows a good head of foam
  const q = fract(p + 0.55);
  const foam = smoothstep(0.02, 0.8, q) * (1 - smoothstep(0.84, 1, q));
  const pump = { x: 130, y: 990, s: 0.8 };
  const out = pumpOutlet(pump.x, pump.y, pump.s);
  const bucket = { cx: 580, top: 330, width: 640, height: 600 };
  const bagX = bucket.cx + 150;
  return (
    <Scene mood="afternoon" light={{ x: 880, y: 180 }}>
      <Motes count={12} area={[700, 80, 340, 260]} />
      <CutawayBucket
        id="tbb"
        cx={bucket.cx}
        top={bucket.top}
        width={bucket.width}
        height={bucket.height}
        level={0.84}
        children={g => {
          const stone = { x: g.cx - 70, y: g.floorY + 2 };
          const sy = g.surface.cy;
          return (
            <>
              {/* the hose down the back wall to the stone */}
              <AirTube points={[{ x: g.cx - g.halfW(bucket.top) + 20, y: bucket.top - 8 }, { x: g.cx - g.halfW(bucket.top) + 46, y: bucket.top + 40 }, { x: g.cx - 190, y: g.floorY - 120 }, { x: stone.x - 30, y: g.floorY - 50 }, { x: stone.x, y: stone.y - 34 }]} width={10} opacity={0.85} />
              {/* the bag, hanging in the tea */}
              <line x1={bagX} y1={bucket.top - 30} x2={bagX} y2={sy - 40} stroke={C.amber} strokeWidth={4} />
              <MeshBag id="tbm" x={bagX} y={sy - 40 + 3 * wave(p, 2)} w={150} h={230} fill={1} wet={1} seed={2} />
              <rect x={0} y={sy} width={1080} height={800} fill={TEA.body} opacity={0.38} />
              <AirStone x={stone.x} y={stone.y} scale={0.8} />
              <RisingBubbles x={stone.x} y={stone.y - 36} topY={sy + 6} count={54} cycles={3} size={10} spread={200} jitter={50} seed={1} />
              <RisingBubbles x={stone.x} y={stone.y - 36} topY={sy + 6} count={26} cycles={2} size={6} spread={320} jitter={60} seed={2} />
              {/* a faint shaft of light through the tea */}
              <path d={`M ${g.cx - 240} ${sy} L ${g.cx - 120} ${sy} L ${g.cx + 60} ${g.floorY} L ${g.cx - 60} ${g.floorY} Z`} fill={C.amberGlow} opacity={0.08 + 0.03 * wave(p, 1)} filter="url(#softer)" />
            </>
          );
        }}
        over={g => (
          <>
            {/* the bag's neck sticks out of the tea */}
            <defs><clipPath id="tbb-abv"><rect x={0} y={0} width={1080} height={g.surface.cy} /></clipPath></defs>
            <g clipPath="url(#tbb-abv)"><MeshBag id="tbn" x={bagX} y={g.surface.cy - 40 + 3 * wave(p, 2)} w={150} h={230} fill={1} wet={1} seed={2} /></g>
            <ellipse cx={bagX} cy={g.surface.cy + 4} rx={44 + 4 * wave(p, 2)} ry={10} fill="none" stroke={TEA.foam} strokeWidth={3} opacity={0.6} />
            <SurfacePops x={g.cx - 60} y={g.surface.cy} rx={110} ry={g.surface.ry * 0.55} count={20} cycles={4} size={8} seed={3} />
            <Foam cx={g.cx - 30} cy={g.surface.cy} rx={g.surface.rx * 0.92} ry={g.surface.ry * 0.8} amount={foam} count={150} size={7} seed={1} />
          </>
        )}
      />
      {/* a stick across the rim holds the bag's string */}
      <g filter="url(#shadow)">
        <line x1={bagX - 120} y1={bucket.top - 52} x2={bagX + 150} y2={bucket.top - 14} stroke={C.woodLight} strokeWidth={16} strokeLinecap="round" />
        <line x1={bagX - 120} y1={bucket.top - 56} x2={bagX + 150} y2={bucket.top - 18} stroke="#ffffff" strokeWidth={3} strokeLinecap="round" opacity={0.2} />
      </g>
      <line x1={bagX} y1={bucket.top - 34} x2={bagX} y2={bucket.top + 20} stroke={C.amber} strokeWidth={4} />
      <circle cx={bagX} cy={bucket.top - 34} r={7} fill={C.amber} />
      {/* outside: the hose from the pump up and over the rim */}
      <AirTube points={[out, { x: out.x + 40, y: out.y - 30 }, { x: 228, y: 700 }, { x: 236, y: 420 }, { x: 266, y: 310 }, { x: bucket.cx - bucket.width / 2 + 38, y: bucket.top - 8 }]} width={10} />
      <AirPump x={pump.x} y={pump.y} scale={pump.s} on={1} />
    </Scene>
  );
};

// ── tea-apply — a watering can pours the tea around the plants ──────────────
const BED = { x: 40, y: 770, w: 1000 };
const PLANTS = [
  { u: 0.17, h: 230, seed: 4 },
  { u: 0.46, h: 270, seed: 7 },
  { u: 0.74, h: 240, seed: 10 },
];
const CAN = { s: 0.7, dx: 215, dy: -360 };
/** The can over plant k (right to left), tilted or upright. */
const canAt = (k: number) => {
  const b = bedTop(BED.x, BED.y, BED.w, PLANTS[k].u);
  return [b.x + CAN.dx, b.y + CAN.dy];
};
const POUR = 26;
const UP = 2;
const CAN_POSE: number[][] = [
  [0, ...canAt(2), UP],
  [0.05, ...canAt(2), POUR],
  [0.24, ...canAt(2), POUR],
  [0.28, ...canAt(2), UP],
  [0.36, ...canAt(1), UP],
  [0.4, ...canAt(1), POUR],
  [0.56, ...canAt(1), POUR],
  [0.6, ...canAt(1), UP],
  [0.68, ...canAt(0), UP],
  [0.72, ...canAt(0), POUR],
  [0.86, ...canAt(0), POUR],
  [0.89, ...canAt(0), UP],
  [0.94, canAt(1)[0], canAt(1)[1] - 50, UP],
  [1, ...canAt(2), UP],
];
const POURS: { k: number; a: number; b: number }[] = [
  { k: 2, a: 0.07, b: 0.24 },
  { k: 1, a: 0.42, b: 0.56 },
  { k: 0, a: 0.74, b: 0.86 },
];
const FALL = 0.055;

export const TeaApply: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows tea pouring onto the first plant
  const q = fract(p + 0.14);
  const [cx, cy, rot] = pose(q, CAN_POSE);
  const soak = 1 - smoothstep(0.9, 0.995, q);
  return (
    <Scene mood="morning" light={{ x: 860, y: 190 }}>
      <TeaDropDefs />
      <Motes count={14} area={[80, 100, 920, 380]} color="#fff6d8" />
      <SoilBed id="tab" x={BED.x} y={BED.y} w={BED.w} h={330} />
      {/* dark tea patches soaking in around each plant */}
      {POURS.map(({ k, a, b }) => {
        const base = bedTop(BED.x, BED.y, BED.w, PLANTS[k].u);
        const w = smoothstep(a, b, q) * soak;
        return (
          <g key={k} opacity={w}>
            <ellipse cx={base.x} cy={base.y + 20} rx={120} ry={22} fill="#2a180a" opacity={0.6} filter="url(#soft)" />
            <ellipse cx={base.x - 20} cy={base.y + 16} rx={60} ry={8} fill={TEA.light} opacity={0.25} />
          </g>
        );
      })}
      {PLANTS.map((pl, k) => {
        const base = bedTop(BED.x, BED.y, BED.w, pl.u);
        const fed = POURS.find(o => o.k === k)!;
        const glow = 0.4 * smoothstep(fed.a, fed.b + 0.04, q) * soak;
        return <LeafyPlant key={k} id={`tap${k}`} x={base.x} y={base.y + 14} height={pl.h} leaves={7} seed={pl.seed} glow={glow} light={1} />;
      })}
      {/* drops of tea from the spout, landing in a ring around the stem */}
      {POURS.flatMap(({ k, a, b }) => {
        const base = bedTop(BED.x, BED.y, BED.w, PLANTS[k].u);
        const N = 30;
        return Array.from({ length: N }, (_, j) => {
          const i = k * 100 + j;
          const te = a + ((b - a - FALL) * (j + rand(i + 7600))) / N;
          const t = (q - te) / FALL;
          if (t < 0 || t > 1.7) return null;
          const [ex, ey, er] = pose(te, CAN_POSE);
          const sp = canSpout(ex, ey, er, CAN.s, true);
          const side = j % 2 ? 1 : -1;
          const tx = base.x + side * (35 + rand(i + 7610) * 85);
          const ty = base.y + 16 + (rand(i + 7620) - 0.5) * 22;
          const s = 9 + rand(i + 7630) * 5;
          if (t <= 1) {
            const x = lerp(sp.x, tx, t);
            const y = sp.y + (ty - sp.y) * t * t;
            return <TeaDrop key={i} x={x} y={y} s={s} stretch={1 + 0.5 * t} opacity={Math.min(1, t * 6)} />;
          }
          const v = (t - 1) / 0.7;
          return (
            <g key={i}>
              <ellipse cx={tx} cy={ty} rx={s * (0.8 + v * 2.4)} ry={s * (0.25 + v * 0.6)} fill="none" stroke={TEA.light} strokeWidth={3} opacity={0.9 * (1 - v)} />
              {[-1, 1].map(sd => <circle key={sd} cx={tx + sd * s * (0.6 + v * 1.4)} cy={ty - s * Math.sin(Math.PI * v) * 1.2} r={s * 0.2} fill={TEA.light} opacity={1 - v} />)}
            </g>
          );
        });
      })}
      <g transform={`translate(${cx} 0) scale(-1 1) translate(${-cx} 0)`}>
        <WateringCan x={cx} y={cy} rotate={rot} scale={CAN.s} />
      </g>
    </Scene>
  );
};

// ── tea-done — healthy, glossy leaves with dew in the morning light ─────────
interface LeafSpec { x: number; y: number; a: number; L: number; W: number; tone: number; dew: [number, number, number][] }
// base point, angle (deg; 0 = straight up), size, darker tone, dew [along, across, r]
const LEAVES: LeafSpec[] = [
  { x: 548, y: 905, a: -101, L: 420, W: 118, tone: 0.25, dew: [[0.3, -0.3, 9], [0.7, 0.25, 7]] },
  { x: 566, y: 860, a: 97, L: 410, W: 114, tone: 0.2, dew: [[0.35, 0.3, 10], [0.55, -0.2, 7], [0.82, 0.1, 6]] },
  { x: 556, y: 740, a: -66, L: 340, W: 98, tone: 0.05, dew: [[0.4, 0.3, 9], [0.62, -0.25, 7], [0.8, 0.12, 6]] },
  { x: 566, y: 700, a: 62, L: 330, W: 94, tone: 0, dew: [[0.3, -0.2, 8], [0.58, 0.28, 10]] },
  { x: 560, y: 590, a: -32, L: 240, W: 70, tone: 0, dew: [[0.5, 0.2, 8]] },
  { x: 568, y: 570, a: 28, L: 230, W: 66, tone: 0, dew: [[0.42, -0.25, 7], [0.7, 0.15, 6]] },
  { x: 563, y: 520, a: 4, L: 150, W: 44, tone: 0, dew: [[0.55, 0.1, 6]] },
];
/** Local → world for a leaf with base (x, y), angle a (deg). */
const onLeaf = (l: LeafSpec, a: number, along: number, across: number) => {
  const r = (a * Math.PI) / 180;
  const lx = across * l.W;
  const ly = -along * l.L;
  return { x: l.x + lx * Math.cos(r) - ly * Math.sin(r), y: l.y + lx * Math.sin(r) + ly * Math.cos(r) };
};

export const TeaDone: React.FC = () => {
  const { p } = useLoop();
  const sway = (i: number) => 1.6 * wave(p, 1, i * 0.13);
  // the rolling drop on the lowest left leaf: hold, slide to the tip, swell, drip; a new one beads up
  const drip = LEAVES[0];
  const [along, swell] = pose(p, [[0, 0.42, 1], [0.24, 0.42, 1], [0.58, 0.95, 1], [0.7, 0.97, 1.35]]);
  const tip = onLeaf(drip, drip.a + sway(0), 0.97, 0);
  const fallT = (p - 0.7) / 0.14;
  const regrow = smoothstep(0.74, 1, p);
  return (
    <Scene mood="morning" light={{ x: 200, y: 180 }} overlay={<Chupchu x={860} y={230} size={230} mood="happy" />}>
      <LightBeams id="tdl" from={{ x: 140, y: 120 }} angle={40} spread={30} count={6} length={1300} width={80} opacity={0.4} />
      {/* soft, out-of-focus light behind the plant */}
      {Array.from({ length: 9 }, (_, i) => (
        <circle
          key={i}
          cx={80 + rand(i + 7700) * 920}
          cy={380 + rand(i + 7710) * 420 + 10 * wave(p, 1, rand(i + 7720))}
          r={30 + rand(i + 7730) * 50}
          fill={i % 3 ? '#fff2c9' : C.leafLight}
          opacity={0.16 + 0.06 * wave(p, 1, rand(i + 7740))}
          filter="url(#softer)"
        />
      ))}
      <Motes count={18} area={[80, 80, 920, 620]} color="#fff6d8" />
      {/* the stem */}
      <path d="M 560 1100 C 552 900 572 720 563 520" stroke={C.leafDeep} strokeWidth={18} strokeLinecap="round" fill="none" />
      <path d="M 556 1100 C 548 900 568 720 559 530" stroke={C.leaf} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.6} />
      {LEAVES.map((l, i) => {
        const a = l.a + sway(i);
        return (
          <g key={i}>
            <g transform={`translate(${l.x} ${l.y}) rotate(${a})`}>
              <BroadLeaf id={`tdl${i}`} L={l.L} W={l.W} tone={l.tone} lit={-1} />
            </g>
            {l.dew.map(([u, v, r], j) => {
              const at = onLeaf(l, a, u, v);
              const tw = bump(p, fract(rand(i * 10 + j + 7750) + j * 0.37), 0.08);
              return (
                <g key={j}>
                  <Dew x={at.x} y={at.y} r={r * 1.45} twinkle={tw} />
                  <Sparkle x={at.x + r * 0.3} y={at.y - r * 0.3} s={r * 3.4 * tw} />
                </g>
              );
            })}
          </g>
        );
      })}
      {/* the rolling drop */}
      {p < 0.7 && (() => {
        const at = onLeaf(drip, drip.a + sway(0), along, 0.04);
        return <Dew x={at.x} y={at.y} r={10 * swell} twinkle={bump(p, 0.45, 0.1)} />;
      })()}
      {fallT > 0 && fallT < 1 && (
        <g opacity={1 - smoothstep(0.7, 1, fallT)}>
          <Dew x={tip.x} y={tip.y + 260 * fallT * fallT} r={12} />
        </g>
      )}
      {regrow > 0 && (() => {
        const at = onLeaf(drip, drip.a + sway(0), 0.42, 0.04);
        return <Dew x={at.x} y={at.y} r={10 * regrow} />;
      })()}
      {/* a couple of sparkles drifting up past the leaves */}
      {Array.from({ length: 4 }, (_, i) => {
        const t = fract(p + i / 4);
        const a = (i / 4) * TAU;
        return <Sparkle key={i} x={560 + Math.cos(a) * 300 + 20 * wave(t, 1)} y={760 - 300 * t} s={12 * Math.sin(Math.PI * t)} opacity={0.7} />;
      })}
    </Scene>
  );
};
