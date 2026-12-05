import React from 'react';
import { Scene } from '../kit/Scene';
import { Motes } from '../kit/Nature';
import { LightBeams } from '../kit/Sky';
import { SprayLance } from '../kit/Tools';
import { Chupchu } from '../kit/Chupchu';
import { Steam } from '../kit/Compost';
import { Sparkle, window01 } from '../kit/Transplant';
import { BroadLeaf } from '../kit/Tea';
import {
  CookPot, DECOCTION, DewBead, FineSpray, GlassJar, HORSETAIL, Hearth, HorsetailBundle, HorsetailStem, LeafTwig, PotLid, PumpSprayer, Puffs,
  StrainCloth, jarSurfaceY, potLip, twigLeafPoint, TwigLeaf,
} from '../kit/Horsetail';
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

// ── horsetail-gather — dried horsetail, a pot and a sprayer ─────────────────
export const HorsetailGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 3, 0.12);
  const halo = (i: number, x: number, y: number) => (
    <ellipse cx={x} cy={y} rx={190} ry={230} fill={C.amberGlow} opacity={0.4 * bump(p, (i + 0.5) / 3, 0.16)} filter="url(#softer)" />
  );
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={235} size={230} />}>
      <Motes count={14} area={[420, 120, 600, 400]} />
      <Board />
      {halo(0, 225, 700)}
      {halo(1, 530, 740)}
      {halo(2, 840, 700)}
      {scaleAt(530, 870, pop(1), (
        <g>
          <ellipse cx={530} cy={876} rx={190} ry={22} fill="#1d1008" opacity={0.35} filter="url(#soft)" />
          <CookPot id="hgp" x={530} y={745} w={300} h={220} />
          <PotLid id="hgl" x={530} y={635} w={300} />
        </g>
      ))}
      {scaleAt(840, 895, pop(2), <PumpSprayer id="hgs" x={825} y={890} scale={0.98} level={0.35} />)}
      {scaleAt(225, 800, pop(0), (
        <g>
          <ellipse cx={235} cy={896} rx={110} ry={16} fill="#1d1008" opacity={0.3} filter="url(#soft)" />
          <HorsetailBundle x={225} y={792} rotate={-7} length={300} />
        </g>
      ))}
      {/* a loose shoot lying on the board */}
      <g transform="translate(300 925) rotate(84)" filter="url(#shadow)"><HorsetailStem length={250} bend={26} seed={31} whorls={6} /></g>
    </Scene>
  );
};

// ── horsetail-boil — a covered pot simmering gently over a small fire ───────
export const HorsetailBoil: React.FC = () => {
  const { p } = useLoop();
  const POT = { x: 530, y: 590, w: 380, h: 260 };
  const grate = POT.y + POT.h / 2 + 12;
  const rimY = POT.y - POT.h / 2;
  // the lid lifts and chatters a little, three times per loop
  const burst = bump(p, 0.12, 0.09) + bump(p, 0.47, 0.11) + bump(p, 0.79, 0.08);
  const lift = burst * (7 + 4 * Math.sin(TAU * 30 * p));
  const tilt = burst * 1.5 * Math.sin(TAU * 24 * p);
  return (
    <Scene mood="dusk" light={{ x: 840, y: 330 }}>
      <Motes count={10} area={[640, 100, 380, 320]} />
      {/* a warm glow thrown by the fire on the ground */}
      <ellipse cx={POT.x} cy={grate + 130} rx={400} ry={80} fill={C.amber} opacity={0.2 + 0.04 * wave(p, 5)} filter="url(#softer)" />
      {/* spare dried horsetail waiting beside the fire */}
      <ellipse cx={905} cy={940} rx={100} ry={15} fill="#1d1008" opacity={0.35} filter="url(#soft)" />
      <HorsetailBundle x={905} y={860} scale={0.78} rotate={14} seed={5} />
      <Hearth x={POT.x} y={grate} w={390} />
      <CookPot id="hbp" x={POT.x} y={POT.y} w={POT.w} h={POT.h} />
      {/* steam escaping around the lid */}
      <Puffs id="hbs1" x={POT.x - 185} y={rimY} dx={-100} rise={270} count={9} cycles={2} size={44} opacity={0.75 + 0.2 * burst} seed={1} />
      <Puffs id="hbs2" x={POT.x + 185} y={rimY} dx={110} rise={300} count={9} cycles={2} size={44} opacity={0.75 + 0.2 * burst} seed={2} />
      <PotLid id="hbl" x={POT.x} y={rimY - lift} w={POT.w} rotate={tilt} />
      <Puffs id="hbs3" x={POT.x} y={rimY - 125} dx={50} rise={310} count={10} cycles={2} size={52} opacity={0.65} seed={3} />
      <Steam x={POT.x + 10} y={rimY - 140} w={270} count={6} rise={230} cycles={2} opacity={0.75} seed={4} />
    </Scene>
  );
};

