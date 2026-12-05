import React from 'react';
import { Scene } from '../kit/Scene';
import { Motes } from '../kit/Nature';
import { LightBeams, Sun, Moon } from '../kit/Sky';
import { SprayLance } from '../kit/Tools';
import { Chupchu } from '../kit/Chupchu';
import { Sparkle, window01 } from '../kit/Transplant';
import { BroadLeaf } from '../kit/Tea';
import { Bee } from '../kit/GreenManure';
import { LeafyPlant } from '../kit/Plants';
import { SoilBed } from '../kit/Nature';
import {
  DewBead, FineSpray, GlassJar, LeafTwig, PumpSprayer, jarSurfaceY, twigLeafPoint, type TwigLeaf,
} from '../kit/Horsetail';
import {
  Acorn, Aphid, BOTTLE, CLEAR_WATER, GARLIC_WATER, GarlicBit, GarlicBulb, GarlicClove, Mortar, OakLeaf, OpenFlower,
  ScentWisp, SootyPatch, SprayBottle, TRIGGER_NOZZLE, TriggerHead, bottleMouthY,
} from '../kit/Garlic';
import { C } from '../kit/palette';
import { TAU, bump, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

/** A wooden board to lay things on. */
const Board: React.FC = () => (
  <g filter="url(#shadow)">
    <path d="M 60 820 L 1020 790 L 1040 920 L 40 965 Z" fill={C.woodLight} />
    <path d="M 40 965 L 1040 920 L 1040 947 L 42 992 Z" fill={C.woodDark} />
    {[0.2, 0.45, 0.7].map(u => (
      <path key={u} d={`M ${60 + 960 * u} ${820 - 30 * u} L ${40 + 1000 * u} ${965 - 45 * u}`} stroke={C.woodDark} strokeWidth={3} opacity={0.35} />
    ))}
  </g>
);

/** Out-of-focus foliage behind a close-up. */
const BlurredFoliage: React.FC<{ seed: number; y0?: number; count?: number }> = ({ seed, y0 = 420, count = 10 }) => {
  const { p } = useLoop();
  return (
    <g>
      {Array.from({ length: count }, (_, i) => (
        <circle
          key={i}
          cx={40 + rand(seed + i) * 1000}
          cy={y0 + rand(seed + i + 50) * (1000 - y0) + 10 * wave(p, 1, rand(seed + i + 70))}
          r={40 + rand(seed + i + 90) * 60}
          fill={i % 3 ? C.leaf : C.leafLight}
          opacity={0.3}
          filter="url(#softer)"
        />
      ))}
    </g>
  );
};

// ── garlic-gather — garlic, a mortar, a jar of water and a sprayer ──────────
export const GarlicGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 4, 0.1);
  const halo = (i: number, x: number, y: number, rx = 150) => (
    <ellipse cx={x} cy={y} rx={rx} ry={rx * 1.2} fill={C.amberGlow} opacity={0.4 * bump(p, (i + 0.5) / 4, 0.13)} filter="url(#softer)" />
  );
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={235} size={220} />}>
      <Motes count={14} area={[420, 120, 600, 380]} />
      <Board />
      {halo(0, 200, 760)}
      {halo(1, 440, 760)}
      {halo(2, 665, 720)}
      {halo(3, 890, 720)}
      {scaleAt(200, 900, pop(0), (
        <g>
          <ellipse cx={205} cy={905} rx={130} ry={16} fill="#1d1008" opacity={0.3} filter="url(#soft)" />
          <GarlicBulb id="gg1" x={160} y={895} scale={0.82} rotate={-6} />
          <GarlicBulb id="gg2" x={262} y={905} scale={0.68} rotate={9} />
          <GarlicClove x={110} y={935} scale={0.7} rotate={-70} />
          <GarlicClove x={318} y={938} scale={0.66} rotate={64} />
        </g>
      ))}
      {scaleAt(440, 905, pop(1), <Mortar id="ggm" x={440} y={905} w={210} fill={0} />)}
      {scaleAt(665, 895, pop(2), (
        <GlassJar id="ggj" x={665} y={895} w={190} h={250} level={0.62} liquid={CLEAR_WATER} />
      ))}
      {scaleAt(890, 890, pop(3), <PumpSprayer id="ggs" x={880} y={885} scale={0.78} level={0.08} liquid={GARLIC_WATER} />)}
    </Scene>
  );
};

