import React from 'react';
import { Scene } from '../kit/Scene';
import { Bucket } from '../kit/Bucket';
import { WaterSurface } from '../kit/Water';
import { Brush } from '../kit/Tools';
import { Meadow, Motes, Sprout } from '../kit/Nature';
import { LightBeams, SunPosition } from '../kit/Sky';
import { Chupchu } from '../kit/Chupchu';
import { Worm } from '../kit/Garden';
import { SoilSection, WetGlints } from '../kit/Sowing';
import { Sparkle } from '../kit/Transplant';
import { DewBead } from '../kit/Horsetail';
import { TEA, TeaDrop, TeaDropDefs } from '../kit/Tea';
import { CompostBarrel, Cow, Crumb, FruitTree, HumusHeap, MoistSoil, RailFence, WoodScoop, scoopLip } from '../kit/Orchard';
import { C } from '../kit/palette';
import { TAU, bump, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

// ── cpp-gather — a barrel of dark compost, a bucket, cows on the far pasture ─
export const CppGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.06 * bump(p, (i + 0.5) / 2, 0.16);
  const graze = (c: number) => 1 - bump(p, c, 0.2);
  const barrel = { x: 700, y: 970 };
  const bucket = { cx: 300, top: 808, width: 270, height: 175 };
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 210 }} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Motes count={14} area={[420, 120, 600, 380]} />
      {/* the far pasture, with cows grazing behind a rail fence */}
      <Meadow id="cpg" y={690} />
      <Cow x={150} y={723} scale={0.82} coat={0} graze={graze(0.2)} seed={1} />
      <Cow x={455} y={706} scale={0.66} coat={1} flip graze={graze(0.7)} seed={2} />
      <Cow x={985} y={710} scale={0.9} coat={2} graze={graze(0.48)} seed={3} />
      <RailFence x1={-20} x2={1100} y={776} y2={752} height={44} gap={140} />
      {/* haze that pushes the pasture into the distance */}
      <rect x={-40} y={610} width={1160} height={150} fill="#f5ddb0" opacity={0.16} filter="url(#softer)" />
      {/* a patch of trodden earth for the things in front */}
      <ellipse cx={520} cy={985} rx={520} ry={84} fill={C.soil} opacity={0.75} filter="url(#softer)" />
      {scaleAt(barrel.x, barrel.y, pop(0), (
        <g>
          <CompostBarrel id="cpgb" x={barrel.x} y={barrel.y} w={300} h={250} heap={58} />
          <HumusHeap x={barrel.x} y={barrel.y - 236} w={238} h={70} seed={9} r={13} />
        </g>
      ))}
      {scaleAt(bucket.cx, bucket.top + bucket.height, pop(1), (
        <Bucket id="cpgk" {...bucket}>
          {rim => <WaterSurface id="cpgw" {...rim} arms={0} rippleCycles={1} />}
        </Bucket>
      ))}
      {/* a few crumbs spilled by the barrel, and grass in the foreground */}
      {Array.from({ length: 12 }, (_, i) => (
        <Crumb key={i} x={530 + rand(i + 6000) * 360} y={990 + rand(i + 6010) * 40} r={4 + rand(i + 6020) * 8} i={i} />
      ))}
      {Array.from({ length: 40 }, (_, i) => {
        const gx = i < 20 ? rand(i + 6030) * 170 : 900 + rand(i + 6030) * 180;
        const gy = 970 + rand(i + 6040) * 110;
        const sway = wave(p, 1, rand(i + 6050)) * 6;
        return <path key={`g${i}`} d={`M ${gx} ${gy} q ${sway * 0.5} -30 ${sway + (i % 2 ? 12 : -12)} ${-44 - rand(i + 6060) * 30}`} stroke={i % 3 ? C.leaf : C.leafLight} strokeWidth={6} strokeLinecap="round" fill="none" />;
      })}
    </Scene>
  );
};

// ── cpp-timing — afternoon light on moist soil ───────────────────────────────
const SHOOTS = [
  { x: 270, y: 880, s: 0.85 },
  { x: 590, y: 800, s: 0.5 },
  { x: 850, y: 940, s: 1.05 },
];

