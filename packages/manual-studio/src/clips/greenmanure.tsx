import React from 'react';
import { Scene } from '../kit/Scene';
import { Meadow, Motes } from '../kit/Nature';
import { Chupchu } from '../kit/Chupchu';
import { Rake } from '../kit/Garden';
import { LightBeams, Sun } from '../kit/Sky';
import { Sparkle, window01 } from '../kit/Transplant';
import {
  Bee, Cloud, DEFAULT_HEIGHT, FieldSoil, LeafCarpet, ManurePlant, ManureSeed, Rain, Scythe, SeedHand, SeedMound, SeedSack, WoodBowl,
  cropSpots, type CropSpot, type ManureKind,
} from '../kit/GreenManure';
import { C } from '../kit/palette';
import { bump, clamp01, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

// The field: its far edge sits on the Scene ground curve (~812) and runs to the bottom.
const FIELD_BACK = 812;
const depthScale = (d: number) => lerp(0.5, 1.12, d);

/** A mixed cover crop drawn back to front. Each per-plant value is a function of the spot. */
const Crop: React.FC<{
  spots: CropSpot[];
  grow?: (s: CropSpot) => number;
  bloom?: (s: CropSpot) => number;
  lay?: (s: CropSpot) => number;
  dir?: 1 | -1;
}> = ({ spots, grow = () => 1, bloom = () => 0, lay = () => 0, dir = 1 }) => (
  <g>
    {spots.map(s => (
      <ManurePlant
        key={s.seed}
        kind={s.kind}
        x={s.x}
        y={s.y}
        h={DEFAULT_HEIGHT[s.kind]}
        scale={depthScale(s.depth)}
        shade={(1 - s.depth) * 0.22}
        grow={grow(s)}
        bloom={bloom(s)}
        lay={lay(s)}
        dir={dir}
        seed={s.seed}
      />
    ))}
  </g>
);

const FIELD_SPOTS = cropSpots(-40, 1120, FIELD_BACK + 14, 1110, 7, 17, 1);
/** Some plants open their first flowers, the rest stay green. */
const firstFlower = (s: CropSpot) => (rand(s.seed + 77) < 0.4 ? 1 : 0);
const fullBloom = (s: CropSpot) => (rand(s.seed + 77) < 0.72 ? 1 : 0.25);

// ── greenmanure-gather — four sacks of seed (peas, vetch, oats, beans) and the mix ─
const SACK_KINDS: ManureKind[] = ['pea', 'vetch', 'oat', 'bean'];
const SACK_X = [150, 390, 690, 930];

export const GreenmanureGather: React.FC = () => {
  const { p } = useLoop();
  const bowl = { x: 540, y: 932, w: 320 };
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Meadow id="gg" />
      <Motes count={14} area={[420, 100, 600, 420]} />
      {SACK_KINDS.map((kind, i) => {
        // the poster (frame 0) lights the first sack
        const glow = bump(p, i / 4, 0.14);
        return <g key={kind}>{scaleAt(SACK_X[i], 850, 1 + 0.05 * glow, <SeedSack id={`gg-s${i}`} x={SACK_X[i]} y={850} w={210} h={270} kind={kind} seed={i} glow={glow * 0.9} />)}</g>;
      })}
      {/* the bowl of mixed seed in front */}
      <WoodBowl x={bowl.x} y={bowl.y} w={bowl.w} part="back" />
      <SeedMound x={bowl.x} y={bowl.y + 4} rx={bowl.w * 0.44} ry={bowl.w * 0.1} h={26} count={80} seed={9} scale={1.05} />
      <WoodBowl x={bowl.x} y={bowl.y} w={bowl.w} part="front" />
      {/* a few seeds hop from the glowing sack into the bowl */}
      {SACK_KINDS.map((kind, i) => (
        <g key={kind}>
          {Array.from({ length: 5 }, (_, j) => {
            const t0 = i / 4 - 0.06 + j * 0.02;
            const t = fract(p - t0) / 0.15;
            if (t >= 1) return null;
            const from = { x: SACK_X[i] + (rand(i * 9 + j + 6000) - 0.5) * 80, y: 850 - 270 + 30 };
            const to = { x: bowl.x + (rand(i * 9 + j + 6010) - 0.5) * bowl.w * 0.6, y: bowl.y - 18 - rand(i * 9 + j + 6020) * 14 };
            const x = lerp(from.x, to.x, t);
            const y = lerp(from.y, to.y, t) - Math.sin(Math.PI * t) * 230;
            const o = Math.min(1, t * 8) * (1 - smoothstep(0.85, 1, t));
            return <ManureSeed key={j} x={x} y={y} i={i * 9 + j} kind={kind} scale={1.25} rotate={t * 360 * (j % 2 ? 1 : -1)} opacity={o} />;
          })}
        </g>
      ))}
    </Scene>
  );
};