// ── garlic-problem — a leaf with aphids and sooty mold; the aphids leave ────
const LEAF = { x: 140, y: 640, L: 800, W: 235, angle: 82 };
/** World point on the big leaf: along 0 stalk … 1 tip, across −1 … 1. */
const onLeaf = (along: number, across: number, sway = 0) => {
  const a = ((LEAF.angle + sway) * Math.PI) / 180;
  const lx = across * LEAF.W * Math.sin(Math.PI * Math.min(0.97, 0.1 + along * 0.85));
  const ly = -along * LEAF.L;
  return { x: LEAF.x + lx * Math.cos(a) - ly * Math.sin(a), y: LEAF.y + lx * Math.sin(a) + ly * Math.cos(a) };
};
// along, across, size, facing
const APHIDS: [number, number, number, number][] = Array.from({ length: 22 }, (_, i) => [
  0.22 + 0.6 * rand(i + 5000),
  (rand(i + 5010) - 0.5) * 1.15,
  0.95 + 0.5 * rand(i + 5020),
  (rand(i + 5030) - 0.5) * 140,
]);
const SOOT: [number, number, number][] = [
  [0.3, -0.38, 62], [0.46, 0.34, 54], [0.62, -0.18, 70], [0.78, 0.3, 46], [0.2, 0.25, 40], [0.55, 0.05, 36],
];

export const GarlicProblem: React.FC = () => {
  const { p } = useLoop();
  const q = p;
  const sway = 1.2 * wave(p, 1);
  return (
    <Scene mood="morning" light={{ x: 200, y: 180 }}>
      <LightBeams id="gpl" from={{ x: 90, y: 60 }} angle={40} spread={30} count={5} length={1300} width={80} opacity={0.35} />
      <BlurredFoliage seed={5100} />
      <Motes count={12} area={[60, 80, 900, 360]} color="#fff6d8" />
      {/* the stalk, from the left edge */}
      <path d={`M -40 700 Q 60 660 ${LEAF.x} ${LEAF.y}`} stroke={C.leafDeep} strokeWidth={22} strokeLinecap="round" fill="none" />
      <g transform={`translate(${LEAF.x} ${LEAF.y}) rotate(${LEAF.angle + sway})`} filter="url(#shadow)">
        <BroadLeaf id="gp0" L={LEAF.L} W={LEAF.W} tone={0.15} />
      </g>
      {/* sooty mold, clipped to the leaf */}
      <g clipPath="url(#gp0-clip)" transform={`translate(${LEAF.x} ${LEAF.y}) rotate(${LEAF.angle + sway})`}>
        {SOOT.map(([al, ac, r], i) => {
          const lx = ac * LEAF.W * Math.sin(Math.PI * Math.min(0.97, 0.1 + al * 0.85));
          return <SootyPatch key={i} x={lx} y={-al * LEAF.L} r={r} seed={i + 3} squash={0.75} rotate={(rand(i + 5200) - 0.5) * 60} />;
        })}
      </g>
      {/* the garlic scent drifting over the leaf */}
      {Array.from({ length: 6 }, (_, i) => {
        const t = smoothstep(0.04 + i * 0.07, 0.42 + i * 0.07, q);
        return <ScentWisp key={i} x={120 + i * 60} y={380 + (i % 3) * 120 + 20 * wave(p, 2, i * 0.3)} t={t} len={420} opacity={0.55} />;
      })}
      {/* aphids: they walk off the edge and are gone; back on the leaf for the next loop */}
      {APHIDS.map(([al, ac, s, face], i) => {
        const leave = 0.14 + 0.42 * rand(i + 5040);
        const m = q < 0.84 ? smoothstep(leave, leave + 0.26, q) : 0;
        const out = Math.sign(ac || 1) * Math.min(0.92, Math.abs(ac) + m * 0.45);
        const at = onLeaf(al + m * 0.05, out, sway);
        const back = smoothstep(0.86, 0.98, q);
        const gone = 1 - smoothstep(leave + 0.06, leave + 0.2, q);
        const o = q < 0.84 ? gone : back;
        const heading = LEAF.angle + sway + (ac >= 0 ? 90 : -90);
        const facing = m > 0.02 ? heading : LEAF.angle + face;
        return <Aphid key={i} x={at.x} y={at.y} size={s} rotate={facing} step={TAU * 14 * p} opacity={o} tone={rand(i + 5050)} />;
      })}
    </Scene>
  );
};

// ── garlic-steep — crushed garlic sinking slowly through a jar of water ─────
const STEEP = { x: 560, y: 935, w: 380, h: 520, level: 0.74 };
const STEEP_WATER = { deep: '#9fb487', body: '#dbe8cf', light: '#f4f9ea' };