export const CppTiming: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + 0.46);
  // the sun sinks through the afternoon, slips away, and starts again high up;
  // the light on the ground eases back while it is out of sight
  const low = q < 0.9 ? q / 0.9 : 1 - smoothstep(0.9, 1, q);
  const t = 0.34 + 0.46 * Math.min(1, q / 0.96);
  const fade = smoothstep(0, 0.06, q) * (1 - smoothstep(0.91, 0.97, q));
  const sunX = 560 + 360 * t;
  const sunY = 170 + 480 * Math.pow(t, 1.4);
  return (
    <Scene mood="afternoon" light={{ x: lerp(690, 850, low), y: lerp(260, 500, low) }} sky={<SunPosition t={t} horizonY={650} opacity={fade} />}>
      {/* the sky deepens to a warmer tone as the afternoon goes on */}
      <defs>
        <linearGradient id="cpt-warm" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d9774a" stopOpacity="0.4" />
          <stop offset="0.55" stopColor="#e98f4a" stopOpacity="1" />
          <stop offset="1" stopColor="#e98f4a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={1080} height={740} fill="url(#cpt-warm)" opacity={0.24 * low} style={{ mixBlendMode: 'multiply' }} />
      <MoistSoil id="cpt" y={712} low={low} sunX={lerp(690, 850, low)} />
      <WetGlints area={[90, 760, 900, 270]} count={26} seed={4} />
      {SHOOTS.map((s, i) => (
        <g key={i}>
          {/* its shadow stretches away from the sun as the afternoon goes on */}
          {(() => {
            const len = s.s * lerp(130, 290, low);
            const tx = s.x - len;
            const ty = s.y + len * 0.2;
            const a = (Math.atan2(s.y - ty, s.x - tx) * 180) / Math.PI;
            return (
              <g fill="#0e0702" opacity={0.6} filter="url(#soft)">
                <path d={`M ${s.x} ${s.y - 8 * s.s} L ${tx} ${ty - 4 * s.s} L ${tx} ${ty + 4 * s.s} L ${s.x} ${s.y + 9 * s.s} Z`} />
                {/* the two seed leaves, opening out from the end of the stem's shadow */}
                <g transform={`translate(${tx} ${ty}) rotate(${a}) scale(${s.s})`}>
                  <path d="M 4 0 C -24 -34 -84 -38 -112 -20 C -82 -4 -36 4 4 0 Z" />
                  <path d="M 4 0 C -24 30 -76 38 -102 24 C -76 6 -34 -4 4 0 Z" />
                </g>
              </g>
            );
          })()}
          <Sprout x={s.x} y={s.y} grow={0.92} scale={s.s} />
          {/* a bead of moisture on a leaf */}
          <DewBead x={s.x + 52 * s.s} y={s.y - 164 * s.s} r={12 * s.s} />
          <Sparkle x={s.x + 55 * s.s} y={s.y - 169 * s.s} s={26 * s.s * bump(p, 0.18 + i * 0.3, 0.1)} />
        </g>
      ))}
      <LightBeams id="cptl" from={{ x: sunX + 60, y: sunY - 40 }} angle={138} spread={34} count={5} length={1200} width={80} opacity={0.42 * fade} />
      <Motes count={18} area={[120, 420, 880, 380]} color="#ffe7ac" />
    </Scene>
  );
};

// ── cpp-dose — a small scoop of dark compost into a bucket of water ──────────
// scoop pose: [time, x, y, rotate]
const SCOOP: number[][] = [
  [0, 650, 340, 0],
  [0.1, 650, 340, 0],
  [0.24, 628, 350, -30],
  [0.5, 614, 350, -54],
  [0.58, 618, 346, -54],
  [0.65, 690, 300, -6],
  [0.76, 1340, 90, 12],
  [0.8, 1340, 90, 0],
  [0.95, 650, 340, 0],
  [1, 650, 340, 0],
];
const SCOOP_S = 1.3;
const POUR_A = 0.18;
const POUR_B = 0.52;
const DROP_T = 0.09;