// ── horsetail-cool — the tea poured through a cloth into a glass jar ────────
const JAR = { x: 650, y: 925, w: 340, h: 430 };
const KETTLE = { w: 270, h: 190 };
// time, pot centre x, y, rotation
const POUR_POSE = [
  [0, 330, 345, 6],
  [0.03, 330, 345, 6],
  [0.13, 435, 315, 52],
  [0.4, 435, 313, 54],
  [0.68, 433, 309, 60],
  [0.8, 330, 345, 6],
];

export const HorsetailCool: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster shows the tea pouring
  const q = fract(p + 0.42);
  const [px, py, rot] = pose(q, POUR_POSE);
  const lip = potLip(px, py, rot, KETTLE.w, KETTLE.h, 1);
  const flow = window01(q, 0.11, 0.15, 0.67, 0.72);
  const reset = smoothstep(0.9, 0.995, q);
  const level = lerp(0.1, 0.6, smoothstep(0.16, 0.82, q));
  const mouthY = JAR.y - JAR.h;
  const hit = { x: JAR.x - 30, y: mouthY + 8 };
  const stream = `M ${lip.x - 4} ${lip.y + 2} Q ${lerp(lip.x, hit.x, 0.75)} ${lip.y + 6} ${hit.x} ${hit.y}`;
  const drip = window01(q, 0.17, 0.22, 0.78, 0.85);
  const wet = smoothstep(0.12, 0.3, q) * (1 - reset);
  const pouchTip = -JAR.h + 120;
  const surf = jarSurfaceY(JAR.h, level);
  // the horsetail caught in the cloth
  const bits = smoothstep(0.14, 0.7, q) * (1 - reset);
  return (
    <Scene mood="afternoon" light={{ x: 880, y: 200 }}>
      <Motes count={12} area={[640, 90, 380, 300]} />
      <Board />
      {/* the lid, set aside on the board */}
      <ellipse cx={230} cy={912} rx={150} ry={18} fill="#1d1008" opacity={0.3} filter="url(#soft)" />
      <PotLid id="hcl" x={230} y={895} w={250} rotate={-4} />
      <GlassJar
        id="hcj" x={JAR.x} y={JAR.y} w={JAR.w} h={JAR.h} level={0.1} extra={{ level, opacity: 1 - reset }}
        inside={
          <g>
            <StrainCloth part="pouch" w={JAR.w} h={JAR.h} sag={120} stain={wet} />
            {/* drops falling from the cloth into the jar */}
            {Array.from({ length: 7 }, (_, i) => {
              const t = fract(p * 9 + i / 7);
              const x = (rand(i + 9500) - 0.5) * 26;
              const y = lerp(pouchTip + 4, surf, t * t);
              return <ellipse key={i} cx={x} cy={y} rx={5.5} ry={8 + 7 * t} fill={DECOCTION.light} stroke="#fff0c0" strokeWidth={1.5} opacity={drip * Math.min(1, t * 8)} />;
            })}
            {[0, 1, 2].map(i => {
              const t = fract(p * 6 + i / 3);
              return <ellipse key={i} cx={0} cy={surf} rx={14 + 100 * t} ry={3 + 17 * t} fill="none" stroke="#fff0c0" strokeWidth={3} opacity={0.75 * drip * (1 - t)} />;
            })}
          </g>
        }
        over={
          <g>
            <StrainCloth part="collar" w={JAR.w} h={JAR.h} />
            {/* tea pooling in the cloth, with the strained shoots */}
            <ellipse cx={0} cy={-JAR.h + 5} rx={lerp(50, 112, flow)} ry={lerp(7, 17, flow)} fill={DECOCTION.body} opacity={0.9 * wet} />
            {Array.from({ length: 26 }, (_, i) => {
              const a = rand(i + 9510) * TAU;
              const d = Math.sqrt(rand(i + 9520));
              const x = Math.cos(a) * 100 * d;
              const y = -JAR.h + 5 + Math.sin(a) * 15 * d;
              const r = rand(i + 9530) * TAU;
              const l = 9 + rand(i + 9540) * 11;
              const o = smoothstep(i / 30, i / 30 + 0.12, bits) * (1 - reset);
              return <line key={i} x1={x - Math.cos(r) * l} y1={y - Math.sin(r) * l * 0.3} x2={x + Math.cos(r) * l} y2={y + Math.sin(r) * l * 0.3} stroke={i % 3 === 0 ? HORSETAIL.sheath : i % 3 === 1 ? HORSETAIL.deep : HORSETAIL.stem} strokeWidth={4} strokeLinecap="round" opacity={o} />;
            })}
          </g>
        }
      />
      {/* the pouring stream */}
      {flow > 0.01 && (
        <g opacity={Math.min(1, flow * 2)} fill="none" strokeLinecap="round">
          <path d={stream} stroke={DECOCTION.body} strokeWidth={8 + 14 * flow} />
          <path d={stream} stroke={DECOCTION.light} strokeWidth={4 + 5 * flow} />
          <path d={stream} stroke="#fff3cc" strokeWidth={3} strokeDasharray="22 34" strokeDashoffset={-p * 56 * 18} opacity={0.9} />
          {Array.from({ length: 8 }, (_, i) => {
            const t = fract(p * 11 + rand(i + 9550));
            const sd = i % 2 ? 1 : -1;
            return <circle key={i} cx={hit.x + sd * (10 + 52 * t) * (0.5 + rand(i + 9560))} cy={hit.y - 44 * Math.sin(Math.PI * t) + 8 * t} r={4.5 * (1 - t) + 1} fill={DECOCTION.light} stroke="none" opacity={flow * (1 - t)} />;
          })}
        </g>
      )}
      <CookPot id="hcp" x={px} y={py} w={KETTLE.w} h={KETTLE.h} rotate={rot} open />
      {/* the last of the heat drifting off the pot and the jar */}
      <Steam x={px + 20} y={py - 120} w={130} count={4} rise={150} cycles={1} opacity={0.45} seed={7} />
      <Steam x={JAR.x + 110} y={mouthY - 20} w={100} count={3} rise={190} cycles={1} opacity={0.35} seed={9} />
    </Scene>
  );
};