export const GarlicSteep: React.FC = () => {
  const { p } = useLoop();
  const surf = jarSurfaceY(STEEP.h, STEEP.level);
  const floor = -26;
  const half = STEEP.w / 2;
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }}>
      <LightBeams id="gsl" from={{ x: 960, y: 60 }} angle={130} spread={26} count={5} length={1300} width={80} opacity={0.3} />
      <Motes count={12} area={[640, 90, 380, 300]} />
      <Board />
      {/* the emptied mortar and the jar's lid, set aside */}
      <Mortar id="gsm" x={170} y={915} w={190} fill={0.35} />
      <g transform="translate(905 905)" filter="url(#shadow)">
        <ellipse cx={0} cy={0} rx={112} ry={22} fill="#8d949a" />
        <ellipse cx={0} cy={-10} rx={112} ry={22} fill="#c7ccd0" />
        <ellipse cx={-20} cy={-14} rx={60} ry={8} fill="#ffffff" opacity={0.5} />
      </g>
      <GlassJar
        id="gsj" x={STEEP.x} y={STEEP.y} w={STEEP.w} h={STEEP.h} level={STEEP.level} liquid={STEEP_WATER}
        inside={
          <g>
            {/* the settled garlic at the bottom */}
            {Array.from({ length: 26 }, (_, i) => {
              const x = (rand(i + 5300) - 0.5) * half * 1.5;
              const y = floor - Math.abs(x) * 0.05 - rand(i + 5310) * 22;
              return <GarlicBit key={i} x={x} y={y} size={9 + 6 * rand(i + 5320)} seed={i} rotate={rand(i + 5330) * 180} />;
            })}
            {/* bits sinking, one loop from the surface to the bottom */}
            {Array.from({ length: 14 }, (_, i) => {
              const t = fract(p + i / 14);
              const x0 = (rand(i + 5400) - 0.5) * half * 1.3;
              const x = x0 + 18 * Math.sin(TAU * (t * 1.5 + rand(i + 5410)));
              const y = lerp(surf + 14, floor - 14, smoothstep(0, 1, t));
              const o = Math.min(1, t * 10) * (1 - smoothstep(0.88, 1, t));
              return <GarlicBit key={i} x={x} y={y} size={8 + 5 * rand(i + 5420)} seed={i + 40} rotate={360 * t * (rand(i + 5430) > 0.5 ? 1 : -1)} opacity={o} />;
            })}
            {/* a few floating on top */}
            {Array.from({ length: 6 }, (_, i) => (
              <GarlicBit key={i} x={(rand(i + 5500) - 0.5) * half * 1.4} y={surf + 2 + 3 * wave(p, 1, rand(i + 5510))} size={7 + 3 * rand(i + 5520)} seed={i + 80} rotate={30 * wave(p, 1, rand(i + 5530))} />
            ))}
            {/* tiny bubbles */}
            {Array.from({ length: 7 }, (_, i) => {
              const t = fract(p * 2 + i / 7);
              return <circle key={i} cx={(rand(i + 5600) - 0.5) * half * 1.2 + 6 * wave(t, 2)} cy={lerp(floor - 30, surf + 8, t)} r={3 + 3 * rand(i + 5610)} fill="none" stroke="#ffffff" strokeWidth={2} opacity={0.6 * Math.min(1, t * 6) * (1 - t)} />;
            })}
          </g>
        }
      />
    </Scene>
  );
};

// ── garlic-strain — poured through a cloth into a spray bottle ──────────────
const BOT = { x: 660, y: 925 };
const MOUTH_Y = BOT.y + bottleMouthY(); // world y of the bottle mouth
const FUNNEL = { top: MOUTH_Y - 120, w: 250 };
const POUR_JAR = { w: 230, h: 300 };
// time, jar base x, base y, rotation (deg)
const STRAIN_POSE = [
  [0, 250, 905, 0],
  [0.04, 250, 905, 0],
  [0.15, 380, 300, 104],
  [0.42, 378, 300, 108],
  [0.7, 372, 296, 116],
  [0.84, 250, 905, 0],
];