// ── greenmanure-choose — a cool rainy side and a warm sunny side ─────────────
const COOL_SPOTS = cropSpots(-40, 560, FIELD_BACK + 14, 1110, 6, 9, 2, ['pea', 'vetch', 'oat']);
const WARM_SPOTS = cropSpots(520, 1120, FIELD_BACK + 14, 1110, 6, 8, 3, ['bean']);

export const GreenmanureChoose: React.FC = () => {
  const { p } = useLoop();
  // the poster lights the cool side; mid-loop the warm side
  const left = bump(p, 0, 0.25);
  const right = bump(p, 0.5, 0.25);
  return (
    <Scene
      mood="morning"
      light={{ x: 820, y: 260 }}
      sky={(
        <g>
          <defs>
            <linearGradient id="gc-cool" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7f8fa4" />
              <stop offset="0.6" stopColor="#b9c3cc" />
              <stop offset="1" stopColor="#d9ddd6" />
            </linearGradient>
            <clipPath id="gc-skyL"><rect x={0} y={0} width={540} height={1080} /></clipPath>
          </defs>
          <rect x={0} y={0} width={540} height={1080} fill="url(#gc-cool)" />
          <g clipPath="url(#gc-skyL)">
            <Cloud id="gc-c1" x={150} y={300} w={420} tone="rain" seed={1} />
            <Cloud id="gc-c2" x={420} y={220} w={360} tone="rain" seed={2} />
            <Cloud id="gc-c3" x={250} y={150} w={340} tone="rain" seed={3} opacity={0.8} />
          </g>
          <Sun id="gc-sun" cx={820} cy={260} r={74} warm={0.3} />
        </g>
      )}
    >
      <defs>
        <clipPath id="gc-L"><rect x={0} y={0} width={540} height={1080} /></clipPath>
        <clipPath id="gc-R"><rect x={540} y={0} width={540} height={1080} /></clipPath>
      </defs>
      <FieldSoil id="gc" yBack={FIELD_BACK} />
      <g clipPath="url(#gc-L)">
        <FieldSoil id="gcw" yBack={FIELD_BACK} wet={1} />
        <LeafCarpet id="gcl" x1={0} x2={560} yTop={FIELD_BACK - 2} yBottom={1100} cover={1} seed={1} />
        <Crop spots={COOL_SPOTS} />
        {/* the cool, grey light of the rainy side */}
        <rect x={0} y={0} width={540} height={1080} fill="#4f6a8a" opacity={0.2} style={{ mixBlendMode: 'multiply' }} />
        <Rain area={[0, 60, 600, 1010]} count={60} cycles={4} slant={-0.12} length={44} opacity={0.55} seed={1} />
      </g>
      <g clipPath="url(#gc-R)">
        <LightBeams id="gc-b" from={{ x: 820, y: 260 }} angle={110} spread={70} count={5} length={1000} width={70} opacity={0.35} />
        <LeafCarpet id="gcr" x1={520} x2={1120} yTop={FIELD_BACK - 2} yBottom={1100} cover={1} seed={2} />
        <Crop spots={WARM_SPOTS} />
        <rect x={540} y={0} width={540} height={1080} fill={C.amberGlow} opacity={0.1} style={{ mixBlendMode: 'screen' }} />
        <Motes count={12} area={[580, 120, 460, 600]} />
      </g>
      {/* the seam between the two seasons */}
      <rect x={535} y={0} width={10} height={1080} fill={C.cream} opacity={0.9} />
      <rect x={532} y={0} width={16} height={1080} fill="#2a1708" opacity={0.18} filter="url(#soft)" />
      {/* an amber frame lights one side, then the other */}
      <rect x={22} y={22} width={496} height={1036} rx={30} fill="none" stroke={C.amberGlow} strokeWidth={10} opacity={0.85 * left} filter="url(#soft)" />
      <rect x={562} y={22} width={496} height={1036} rx={30} fill="none" stroke={C.amberGlow} strokeWidth={10} opacity={0.85 * right} filter="url(#soft)" />
    </Scene>
  );
};