// ── horsetail-apply — a fine spray over and under the leaves, morning light ─
const NOZZLE_POSE = [
  [0, 880, 262, 148],
  [0.06, 880, 262, 148],
  [0.4, 850, 240, 154],
  [0.48, 995, 585, 180],
  [0.56, 880, 925, 214],
  [0.9, 845, 940, 207],
  [1, 880, 262, 148],
];
/** Poster offset: the loop's first frame is mid-spray on the top of the leaf. */
const APPLY_SHIFT = 0.25;
const nozzleAt = (p: number) => {
  const q = fract(p + APPLY_SHIFT);
  const [x, y, angle] = pose(q, NOZZLE_POSE);
  return { x, y, angle: angle + 4 * wave(p, 6) };
};
const sprayOn = (p: number) => {
  const q = fract(p + APPLY_SHIFT);
  return window01(q, 0.05, 0.09, 0.37, 0.41) + window01(q, 0.55, 0.59, 0.87, 0.91);
};
const MAIN = { x: 330, y: 585, L: 500, W: 138 };

/** A point on one edge of a BroadLeaf outline, in the leaf's own frame. */
const edge = (t: number, L: number, W: number) => {
  const u = 1 - t;
  return {
    x: 3 * u * u * t * W * 0.9 + 3 * u * t * t * W * 1.05,
    y: -(3 * u * u * t * L * 0.12 + 3 * u * t * t * L * 0.6 + t * t * t * L),
  };
};
const underEdge = (L: number, W: number) =>
  `M ${Array.from({ length: 15 }, (_, i) => { const e = edge(0.14 + 0.055 * i, L, W); return `${e.x.toFixed(1)} ${e.y.toFixed(1)}`; }).join(' L ')}`;