export const GarlicStrain: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + 0.4);
  const [jx, jy, rot] = pose(q, STRAIN_POSE);
  const r = (rot * Math.PI) / 180;
  // the jar's mouth (its frame: 0, -h) in the world
  const lip = { x: jx + POUR_JAR.h * Math.sin(r) + (POUR_JAR.w / 2) * 0.8 * Math.cos(r), y: jy - POUR_JAR.h * Math.cos(r) + (POUR_JAR.w / 2) * 0.8 * Math.sin(r) };
  const flow = window01(q, 0.12, 0.16, 0.68, 0.74);
  const reset = smoothstep(0.88, 0.995, q);
  const level = lerp(0.12, 0.62, smoothstep(0.17, 0.8, q)) * (1 - reset) + 0.12 * reset;
  const hit = { x: BOT.x - 10, y: FUNNEL.top + 26 };
  const stream = `M ${lip.x} ${lip.y} Q ${lerp(lip.x, hit.x, 0.8)} ${lip.y - 4} ${hit.x} ${hit.y}`;
  const caught = smoothstep(0.16, 0.7, q) * (1 - reset);
  const left = 1 - smoothstep(0.14, 0.72, q) * 0.85 * (1 - reset);
  // world-level liquid inside the tilted jar: upright it fills from the
  // lowest corner; tipped, it sits just behind the lip
  const corners = [[-POUR_JAR.w / 2, 0], [POUR_JAR.w / 2, 0], [-POUR_JAR.w * 0.41, -POUR_JAR.h], [POUR_JAR.w * 0.41, -POUR_JAR.h]]
    .map(([cx, cy]) => jy + cx * Math.sin(r) + cy * Math.cos(r));
  const lowY = Math.max(...corners);
  const highY = Math.min(...corners);
  const surfaceY = Math.max(lowY - (lowY - highY) * 0.66 * left, lip.y - 6 - 70 * left);
  return (
    <Scene mood="afternoon" light={{ x: 880, y: 200 }}>
      <Motes count={12} area={[640, 90, 380, 300]} />
      <Board />
      {/* the trigger head, lying on the board while the bottle fills */}
      <TriggerHead x={930} y={908} rotate={-88} scale={0.9} />
      <SprayBottle
        id="gtb" x={BOT.x} y={BOT.y} level={level} liquid={GARLIC_WATER}
        inside={
          <g>
            {Array.from({ length: 6 }, (_, i) => {
              const t = fract(p * 8 + i / 6);
              const ly = lerp(-4, -BOTTLE.h * 0.7, level);
              return <ellipse key={i} cx={(rand(i + 5700) - 0.5) * 16} cy={lerp(-BOTTLE.h - 10, ly, t * t)} rx={4} ry={6 + 6 * t} fill={GARLIC_WATER.light} opacity={flow * Math.min(1, t * 8)} />;
            })}
          </g>
        }
      />
      {/* the funnel with its cloth */}
      <g filter="url(#shadow)">
        <path d={`M ${BOT.x - FUNNEL.w / 2} ${FUNNEL.top} L ${BOT.x - 22} ${MOUTH_Y - 18} L ${BOT.x - 16} ${MOUTH_Y + 30} L ${BOT.x + 16} ${MOUTH_Y + 30} L ${BOT.x + 22} ${MOUTH_Y - 18} L ${BOT.x + FUNNEL.w / 2} ${FUNNEL.top} Z`} fill="#7d9a5c" opacity={0.95} />
      </g>
      <ellipse cx={BOT.x} cy={FUNNEL.top} rx={FUNNEL.w / 2} ry={22} fill="#5e7a44" />
      <path d={`M ${BOT.x - FUNNEL.w / 2 - 14} ${FUNNEL.top + 4} Q ${BOT.x - 80} ${FUNNEL.top + 70} ${BOT.x} ${FUNNEL.top + 74} Q ${BOT.x + 80} ${FUNNEL.top + 70} ${BOT.x + FUNNEL.w / 2 + 14} ${FUNNEL.top + 4} Q ${BOT.x} ${FUNNEL.top - 22} ${BOT.x - FUNNEL.w / 2 - 14} ${FUNNEL.top + 4} Z`} fill={C.cream} />
      {[-0.6, -0.2, 0.25, 0.6].map(u => (
        <path key={u} d={`M ${BOT.x + u * FUNNEL.w * 0.5} ${FUNNEL.top - 4} Q ${BOT.x + u * FUNNEL.w * 0.32} ${FUNNEL.top + 40} ${BOT.x + u * 30} ${FUNNEL.top + 66}`} stroke="#c3b38c" strokeWidth={3} fill="none" opacity={0.7} />
      ))}
      <ellipse cx={BOT.x} cy={FUNNEL.top + 40} rx={lerp(30, 86, flow)} ry={lerp(6, 16, flow)} fill={GARLIC_WATER.body} opacity={0.85 * Math.max(flow, caught * 0.6)} />
      {Array.from({ length: 18 }, (_, i) => {
        const a = rand(i + 5800) * TAU;
        const d = Math.sqrt(rand(i + 5810));
        return <GarlicBit key={i} x={BOT.x + Math.cos(a) * 70 * d} y={FUNNEL.top + 40 + Math.sin(a) * 12 * d} size={7 + 4 * rand(i + 5820)} seed={i + 120} rotate={rand(i + 5830) * 180} opacity={smoothstep(i / 22, i / 22 + 0.12, caught)} />;
      })}
      {/* the jar being poured, its liquid kept level with the ground */}
      <g transform={`translate(${jx} ${jy}) rotate(${rot})`}>
        <GlassJar
          id="gtj" x={0} y={0} w={POUR_JAR.w} h={POUR_JAR.h} level={0}
          inside={
            <g clipPath="url(#gtj-clip)">
              <g transform={`rotate(${-rot})`}>
                <rect x={-600} y={surfaceY - jy} width={1200} height={900} fill={GARLIC_WATER.body} opacity={0.88} />
                <rect x={-600} y={surfaceY - jy} width={1200} height={6} fill={GARLIC_WATER.light} />
              </g>
            </g>
          }
        />
      </g>
      {flow > 0.01 && (
        <g opacity={Math.min(1, flow * 2)} fill="none" strokeLinecap="round">
          <path d={stream} stroke={GARLIC_WATER.deep} strokeWidth={8 + 12 * flow} />
          <path d={stream} stroke={GARLIC_WATER.light} strokeWidth={4 + 4 * flow} />
          <path d={stream} stroke="#fffbe8" strokeWidth={3} strokeDasharray="22 34" strokeDashoffset={-p * 56 * 18} opacity={0.9} />
        </g>
      )}
    </Scene>
  );
};