export const CppDose: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the compost pouring in
  const q = fract(p + 0.36);
  const [sx, sy, rot] = pose(q, SCOOP);
  // refilled while it is out of the frame
  const load = q < 0.77 ? 1 - smoothstep(POUR_A + 0.02, POUR_B, q) : 1;
  const tint = smoothstep(POUR_A + DROP_T, 0.68, q) * (1 - smoothstep(0.84, 0.99, q));
  const bucket = { cx: 500, top: 660, width: 640, height: 310 };
  const water = bucket.top + 4;
  const N = 110;
  const bits = Array.from({ length: N }, (_, i) => {
    const te = POUR_A + (POUR_B - POUR_A) * ((i + rand(i + 6100)) / N);
    const [ex, ey, er] = pose(te, SCOOP);
    const lip = scoopLip(ex, ey, er, SCOOP_S);
    const x0 = lip.x + (rand(i + 6110) - 0.3) * 34;
    const y0 = lip.y + (rand(i + 6120) - 0.5) * 16;
    const tx = lip.x - 55 + (rand(i + 6130) - 0.5) * 110;
    const ty = water + (rand(i + 6140) - 0.35) * 70;
    return { i, te, x0, y0, tx, ty, r: 5 + Math.pow(rand(i + 6150), 2) * 13 };
  });
  return (
    <Scene mood="morning" light={{ x: 220, y: 200 }}>
      <Motes count={14} area={[60, 90, 960, 420]} color="#fff6d8" />
      <Bucket id="cpd" {...bucket}>
        {rim => (
          <>
            <defs>
              <clipPath id="cpd-water"><ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} /></clipPath>
              <radialGradient id="cpd-brew" cx="0.5" cy="0.5" r="0.5">
                <stop offset="0" stopColor={TEA.deep} />
                <stop offset="0.55" stopColor={TEA.body} />
                <stop offset="1" stopColor={TEA.light} />
              </radialGradient>
            </defs>
            <WaterSurface id="cpdw" {...rim} arms={0} rippleCycles={1} />
            <g clipPath="url(#cpd-water)">
              <ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} fill="url(#cpd-brew)" opacity={0.86 * tint} />
              {/* a dark cloud spreading from where the compost lands */}
              <ellipse cx={440} cy={rim.cy + 8} rx={lerp(40, 250, tint)} ry={lerp(14, 76, tint)} fill={TEA.deep} opacity={0.6 * Math.min(1, tint * 2.4)} filter="url(#softer)" />
              {/* crumbs floating for a moment, then sinking */}
              {bits.map(b => {
                const age = (q - b.te - DROP_T) / 0.3;
                if (age <= 0 || age >= 1) return null;
                const drift = (b.tx - 440) * 0.35 * smoothstep(0, 1, age);
                return <Crumb key={b.i} x={b.tx + drift} y={b.ty + 8 * age} r={b.r * (1 - 0.45 * age)} i={b.i} opacity={1 - smoothstep(0.35, 1, age)} />;
              })}
            </g>
          </>
        )}
      </Bucket>
      <WoodScoop id="cpds" x={sx} y={sy} rotate={rot} scale={SCOOP_S} load={load} />
      {/* falling compost and the splashes it makes */}
      {bits.map(b => {
        const t = (q - b.te) / DROP_T;
        if (t < 0 || t > 1.8) return null;
        if (t <= 1) {
          return <Crumb key={b.i} x={lerp(b.x0, b.tx, t)} y={b.y0 + (b.ty - b.y0) * t * t} r={b.r} i={b.i} rotate={t * 140 * (rand(b.i + 6160) - 0.5)} />;
        }
        if (b.i % 3) return null;
        const v = (t - 1) / 0.8;
        return (
          <g key={b.i}>
            <ellipse cx={b.tx} cy={b.ty} rx={12 + 52 * v} ry={4 + 17 * v} fill="none" stroke={C.foam} strokeWidth={3} opacity={0.75 * (1 - v)} />
            {[-1, 1].map(s => <circle key={s} cx={b.tx + s * (10 + 30 * v)} cy={b.ty - 42 * Math.sin(Math.PI * v)} r={4.5} fill={C.waterLight} opacity={1 - v} />)}
          </g>
        );
      })}
    </Scene>
  );
};