// ── greenmanure-sow — seed broadcast by hand, then raked in lightly ─────────
interface Flight { x0: number; y0: number; x1: number; y1: number; t0: number; dur: number; depth: number; i: number }
const RELEASE = [0.1, 0.3];
const FLIGHTS: Flight[] = RELEASE.flatMap((r, k) => Array.from({ length: 26 }, (_, j) => {
  const i = k * 26 + j;
  const depth = rand(i + 6100);
  return {
    x0: 380 + (rand(i + 6110) - 0.5) * 50,
    y0: 690 + (rand(i + 6120) - 0.5) * 40,
    x1: 330 + rand(i + 6130) * 720 + k * 0,
    y1: lerp(860, 1050, depth),
    t0: r + rand(i + 6140) * 0.025,
    dur: 0.09 + rand(i + 6150) * 0.07,
    depth,
    i,
  };
}));
const RAKE: [number, number] = [0.44, 0.86];

export const GreenmanureSow: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows seed in the air
  const q = fract(p + 0.16);
  const [hx, hy, hr, close, load] = pose(q, [
    [0, 240, 800, 24, 1, 1],
    [0.05, 220, 812, 30, 1, 1],
    [0.11, 300, 730, -24, 0.05, 0],
    [0.17, 250, 840, 10, 0.7, 0],
    [0.22, 220, 812, 30, 1, 1],
    [0.25, 220, 812, 30, 1, 1],
    [0.31, 300, 730, -24, 0.05, 0],
    [0.4, 60, 1200, 0, 0.6, 0],
    [0.86, 60, 1200, 0, 1, 1],
    [0.97, 240, 800, 24, 1, 1],
    [1, 240, 800, 24, 1, 1],
  ]);
  const rk = smoothstep(RAKE[0], RAKE[1], q);
  const rakeX = lerp(-260, 1340, rk) + 26 * wave(q, 14) * Math.sin(Math.PI * rk);
  const raked = (x: number) => smoothstep(x - 10, x + 90, rakeX) * (1 - smoothstep(0.9, 0.99, q));
  const rakeY = 960;
  return (
    <Scene mood="morning" light={{ x: 820, y: 220 }}>
      <Meadow id="gs" />
      <FieldSoil id="gs" yBack={FIELD_BACK} raked={raked} />
      <Motes count={10} area={[80, 80, 920, 360]} color="#fff6d8" />
      {/* seeds: fly from the hand, rest on the soil, vanish as the rake covers them */}
      {FLIGHTS.map(f => {
        const t = (q - f.t0) / f.dur;
        if (t < 0) return null;
        const s = lerp(0.7, 1.25, f.depth);
        if (t < 1) {
          const x = lerp(f.x0, f.x1, t);
          const y = lerp(f.y0, f.y1, t) - Math.sin(Math.PI * t) * (150 + 120 * rand(f.i + 6160));
          return <ManureSeed key={f.i} x={x} y={y} i={f.i} scale={lerp(1.4, s, t)} rotate={t * 300} opacity={Math.min(1, t * 6)} />;
        }
        const hide = smoothstep(f.x1 - 20, f.x1 + 60, rakeX);
        if (hide >= 1) return null;
        return <ManureSeed key={f.i} x={f.x1} y={f.y1} i={f.i} scale={s} opacity={1 - hide} />;
      })}
      {/* crumbs tumbling ahead of the rake */}
      {rk > 0 && rk < 1 && Array.from({ length: 10 }, (_, i) => {
        const t = fract(q * 12 + rand(i + 6200));
        const cx = rakeX + 80 + t * 70 + (rand(i + 6210) - 0.5) * 120;
        const cy = rakeY + 10 + (rand(i + 6220) - 0.5) * 30 - Math.sin(Math.PI * t) * 20;
        return <circle key={i} cx={cx} cy={cy} r={3 + rand(i + 6230) * 4} fill="#3a2614" opacity={0.9 * Math.sin(Math.PI * t)} />;
      })}
      <Rake x={rakeX} y={rakeY - 4 * Math.abs(wave(q, 14))} rotate={-16} scale={1.05} handle={700} />
      <SeedHand x={hx} y={hy} close={close} load={load} rotate={hr} scale={0.85} />
    </Scene>
  );
};