// ── garlic-test — one sprayed leaf through a day and a night, still healthy ─
/** The sky's clock: θ 0 → π is day (sun left → right), π → 2π night. q 0 = late morning. */
const skyAngle = (p: number) => {
  const u = fract(p + 0.18);
  return u < 0.62 ? (Math.PI * u) / 0.62 : Math.PI + (Math.PI * (u - 0.62)) / 0.38;
};
const TEST_LEAF = { x: 560, y: 770, L: 470, W: 160, angle: 58 };

export const GarlicTest: React.FC = () => {
  const { p } = useLoop();
  const th = skyAngle(p);
  const elev = Math.sin(th);
  const dark = 1 - smoothstep(-0.28, 0.12, elev);
  const sun = { x: 540 - 470 * Math.cos(th), y: 690 - 520 * elev };
  const moon = { x: 540 + 470 * Math.cos(th), y: 690 + 520 * elev };
  // spray late in the afternoon (θ ≈ 0.8π), the drops dry by the next morning
  const u = fract(p + 0.18);
  const sprayOn = (pp: number) => { const uu = fract(pp + 0.18); return window01(uu, 0.42, 0.44, 0.53, 0.55); };
  // drops: on after the spray (u ≈ 0.5), gone by mid-morning (u ≈ 0.2 of the next day)
  const drops = u > 0.48 ? smoothstep(0.49, 0.55, u) : 1 - smoothstep(0.06, 0.2, u);
  const sway = 1.6 * wave(p, 1);
  const rad = ((TEST_LEAF.angle + sway) * Math.PI) / 180;
  const world = (lx: number, ly: number) => ({
    x: TEST_LEAF.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: TEST_LEAF.y + lx * Math.sin(rad) + ly * Math.cos(rad),
  });
  const bottle = { x: 250, y: 1010, s: 0.66 };
  const nozzle = { x: bottle.x + TRIGGER_NOZZLE.x * bottle.s, y: bottle.y + (bottleMouthY() + TRIGGER_NOZZLE.y) * bottle.s };
  const glow = bump(u, 0.32, 0.1);
  return (
    <Scene
      mood="morning"
      light={{ x: sun.x, y: sun.y }}
      sky={
        <g>
          <Sun id="gts" cx={sun.x} cy={sun.y} r={70} warm={1 - elev} opacity={elev > -0.2 ? 1 : 0} />
          <Moon id="gtm" cx={moon.x} cy={moon.y} r={52} phase={0.55} opacity={dark} />
        </g>
      }
    >
      <BlurredFoliage seed={5900} y0={600} count={7} />
      {/* the plant's stem */}
      <path d={`M 520 1100 Q 500 900 ${TEST_LEAF.x} ${TEST_LEAF.y}`} stroke={C.leafDeep} strokeWidth={20} strokeLinecap="round" fill="none" />
      <g transform="translate(528 930) rotate(-62)" filter="url(#shadow)"><BroadLeaf id="gt1" L={250} W={84} tone={0.4} /></g>
      <g transform={`translate(${TEST_LEAF.x} ${TEST_LEAF.y}) rotate(${TEST_LEAF.angle + sway})`} filter="url(#shadow)">
        <BroadLeaf id="gt0" L={TEST_LEAF.L} W={TEST_LEAF.W} tone={0.05} />
      </g>
      {/* drops from the test spray, drying by morning */}
      {Array.from({ length: 16 }, (_, i) => {
        const along = 0.18 + 0.7 * rand(i + 6000);
        const across = (rand(i + 6010) - 0.5) * 1.1 * Math.sin(Math.PI * Math.min(0.95, along * 0.8 + 0.15));
        const at = world(across * TEST_LEAF.W, -along * TEST_LEAF.L);
        const born = 0.49 + 0.04 * rand(i + 6020);
        const g = u > 0.48 ? smoothstep(born, born + 0.03, u) : drops;
        return <DewBead key={i} x={at.x} y={at.y} r={(5 + rand(i + 6030) * 6) * g} opacity={g} />;
      })}
      <FineSpray id="gtsp" aim={() => ({ x: nozzle.x, y: nozzle.y, angle: -30 })} on={sprayOn} spread={26} reach={480} count={200} flights={10} />
      <SprayBottle id="gtb" x={bottle.x} y={bottle.y} scale={bottle.s} level={0.45} liquid={GARLIC_WATER} head />
      {/* night */}
      <rect x={0} y={0} width={1080} height={1080} fill="#1b2140" opacity={0.58 * dark} />
      {Array.from({ length: 24 }, (_, i) => (
        <circle key={i} cx={rand(i + 6100) * 1080} cy={rand(i + 6110) * 420} r={1.5 + 2 * rand(i + 6120)} fill="#fff8e0" opacity={dark * (0.5 + 0.5 * wave(p, 3, rand(i + 6130)))} />
      ))}
      {/* morning: the leaf is still healthy, and it shines */}
      {[0, 1, 2, 3].map(i => {
        const at = world(TEST_LEAF.W * 0.3 * (i % 2 ? 1 : -1), -TEST_LEAF.L * (0.3 + 0.16 * i));
        return <Sparkle key={i} x={at.x} y={at.y} s={26 * bump(u, 0.3 + i * 0.03, 0.06)} />;
      })}
      <circle cx={TEST_LEAF.x + 180} cy={TEST_LEAF.y - 260} r={260} fill={C.amberGlow} opacity={0.18 * glow} filter="url(#softer)" />
    </Scene>
  );
};