// ── cpp-apply — big drops falling around the base of a fruit tree ────────────
const TREE = { x: 600, y: 868 };
const RING = { rx: 295, ry: 78, cy: 896 };
const FLIGHT = 0.25;
const BRUSH = { x: 150, y: 640, s: 1.45 };
/** From the brush's pivot to the tips of its bristles, before scaling. */
const BRISTLES = 55;
/** Brush angle over one flick (two per loop): sweep right, linger, draw back. */
const FLICK: number[][] = [[0, -22], [0.1, -92], [0.24, -98], [0.7, -40], [0.9, -18], [1, -22]];
const PER_BURST = 17;

const APPLY_DROPS = Array.from({ length: PER_BURST * 2 }, (_, i) => {
  const burst = i < PER_BURST ? 0 : 1;
  const j = i % PER_BURST;
  const a = ((j + burst * 0.5 + (rand(i + 6200) - 0.5) * 0.5) / PER_BURST) * TAU;
  const rr = 0.78 + 0.3 * rand(i + 6210);
  return {
    i,
    // they leave once the brush has swung forward
    te: burst * 0.5 + 0.035 + 0.045 * rand(i + 6220),
    tx: TREE.x + Math.cos(a) * RING.rx * rr,
    ty: RING.cy + Math.sin(a) * RING.ry * rr,
    back: Math.sin(a) < -0.1,
    s: 15 + 9 * rand(i + 6230),
    // a flat arc: no drop climbs above the brush
    lift: 20 + 40 * rand(i + 6240),
  };
});