export const HorsetailApply: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + APPLY_SHIFT);
  const nz = nozzleAt(p);
  const top = window01(q, 0.06, 0.18, 0.36, 0.5);
  const under = window01(q, 0.56, 0.68, 0.86, 0.98);
  const angle = 90 + 2.6 * top - 3.2 * under + 0.8 * wave(p, 2) + (top + under) * 0.5 * Math.sin(TAU * 24 * p);
  const rad = (angle * Math.PI) / 180;
  const world = (lx: number, ly: number) => ({
    x: MAIN.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: MAIN.y + lx * Math.sin(rad) + ly * Math.cos(rad),
  });
  const dry = 1 - smoothstep(0.92, 0.995, q);
  return (
    <Scene mood="morning" light={{ x: 180, y: 200 }}>
      <LightBeams id="hal" from={{ x: 80, y: 70 }} angle={38} spread={34} count={6} length={1300} width={85} opacity={0.4} />
      {Array.from({ length: 9 }, (_, i) => (
        <circle key={i} cx={60 + rand(i + 9600) * 620} cy={470 + rand(i + 9610) * 460 + 10 * wave(p, 1, rand(i + 9620))} r={34 + rand(i + 9630) * 50} fill={i % 3 ? C.leaf : C.leafLight} opacity={0.3} filter="url(#softer)" />
      ))}
      <Motes count={14} area={[60, 80, 700, 400]} color="#fff6d8" />
      {/* the shoot, coming in from the left */}
      <path d="M -40 760 Q 120 590 340 585" stroke={C.leafDeep} strokeWidth={24} strokeLinecap="round" fill="none" />
      <path d="M -42 752 Q 118 582 338 579" stroke={C.leafLight} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.55} />
      <g transform={`translate(168 625) rotate(${6 + 2 * wave(p, 1)})`} filter="url(#shadow)"><BroadLeaf id="ha1" L={310} W={92} tone={0.35} /></g>
      <g transform={`translate(120 652) rotate(${150 + 2 * wave(p, 1, 0.3)})`} filter="url(#shadow)"><BroadLeaf id="ha2" L={290} W={90} tone={0.45} /></g>
      <g transform={`translate(${MAIN.x} ${MAIN.y}) rotate(${angle})`} filter="url(#shadow)">
        <BroadLeaf id="ha0" L={MAIN.L} W={MAIN.W} tone={0.05} />
        {/* a wet sheen along the underside */}
        <path d={underEdge(MAIN.L, MAIN.W)} stroke="#e8fbff" strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.75 * smoothstep(0.6, 0.82, q) * dry} />
      </g>
      {/* beads settling on the top face */}
      {Array.from({ length: 30 }, (_, i) => {
        const u = (i % 10 + 0.2 + rand(i + 9640) * 0.6) / 10;
        const along = 0.14 + 0.72 * u;
        const across = -0.12 - 0.5 * ((Math.floor(i / 10) + rand(i + 9650) * 0.8) / 3);
        const at = world(across * MAIN.W * Math.sin(Math.PI * Math.min(0.95, along * 0.8 + 0.15)) * 1.1, -along * MAIN.L);
        const born = 0.1 + 0.26 * rand(i + 9660);
        const g = smoothstep(born, born + 0.05, q);
        return <DewBead key={i} x={at.x} y={at.y} r={(4 + rand(i + 9670) * 5.5) * g} opacity={dry} />;
      })}
      {/* drops gathering and hanging underneath */}
      {Array.from({ length: 13 }, (_, i) => {
        const t = 0.17 + 0.062 * i + (rand(i + 9680) - 0.5) * 0.02;
        const e = edge(t, MAIN.L, MAIN.W);
        const at = world(e.x - 3, e.y);
        const born = 0.6 + 0.22 * rand(i + 9690);
        const g = smoothstep(born, born + 0.07, q);
        const r = (7 + rand(i + 9700) * 5) * g;
        return <DewBead key={i} x={at.x} y={at.y + r * 1.05} r={r} hang={0.55} opacity={dry} />;
      })}
      <FineSpray id="hasp" aim={nozzleAt} on={sprayOn} spread={34} reach={400} count={210} flights={10} />
      <SprayLance x={nz.x} y={nz.y} rotate={nz.angle - 180} length={720} />
      {[0, 1, 2, 3, 4].map(i => {
        const tw = bump(p, fract(i * 0.21 + 0.04), 0.07);
        const at = world(-MAIN.W * 0.25 * (i % 2 ? 1 : -0.8), -MAIN.L * (0.25 + 0.13 * i));
        return <Sparkle key={i} x={at.x} y={at.y} s={24 * tw} />;
      })}
    </Scene>
  );
};