// ── garlic-spray — a generous spray over and under the leaves, not the flower ─
const SPRAY_POSE = [
  [0, 900, 250, 150],
  [0.06, 900, 250, 150],
  [0.4, 860, 228, 156],
  [0.48, 1000, 590, 180],
  [0.56, 890, 930, 214],
  [0.9, 850, 945, 207],
  [1, 900, 250, 150],
];
const SPRAY_SHIFT = 0.25;
const sprayNozzle = (p: number) => {
  const q = fract(p + SPRAY_SHIFT);
  const [x, y, angle] = pose(q, SPRAY_POSE);
  return { x, y, angle: angle + 4 * wave(p, 6) };
};
const sprayValve = (p: number) => {
  const q = fract(p + SPRAY_SHIFT);
  return window01(q, 0.05, 0.09, 0.37, 0.41) + window01(q, 0.55, 0.59, 0.87, 0.91);
};
const MAIN = { x: 350, y: 560, L: 500, W: 150 };

export const GarlicSpray: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + SPRAY_SHIFT);
  const nz = sprayNozzle(p);
  const top = window01(q, 0.06, 0.18, 0.36, 0.5);
  const under = window01(q, 0.56, 0.68, 0.86, 0.98);
  const angle = 92 + 2.6 * top - 3.2 * under + 0.8 * wave(p, 2) + (top + under) * 0.5 * Math.sin(TAU * 24 * p);
  const rad = (angle * Math.PI) / 180;
  const world = (lx: number, ly: number) => ({
    x: MAIN.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: MAIN.y + lx * Math.sin(rad) + ly * Math.cos(rad),
  });
  const dry = 1 - smoothstep(0.92, 0.995, q);
  const bee = { x: 210 + 40 * wave(p, 2), y: 760 + 24 * wave(p, 3, 0.2) };
  return (
    <Scene mood="morning" light={{ x: 180, y: 200 }}>
      <LightBeams id="gyl" from={{ x: 80, y: 70 }} angle={38} spread={34} count={6} length={1300} width={85} opacity={0.4} />
      <BlurredFoliage seed={6200} y0={440} count={9} />
      <Motes count={14} area={[60, 80, 700, 400]} color="#fff6d8" />
      {/* the open flower, low on the left: the spray stays away from it */}
      <OpenFlower id="gyf" x={190} y={850} size={0.95} stemTo={1110} sway={3 * wave(p, 1, 0.1)} />
      <Bee x={bee.x} y={bee.y} angle={-10 + 12 * wave(p, 2)} scale={0.9} />
      {/* the shoot, from the left */}
      <path d="M -40 720 Q 140 570 360 560" stroke={C.leafDeep} strokeWidth={24} strokeLinecap="round" fill="none" />
      <g transform={`translate(170 610) rotate(${8 + 2 * wave(p, 1)})`} filter="url(#shadow)"><BroadLeaf id="gy1" L={320} W={100} tone={0.35} /></g>
      <g transform={`translate(${MAIN.x} ${MAIN.y}) rotate(${angle})`} filter="url(#shadow)">
        <BroadLeaf id="gy0" L={MAIN.L} W={MAIN.W} tone={0.05} />
      </g>
      {/* beads on the top face */}
      {Array.from({ length: 30 }, (_, i) => {
        const along = 0.14 + 0.72 * ((i % 10 + 0.2 + rand(i + 6300) * 0.6) / 10);
        const across = -0.12 - 0.5 * ((Math.floor(i / 10) + rand(i + 6310) * 0.8) / 3);
        const at = world(across * MAIN.W * Math.sin(Math.PI * Math.min(0.95, along * 0.8 + 0.15)) * 1.1, -along * MAIN.L);
        const born = 0.1 + 0.26 * rand(i + 6320);
        const g = smoothstep(born, born + 0.05, q);
        return <DewBead key={i} x={at.x} y={at.y} r={(4 + rand(i + 6330) * 5.5) * g} opacity={dry} />;
      })}
      {/* drops hanging underneath after the second pass */}
      {Array.from({ length: 12 }, (_, i) => {
        const along = 0.2 + 0.062 * i;
        const at = world(MAIN.W * 0.92 * Math.sin(Math.PI * Math.min(0.95, along * 0.85 + 0.1)), -along * MAIN.L);
        const born = 0.6 + 0.22 * rand(i + 6340);
        const g = smoothstep(born, born + 0.07, q);
        const r = (7 + rand(i + 6350) * 5) * g;
        return <DewBead key={i} x={at.x} y={at.y + r} r={r} hang={0.55} opacity={dry} />;
      })}
      <FineSpray id="gysp" aim={sprayNozzle} on={sprayValve} spread={34} reach={400} count={230} flights={10} />
      <SprayLance x={nz.x} y={nz.y} rotate={nz.angle - 180} length={720} />
    </Scene>
  );
};