// ── greenmanure-grow — a dense green carpet comes up under a light rain ─────
export const GreenmanureGrow: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows a well-grown carpet
  const q = fract(p + 0.72);
  const G = smoothstep(0.03, 0.8, q) * (1 - smoothstep(0.9, 0.995, q));
  const grow = (s: CropSpot) => smoothstep(rand(s.seed + 6300) * 0.45, rand(s.seed + 6300) * 0.45 + 0.5, G);
  return (
    <Scene
      mood="morning"
      light={{ x: 860, y: 210 }}
      sky={(
        <g>
          <Cloud id="gg-c1" x={260} y={210} w={460} tone="rain" seed={4} opacity={0.75} />
          <Cloud id="gg-c2" x={760} y={150} w={340} tone="rain" seed={5} opacity={0.55} />
        </g>
      )}
    >
      <Meadow id="ggr" />
      <FieldSoil id="ggr" yBack={FIELD_BACK} wet={0.7} />
      <LeafCarpet id="ggr" x1={-40} x2={1120} yTop={FIELD_BACK - 2} yBottom={1100} cover={G} seed={3} />
      <Crop spots={FIELD_SPOTS} grow={grow} />
      <Rain area={[-40, 0, 1160, 1060]} count={70} cycles={4} slant={-0.1} length={38} opacity={0.42} width={2.5} seed={2} />
    </Scene>
  );
};

// ── greenmanure-cut — first flowers; cut with a scythe and laid down as mulch ─
const CUT: [number, number] = [0.12, 0.72];
const RESET: [number, number] = [0.86, 0.98];