export const CppApply: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows a burst of drops in the air
  const q = fract(p + 0.21);
  const rot = pose(fract(q * 2), FLICK)[0];
  // a drop leaves from the bristle tips, where the brush was when it let go
  const tipAt = (te: number) => {
    const a = (pose(fract(te * 2), FLICK)[0] * Math.PI) / 180;
    return { x: BRUSH.x - BRISTLES * BRUSH.s * Math.sin(a), y: BRUSH.y + BRISTLES * BRUSH.s * Math.cos(a) };
  };
  const drops = (back: boolean) => APPLY_DROPS.filter(d => d.back === back).map(d => {
    const age = fract(q - d.te);
    const t = age / FLIGHT;
    if (t > 1) return null;
    const from = tipAt(d.te);
    const at = (u: number) => ({ x: lerp(from.x, d.tx, u), y: lerp(from.y, d.ty, u * u) - Math.sin(Math.PI * u) * d.lift });
    const here = at(t);
    const next = at(Math.min(1, t + 0.02));
    const prev = at(Math.max(0, t - 0.02));
    // the drop's point trails behind it along the arc
    const heading = (Math.atan2(next.y - prev.y, next.x - prev.x) * 180) / Math.PI - 90;
    const s = d.s * (back ? 0.82 : 1);
    return (
      <g key={d.i} transform={`translate(${here.x} ${here.y}) rotate(${heading})`} opacity={Math.min(1, t * 7)}>
        <path d={`M 0 ${-s * 1.55} C ${s * 0.45} ${-s * 0.6} ${s * 0.72} ${s * 0.05} ${s * 0.72} ${s * 0.36} C ${s * 0.72} ${s * 0.86} ${s * 0.35} ${s * 1.14} 0 ${s * 1.14} C ${-s * 0.35} ${s * 1.14} ${-s * 0.72} ${s * 0.86} ${-s * 0.72} ${s * 0.36} C ${-s * 0.72} ${s * 0.05} ${-s * 0.45} ${-s * 0.6} 0 ${-s * 1.55} Z`} fill="none" stroke="#fff2d4" strokeWidth={2} opacity={0.45} />
        <TeaDrop x={0} y={0} s={s * 1.14} stretch={1.18} />
      </g>
    );
  });
  const landings = (back: boolean) => APPLY_DROPS.filter(d => d.back === back).map(d => {
    const since = fract(q - d.te - FLIGHT);
    const wet = Math.pow(1 - since, 1.6);
    const v = since / 0.09;
    return (
      <g key={d.i}>
        <ellipse cx={d.tx} cy={d.ty + 6} rx={d.s * 1.9} ry={d.s * 0.55} fill="#170c04" opacity={0.6 * wet} filter="url(#soft)" />
        <ellipse cx={d.tx - d.s * 0.4} cy={d.ty + 3} rx={d.s * 0.6} ry={d.s * 0.14} fill={TEA.light} opacity={0.6 * wet * wet} />
        {v < 1 && (
          <g>
            <ellipse cx={d.tx} cy={d.ty + 4} rx={d.s * (0.9 + 2.2 * v)} ry={d.s * (0.3 + 0.65 * v)} fill="none" stroke="#f0cd93" strokeWidth={4} opacity={1 - v} />
            {[-1, 1].map(sd => <circle key={sd} cx={d.tx + sd * d.s * (0.7 + 1.5 * v)} cy={d.ty - d.s * 1.5 * Math.sin(Math.PI * v)} r={d.s * 0.26} fill={TEA.light} opacity={1 - v} />)}
          </g>
        )}
      </g>
    );
  });
  const bucket = { cx: 148, top: 884, width: 220, height: 140 };
  return (
    <Scene mood="afternoon" light={{ x: 920, y: 220 }}>
      <TeaDropDefs />
      <Motes count={12} area={[40, 80, 1000, 560]} />
      <Meadow id="cpa" y={756} />
      {/* the open ring of soil around the trunk */}
      <ellipse cx={TREE.x} cy={RING.cy} rx={RING.rx + 78} ry={RING.ry + 34} fill="#7a5530" />
      <ellipse cx={TREE.x} cy={RING.cy} rx={RING.rx + 60} ry={RING.ry + 24} fill="#563a1f" />
      <ellipse cx={TREE.x} cy={RING.cy - 22} rx={RING.rx * 0.7} ry={RING.ry * 0.7} fill="#1c1006" opacity={0.32} filter="url(#softer)" />
      {Array.from({ length: 90 }, (_, i) => {
        const a = rand(i + 6300) * TAU;
        const rr = Math.sqrt(rand(i + 6310));
        return <Crumb key={i} x={TREE.x + Math.cos(a) * (RING.rx + 55) * rr} y={RING.cy + Math.sin(a) * (RING.ry + 20) * rr} r={3 + rand(i + 6320) * 7} i={i} />;
      })}
      {landings(true)}
      {drops(true)}
      <FruitTree id="cpat" x={TREE.x} groundY={TREE.y} height={790} width={720} fruits={14} />
      {landings(false)}
      {/* the bucket the drops come from */}
      <Bucket id="cpak" {...bucket}>
        {rim => (
          <>
            <WaterSurface id="cpaw" {...rim} arms={0} rippleCycles={2} />
            <ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} fill={TEA.body} />
            <ellipse cx={rim.cx - 24} cy={rim.cy - 6} rx={34} ry={8} fill={TEA.light} opacity={0.5 + 0.15 * wave(p, 2)} />
          </>
        )}
      </Bucket>
      {drops(false)}
      <Brush x={BRUSH.x} y={BRUSH.y} rotate={rot} scale={BRUSH.s} />
    </Scene>
  );
};

// ── cpp-done — soil with worms and fresh crumbly humus ───────────────────────
const SURF = (x: number) => 640 + 14 * Math.sin(x / 150) + 7 * Math.sin(x / 47);
const TUNNEL_WORMS = [
  { x: 420, y: 800, angle: 0.12, length: 190, width: 21, seed: 0 },
  { x: 690, y: 935, angle: Math.PI - 0.12, length: 210, width: 23, seed: 0.35 },
  { x: 930, y: 750, angle: -0.36, length: 150, width: 18, seed: 0.62 },
  { x: 255, y: 985, angle: -0.18, length: 160, width: 19, seed: 0.8 },
];
const HEAP = { x: 640, y: 668, w: 600, h: 215 };
const HOLE = { x: 590, y: 472 };