// ── garlic-plan — the sun rises and sets twice over a sprayed plant ─────────
export const GarlicPlan: React.FC = () => {
  const { p } = useLoop();
  const u = fract(2 * p + 0.3);
  // day: u 0 → 0.78 (sun left → right), short night after
  const th = u < 0.78 ? (Math.PI * u) / 0.78 : Math.PI + (Math.PI * (u - 0.78)) / 0.22;
  const elev = Math.sin(th);
  const dark = 1 - smoothstep(-0.3, 0.1, elev);
  const sun = { x: 540 - 460 * Math.cos(th), y: 640 - 470 * elev };
  // a spray each morning and late afternoon
  const mist = bump(u, 0.1, 0.06) + bump(u, 0.66, 0.06);
  const wet = Math.max(smoothstep(0.08, 0.13, u) * (1 - smoothstep(0.22, 0.34, u)), smoothstep(0.64, 0.69, u) * (1 - smoothstep(0.85, 0.97, u)));
  return (
    <Scene
      mood="morning"
      light={{ x: sun.x, y: sun.y }}
      sky={<Sun id="gps" cx={sun.x} cy={sun.y} r={66} warm={1 - elev} opacity={elev > -0.25 ? 1 : 0} />}
    >
      <SoilBed id="gpb" x={160} y={905} w={760} h={110} wet={0.4} />
      <LeafyPlant id="gpp" x={540} y={930} height={420} leaves={9} seed={3} glow={0.2 * wet} />
      {/* the spray: a soft mist over the plant */}
      <g filter="url(#softer)">
        {Array.from({ length: 16 }, (_, i) => (
          <circle key={i} cx={540 + (rand(i + 6400) - 0.5) * 420} cy={690 + (rand(i + 6410) - 0.5) * 320} r={34 + 30 * rand(i + 6420)} fill="#f6fbff" opacity={0.26 * mist} />
        ))}
      </g>
      {Array.from({ length: 14 }, (_, i) => (
        <DewBead key={i} x={540 + (rand(i + 6500) - 0.5) * 330} y={700 + (rand(i + 6510) - 0.5) * 300} r={(5 + 4 * rand(i + 6520)) * wet} opacity={wet} />
      ))}
      <rect x={0} y={0} width={1080} height={1080} fill="#1b2140" opacity={0.55 * dark} />
      {Array.from({ length: 22 }, (_, i) => (
        <circle key={i} cx={rand(i + 6600) * 1080} cy={rand(i + 6610) * 420} r={1.5 + 2 * rand(i + 6620)} fill="#fff8e0" opacity={dark * (0.5 + 0.5 * wave(p, 4, rand(i + 6630)))} />
      ))}
    </Scene>
  );
};