// ── horsetail-done — healthy leaves with a few dew drops ────────────────────
const TWIG = { from: [500, 1130] as [number, number], via: [640, 790] as [number, number], to: [505, 470] as [number, number] };
const TWIG_LEAVES: TwigLeaf[] = [
  { s: 0.36, side: -1, angle: 74, L: 330, W: 122, tone: 0.3 },
  { s: 0.43, side: 1, angle: 78, L: 340, W: 125, tone: 0.2 },
  { s: 0.74, side: -1, angle: 62, L: 270, W: 102, tone: 0.08 },
  { s: 0.79, side: 1, angle: 60, L: 265, W: 100, tone: 0.04 },
  { s: 1, side: 1, angle: -4, L: 250, W: 100, tone: 0 },
];
// leaf index, along, across, radius
const DROPS: [number, number, number, number][] = [
  [0, 0.52, -0.3, 24],
  [1, 0.4, 0.32, 20],
  [1, 0.66, -0.2, 14],
  [2, 0.56, 0.28, 18],
  [3, 0.46, -0.3, 22],
  [4, 0.5, 0.3, 19],
  [4, 0.3, -0.34, 11],
];

export const HorsetailDone: React.FC = () => {
  const { p } = useLoop();
  const sway = (i: number) => 1.7 * wave(p, 1, i * 0.17);
  return (
    <Scene mood="morning" light={{ x: 190, y: 180 }} overlay={<Chupchu x={870} y={215} size={220} mood="happy" />}>
      <LightBeams id="hdl" from={{ x: 120, y: 90 }} angle={42} spread={32} count={6} length={1350} width={85} opacity={0.42} />
      {/* soft foliage out of focus behind */}
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i} transform={`translate(${40 + rand(i + 9800) * 1000} ${760 + rand(i + 9810) * 300}) rotate(${(rand(i + 9820) - 0.5) * 160 + 2 * wave(p, 1, rand(i + 9830))})`} opacity={0.62} filter="url(#softer)">
          <BroadLeaf id={`hdb${i}`} L={190 + rand(i + 9840) * 110} W={70 + rand(i + 9850) * 30} tone={0.2 + rand(i + 9860) * 0.5} />
        </g>
      ))}
      <Motes count={16} area={[60, 80, 920, 560]} color="#fff6d8" />
      <LeafTwig id="hdt" from={TWIG.from} via={TWIG.via} to={TWIG.to} leaves={TWIG_LEAVES} sway={sway} width={20} />
      {DROPS.map(([li, along, across, r], i) => {
        const at = twigLeafPoint(TWIG.from, TWIG.via, TWIG.to, TWIG_LEAVES[li], along, across, sway(li));
        const tw = bump(p, fract(i * 0.29 + 0.06), 0.09);
        return (
          <g key={i}>
            <circle cx={at.x} cy={at.y} r={r * 2.4} fill={C.amberGlow} opacity={0.4 * tw} filter="url(#soft)" />
            <DewBead x={at.x} y={at.y} r={r * (1 + 0.03 * wave(p, 2, i * 0.2))} />
            <Sparkle x={at.x - r * 0.35} y={at.y - r * 0.35} s={r * 1.3 * tw} />
          </g>
        );
      })}
    </Scene>
  );
};