export const CppDone: React.FC = () => {
  const { p } = useLoop();
  // the worm on top rises out of the humus, looks about and slips back
  const out = lerp(72, 128, 0.5 + 0.5 * wave(p, 1, 0.12));
  const look = 0.38 * wave(p, 2);
  return (
    <Scene mood="morning" light={{ x: 820, y: 220 }} overlay={<Chupchu x={230} y={270} size={250} mood="happy" />}>
      <LightBeams id="cpnl" from={{ x: 960, y: 90 }} angle={130} spread={30} count={5} length={1100} width={80} opacity={0.35} />
      <Motes count={18} area={[380, 80, 660, 460]} color="#fff6d8" />
      <SoilSection id="cpn" y={640} top={SURF} />
      {/* a crumbly, open topsoil */}
      {Array.from({ length: 130 }, (_, i) => {
        const cx = rand(i + 6400) * 1100 - 10;
        const v = Math.pow(rand(i + 6410), 1.5);
        return <Crumb key={i} x={cx} y={SURF(cx) + 8 + v * 300} r={(4 + rand(i + 6420) * 11) * (1 - 0.45 * v)} i={i} opacity={1 - 0.4 * v} />;
      })}
      {/* worms in their tunnels */}
      {TUNNEL_WORMS.map((w, i) => {
        const dx = Math.cos(w.angle);
        const dy = Math.sin(w.angle);
        const creep = 24 * wave(p, 1, w.seed);
        const hx = w.x + dx * creep;
        const hy = w.y + dy * creep;
        const a = { x: w.x - dx * (w.length + 54), y: w.y - dy * (w.length + 54) };
        const b = { x: w.x + dx * 58, y: w.y + dy * 58 };
        const tunnel = `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2 - dy * 14} ${(a.y + b.y) / 2 + dx * 14} ${b.x} ${b.y}`;
        return (
          <g key={i}>
            <path d={tunnel} stroke="#8a643c" strokeWidth={w.width + 29} strokeLinecap="round" fill="none" opacity={0.55} />
            <path d={tunnel} stroke="#1d1007" strokeWidth={w.width + 20} strokeLinecap="round" fill="none" />
            <Worm x={hx} y={hy} angle={w.angle} phase={p * 3 + w.seed} length={w.length} width={w.width} />
          </g>
        );
      })}
      {/* fresh humus on top */}
      <HumusHeap x={HEAP.x} y={HEAP.y} w={HEAP.w} h={HEAP.h} seed={1} r={19} />
      <HumusHeap x={985} y={662} w={230} h={86} seed={5} r={14} />
      <HumusHeap x={190} y={662} w={290} h={94} seed={7} r={15} />
      {/* a worm peeking out of the heap */}
      <ellipse cx={HOLE.x} cy={HOLE.y} rx={34} ry={13} fill="#150b04" />
      <defs>
        <clipPath id="cpn-peek"><path d={`M 300 0 H 900 V ${HOLE.y} H ${HOLE.x + 34} A 34 13 0 0 1 ${HOLE.x - 34} ${HOLE.y} H 300 Z`} /></clipPath>
      </defs>
      <g clipPath="url(#cpn-peek)">
        <Worm x={HOLE.x + Math.sin(look) * out} y={HOLE.y - Math.cos(look * 0.7) * out} angle={-Math.PI / 2 + look} phase={p * 2} length={190} width={26} />
      </g>
      {[-46, -28, 26, 44].map((dx, i) => <Crumb key={dx} x={HOLE.x + dx} y={HOLE.y + 8 + (i % 2) * 6} r={12 - (i % 2) * 3} i={i + 40} />)}
      {/* crumbs rolling gently down the slope */}
      {Array.from({ length: 6 }, (_, i) => {
        const t = fract(p * 2 + rand(i + 6430));
        const side = i % 2 ? 1 : -1;
        const u = 0.5 + side * (0.12 + 0.36 * t * t);
        const s = 2 * u - 1;
        const cy = HEAP.y - HEAP.h * Math.pow(1 - s * s, 0.78) - 9;
        return <Crumb key={`r${i}`} x={HEAP.x + (u - 0.5) * HEAP.w} y={cy} r={9} i={i + 90} rotate={side * t * 420} opacity={Math.sin(Math.PI * t)} />;
      })}
      {/* new growth */}
      <Sprout x={905} y={SURF(905) - 40} grow={0.82} scale={0.9} />
      <Sprout x={140} y={578} grow={0.7} scale={0.7} />
      {[[470, 560, 0.1], [760, 505, 0.42], [835, 615, 0.7], [380, 625, 0.88]].map(([x, y, c]) => (
        <Sparkle key={x} x={x} y={y} s={20 * bump(p, c, 0.16)} />
      ))}
    </Scene>
  );
};