// ── garlic-done — a clean, glossy oak branch; Chupchu is happy ──────────────
const OAK_TWIG = { from: [180, 1130] as [number, number], via: [420, 760] as [number, number], to: [620, 540] as [number, number] };
const OAK_LEAVES: TwigLeaf[] = [
  { s: 0.3, side: -1, angle: 70, L: 300, W: 96, tone: 0.4 },
  { s: 0.42, side: 1, angle: 76, L: 320, W: 100, tone: 0.2 },
  { s: 0.62, side: -1, angle: 64, L: 290, W: 94, tone: 0.1 },
  { s: 0.7, side: 1, angle: 60, L: 270, W: 90, tone: 0.3 },
  { s: 0.88, side: -1, angle: 40, L: 240, W: 82, tone: 0 },
  { s: 1, side: 1, angle: 8, L: 250, W: 86, tone: 0.1 },
];

export const GarlicDone: React.FC = () => {
  const { p } = useLoop();
  const sway = (i: number) => 1.8 * wave(p, 1, i * 0.17);
  return (
    <Scene mood="morning" light={{ x: 190, y: 180 }} overlay={<Chupchu x={905} y={175} size={200} mood="happy" />}>
      <LightBeams id="gdl" from={{ x: 120, y: 90 }} angle={42} spread={32} count={6} length={1350} width={85} opacity={0.42} />
      {Array.from({ length: 10 }, (_, i) => (
        <g key={i} transform={`translate(${40 + rand(i + 6700) * 1000} ${720 + rand(i + 6710) * 340}) rotate(${(rand(i + 6720) - 0.5) * 160 + 2 * wave(p, 1, rand(i + 6730))})`} opacity={0.55} filter="url(#softer)">
          <OakLeaf id={`gdb${i}`} L={170 + rand(i + 6740) * 90} W={60 + rand(i + 6750) * 20} tone={0.5} gloss={0} />
        </g>
      ))}
      <Motes count={16} area={[60, 80, 920, 560]} color="#fff6d8" />
      <LeafTwig
        id="gdt" from={OAK_TWIG.from} via={OAK_TWIG.via} to={OAK_TWIG.to} leaves={OAK_LEAVES} sway={sway} width={26}
        stem={{ deep: C.woodDark, light: C.woodLight }}
        renderLeaf={(leafId, l) => <OakLeaf id={leafId} L={l.L} W={l.W} tone={l.tone} gloss={0.3 + 0.2 * wave(p, 1, l.s)} />}
      />
      {/* acorns hanging from the twig */}
      <Acorn x={455} y={745} scale={0.9} rotate={8 + 3 * wave(p, 1)} />
      <Acorn x={492} y={722} scale={0.8} rotate={-6 + 3 * wave(p, 1, 0.2)} />
      {/* the glossy shine travelling over the clean leaves */}
      {OAK_LEAVES.map((l, i) => {
        const at = twigLeafPoint(OAK_TWIG.from, OAK_TWIG.via, OAK_TWIG.to, l, 0.55, -0.35, sway(i));
        const tw = bump(p, fract(i / OAK_LEAVES.length + 0.05), 0.08);
        return (
          <g key={i}>
            <circle cx={at.x} cy={at.y} r={60} fill={C.amberGlow} opacity={0.35 * tw} filter="url(#soft)" />
            <Sparkle x={at.x} y={at.y} s={30 * tw} />
          </g>
        );
      })}
    </Scene>
  );
};