export const GreenmanureCut: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the scythe mid-field
  const q = fract(p + 0.42);
  const s = smoothstep(CUT[0], CUT[1], q);
  const heel = { x: lerp(1560, -80, s), y: 1000 };
  const line = heel.x - 340 + 40;
  const reset = smoothstep(RESET[0], RESET[1], q);
  const lay = (sp: CropSpot) => (q < CUT[0] ? 0 : smoothstep(0, 1, (sp.x - line) / 160));
  const laidShare = q < CUT[0] ? 0 : clamp01((1120 - line) / 1160);
  const scythe = 1 - smoothstep(0.73, 0.79, q);
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 210 }}>
      <Meadow id="gcu" />
      <FieldSoil id="gcu" yBack={FIELD_BACK} />
      <Motes count={12} area={[80, 80, 920, 420]} />
      {/* reset: the standing crop fades in under the mulch, then the mulch fades away */}
      {reset > 0 && (
        <g opacity={smoothstep(0, 0.5, reset)}>
          <LeafCarpet id="gcu2" x1={-40} x2={1120} yTop={FIELD_BACK - 2} yBottom={1100} cover={1} seed={5} />
          <Crop spots={FIELD_SPOTS} bloom={firstFlower} />
        </g>
      )}
      {reset < 1 && (
        <g opacity={1 - smoothstep(0.5, 1, reset)}>
          <LeafCarpet id="gcu1" x1={-40} x2={1120} yTop={FIELD_BACK - 2} yBottom={1100} cover={1} seed={5} dull={0.55 * laidShare} />
          <Crop spots={FIELD_SPOTS} bloom={firstFlower} lay={lay} dir={1} />
        </g>
      )}
      {/* a few cut leaves and petals flick up behind the blade */}
      {q > CUT[0] && q < CUT[1] && Array.from({ length: 8 }, (_, i) => {
        const t = fract(q * 10 + rand(i + 6400));
        const x = heel.x - 300 + rand(i + 6410) * 260 + t * 60;
        const y = heel.y + 10 - Math.sin(Math.PI * t) * (50 + 40 * rand(i + 6420));
        const col = i % 4 === 0 ? '#c896e6' : i % 4 === 1 ? '#f7f2f6' : C.leafLight;
        return <ellipse key={i} cx={x} cy={y} rx={7} ry={4} fill={col} opacity={Math.sin(Math.PI * t)} transform={`rotate(${t * 300} ${x} ${y})`} />;
      })}
      {scythe > 0.01 && (
        <g opacity={scythe}>
          <Scythe x={heel.x} y={heel.y} rotate={5 * wave(q, 5)} scale={1} />
        </g>
      )}
    </Scene>
  );
};

// ── greenmanure-done — bees on the flowers, the soil fully covered ──────────
const BEE_STOPS: [number, number][][] = [
  [[300, 800], [460, 760], [380, 880], [220, 860]],
  [[700, 790], [860, 840], [960, 770], [780, 900]],
  [[560, 860], [640, 780], [520, 760], [620, 920]],
];

export const GreenmanureDone: React.FC = () => {
  const { p } = useLoop();
  return (
    <Scene mood="morning" light={{ x: 820, y: 220 }} overlay={<Chupchu x={220} y={330} size={280} mood="happy" />}>
      <Meadow id="gd" />
      <Motes count={18} area={[80, 80, 920, 560]} color="#fff6d8" />
      <FieldSoil id="gd" yBack={FIELD_BACK} />
      <LeafCarpet id="gd" x1={-40} x2={1120} yTop={FIELD_BACK - 2}yBottom={1100} cover={1} seed={6} />
      <Crop spots={FIELD_SPOTS} bloom={fullBloom} />
      {/* a few soft sparkles over the carpet */}
      {Array.from({ length: 6 }, (_, i) => {
        const t = fract(p * 2 + i / 6);
        return <Sparkle key={i} x={140 + rand(i + 6500) * 820} y={700 + rand(i + 6510) * 140 - t * 40} s={10 * Math.sin(Math.PI * t)} />;
      })}
      {BEE_STOPS.map((stops, b) => {
        // visit each flower in turn (hover 0.1 of the loop), back to the first at the seam
        const o = rand(b + 6600) * 0.2;
        const frames: number[][] = [];
        stops.forEach(([x, y], k) => frames.push([o + k / stops.length, x, y], [o + k / stops.length + 0.1, x, y]));
        frames.push([o + 1, ...stops[0]]);
        const at = (t: number) => pose(t < o ? t + 1 : t, frames);
        const [x, y] = at(p);
        const [nx, ny] = at(fract(p + 0.012));
        // face where it is going (look ahead while hovering)
        const [ax] = at(fract(p + 0.08));
        const dx = Math.abs(nx - x) > 0.3 ? nx - x : ax - x;
        const tilt = Math.max(-18, Math.min(18, (ny - y) * 3));
        const hover = wave(p, 8, b / 3) * 5;
        return <Bee key={b} x={x} y={y - 26 + hover} angle={dx >= 0 ? tilt : 180 - tilt} scale={1.5} seed={b} />;
      })}
    </Scene>
  );
};
