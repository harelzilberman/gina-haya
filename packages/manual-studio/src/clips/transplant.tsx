import React from 'react';
import { Scene } from '../kit/Scene';
import { Bucket } from '../kit/Bucket';
import { Motes, SoilBed } from '../kit/Nature';
import { Moon, Sun, SunPosition } from '../kit/Sky';
import { Droplets } from '../kit/Droplets';
import { WateringCan } from '../kit/Tools';
import { Chupchu } from '../kit/Chupchu';
import { PinchHand, bedTop } from '../kit/Garden';
import { PatHand } from '../kit/Sowing';
import {
  CastShadow, CompostHeap, HOLE_HALF, MulchRing, PlantingRow, PushHand, SeedlingTray, Seedling, ShadeCloth, Sparkle, Trowel,
  canSpout, holeSurface, window01, type Hole,
} from '../kit/Transplant';
import { C } from '../kit/palette';
import { TAU, bump, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

// ── transplant-gather — a seedling tray, a trowel and a bucket of compost ────
export const TransplantGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 3, 0.1);
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Motes count={14} area={[420, 120, 600, 420]} />
      {/* a wooden plank to lay things on */}
      <g filter="url(#shadow)">
        <path d="M 60 830 L 1010 800 L 1030 890 L 40 925 Z" fill={C.woodLight} />
        <path d="M 40 925 L 1030 890 L 1030 915 L 42 950 Z" fill={C.woodDark} />
        {[0.2, 0.45, 0.7].map(u => (
          <path key={u} d={`M ${60 + 950 * u} ${830 - 30 * u} L ${50 + 980 * u} ${925 - 35 * u}`} stroke={C.woodDark} strokeWidth={3} opacity={0.35} />
        ))}
      </g>
      {scaleAt(320, 820, pop(0), <SeedlingTray x={90} y={762} cells={4} cellW={112} cellH={90} plantScale={1.1} seed={3} />)}
      {scaleAt(790, 810, pop(1), (
        <Bucket id="tgb" cx={790} top={590} width={300} height={190}>
          {rim => <CompostHeap rim={rim} heap={70} />}
        </Bucket>
      ))}
      {scaleAt(560, 900, pop(2), <Trowel x={720} y={890} rotate={-82} scale={0.95} />)}
    </Scene>
  );
};

// ── transplant-timing — late-afternoon sun lowering, the moon descending ─────
export const TransplantTiming: React.FC = () => {
  const { p } = useLoop();
  // shifted so the poster (frame 0) shows both on their way down
  const q = fract(p + 0.45);
  const fade = smoothstep(0, 0.1, q) * (1 - smoothstep(0.88, 1, q));
  const t = 0.3 + 0.62 * q;
  const sun = { x: 560 + 360 * t, y: 170 + (640 - 170) * Math.pow(t, 1.4) };
  const mx = 210 + 150 * q;
  const my = 200 + 270 * Math.pow(q, 1.1);
  const tray = { x: 360, y: 744, cells: 4, cellW: 100, cellH: 80 };
  const base = { x: tray.x + (tray.cells * tray.cellW) / 2, y: tray.y + tray.cellH * 0.62 };
  return (
    <Scene
      mood="dusk"
      light={sun}
      sky={(
        <>
          <SunPosition t={t} horizonY={680} opacity={fade} />
          <path d="M 200 180 Q 260 330 370 500" stroke="#fdf6e0" strokeWidth={4} strokeDasharray="2 18" strokeLinecap="round" fill="none" opacity={0.5} />
          <Moon id="ttm" cx={mx} cy={my} r={60} phase={0.68} opacity={fade} />
        </>
      )}
    >
      <SoilBed id="ttb" x={40} y={790} w={1000} h={320} />
      {/* the tray waits on the bed; its shadow stretches as the sun gets low */}
      <CastShadow id="tts" x={base.x} y={base.y} length={0.4 + 2.4 * t * t} squash={0.38} opacity={0.6 * fade}>
        <SeedlingTray {...tray} plantScale={0.95} seed={11} />
      </CastShadow>
      <SeedlingTray {...tray} plantScale={0.95} seed={11} />
      {/* warm light catching the leaves as the sun lowers */}
      <ellipse cx={base.x + 60} cy={tray.y - 70} rx={260} ry={110} fill={C.amberGlow} opacity={0.12 * fade * t} filter="url(#softer)" />
    </Scene>
  );
};

// ── transplant-prepare — a hole dug, compost dropped in, water soaking in ────
// The row slides left by one hole at the end, so each loop prepares the next spot.
const PREP_GROUND = 600;
const PREP_X = 640;
const PREP_D = 130;
const PREP_PILE = 36;
const PREP_COMPOST = 26;
const SHIFT = 600;

export const TransplantPrepare: React.FC = () => {
  const { p } = useLoop();
  // the poster shows water standing in the freshly composted hole
  const q = fract(p + 0.56);
  const g = PREP_GROUND;
  const hx = PREP_X;
  const slide = smoothstep(0.84, 1, q);
  const scroll = SHIFT * slide;
  const depth = PREP_D * (0.5 * smoothstep(0.05, 0.1, q) + 0.5 * smoothstep(0.17, 0.22, q));
  const pile = PREP_PILE * (0.5 * smoothstep(0.1, 0.135, q) + 0.5 * smoothstep(0.22, 0.255, q));
  const compost = PREP_COMPOST * smoothstep(0.405, 0.44, q);
  const pool = smoothstep(0.53, 0.62, q) * (1 - smoothstep(0.64, 0.8, q));
  const wet = smoothstep(0.56, 0.86, q);
  const done: Omit<Hole, 'x'> = { depth: PREP_D, pile: PREP_PILE, compost: PREP_COMPOST, wet: 1 };
  const holes: Hole[] = [
    { x: hx - SHIFT - scroll, ...done },
    { x: hx - scroll, depth, pile, compost, wet, pool, seep: window01(q, 0.6, 0.66, 0.8, 0.86) },
  ];
  const landY = g + PREP_D - Math.max(pool, 0.15) * PREP_D * 0.75;
  const surf = holeSurface(g, holes);

  // the trowel: two scoops out to the pile, one scoop of compost from the bucket, then it rests in the pile
  const bucket = { cx: 985, top: 470 };
  const hover = [hx + 40, g - 210, -20, 0];
  const scoop = (s0: number, dBefore: number, dAfter: number) => [
    [s0, ...hover],
    [s0 + 0.03, hx + 10, g + dBefore + 26, -12, 0],
    [s0 + 0.055, hx + 40, g + dAfter - 24, -72, 1],
    [s0 + 0.085, hx + 175, g - 120, -88, 1],
    [s0 + 0.105, hx + 190, g - 96, 16, 0],
  ];
  const tr = pose(q, [
    ...scoop(0.02, 0, PREP_D / 2),
    ...scoop(0.14, PREP_D / 2, PREP_D),
    [0.27, ...hover],
    [0.31, bucket.cx - 10, bucket.top - 4, -22, 0],
    [0.34, bucket.cx - 20, bucket.top - 40, -80, 1],
    [0.385, hx + 30, g - 140, -88, 1],
    [0.42, hx + 10, g - 116, 18, 0],
    [0.46, hx + 120, g - 230, -10, 0],
    [0.5, hx + 214, g - 6, 14, 0],
    [0.78, hx + 214, g - 6, 14, 0],
    [0.83, ...hover],
  ]);
  const trX = tr[0];
  // crumbs falling from each tip-out
  const dumps = [
    { t: 0.125, x: hx + 190, from: g - 110, to: g - 30 },
    { t: 0.245, x: hx + 190, from: g - 110, to: g - 40 },
    { t: 0.42, x: hx + 4, from: g - 120, to: g + PREP_D - 14 },
  ];
  // the can: tilts in, pours a gentle stream into the hole, tilts back
  const tilt = window01(q, 0.46, 0.52, 0.72, 0.78);
  const can = { x: 250, y: 330, rot: 4 + 30 * tilt, s: 0.8 };
  const spout = canSpout(can.x, can.y, can.rot, can.s);
  const pour = window01(q, 0.5, 0.53, 0.7, 0.73);
  return (
    <Scene mood="morning" light={{ x: 820, y: 170 }} landscape={false}>
      <Motes count={10} area={[80, 80, 920, 260]} />
      <path d={`M -40 ${g - 60} C 200 ${g - 130} 420 ${g - 70} 640 ${g - 100} S 960 ${g - 140} 1120 ${g - 80} L 1120 ${g + 10} L -40 ${g + 10} Z`} fill="url(#hillFar)" opacity={0.8} />
      <Bucket id="tpb" cx={bucket.cx} top={bucket.top} width={170} height={108}>
        {rim => <CompostHeap rim={rim} heap={22 - 8 * smoothstep(0.33, 0.35, q) + 8 * smoothstep(0.84, 1, q)} />}
      </Bucket>
      <PlantingRow id="tpr" groundY={g} holes={holes} scroll={scroll} />
      {dumps.map((d, i) => {
        const v = (q - d.t + 0.01) / 0.06;
        if (v <= 0 || v >= 1) return null;
        return Array.from({ length: 7 }, (_, k) => {
          const vv = Math.min(1, v * (1.1 + rand(k + 3900) * 0.5));
          const cx = d.x + (rand(k + 3910) - 0.5) * 70;
          const cy = lerp(d.from, Math.min(d.to, surf(cx) - 4), vv * vv);
          return <circle key={`${i}-${k}`} cx={cx} cy={cy} r={4 + rand(k + 3920) * 4} fill={i === 2 ? '#2b1b0d' : C.soil} opacity={1 - smoothstep(0.85, 1, v)} />;
        });
      })}
      <Trowel x={trX} y={tr[1]} rotate={tr[2]} scale={0.8} load={tr[3]} loadColor={q > 0.27 && q < 0.46 ? '#24160a' : C.soil} />
      <g opacity={pour}>
        <Droplets from={spout} spread={50} groundY={landY} jitter={6} throwX={hx - spout.x} count={16} cycles={3} size={9} />
      </g>
      <WateringCan x={can.x} y={can.y} rotate={can.rot} scale={can.s} />
    </Scene>
  );
};

// ── transplant-plant — pushed out of its cell from below, set in, firmed ─────
const PL_GROUND = 640;
const PL_X = 600;
const PL_D = 120;
const PL_COMPOST = 22;
const PLUG = { w: 76, h: 82 };
const TRAY_Y = 380;

/** The compost layer left under a planted plug (seen in the cut). */
const CompostBed: React.FC<{ x: number }> = ({ x }) => (
  <g>
    <ellipse cx={x} cy={PL_GROUND + PL_D - 10} rx={HOLE_HALF * 0.7} ry={12} fill="#2b1b0d" opacity={0.85} />
    {[0, 1, 2, 3, 4].map(k => <circle key={k} cx={x + (rand(k + 4000) - 0.5) * 120} cy={PL_GROUND + PL_D - 10 + (rand(k + 4010) - 0.5) * 10} r={3} fill="#4a3220" />)}
  </g>
);

export const TransplantPlant: React.FC = () => {
  const { p } = useLoop();
  // the poster shows the seedling being carried to the hole
  const q = fract(p + 0.27);
  const g = PL_GROUND;
  const hx = PL_X;
  const ps = 0.85;
  const plantY = g + PL_D - PL_COMPOST - PLUG.h;
  const slide = smoothstep(0.84, 1, q);
  const scroll = SHIFT * slide;
  const fill = smoothstep(0.47, 0.68, q);
  const open: Omit<Hole, 'x'> = { depth: PL_D, pile: 46, compost: PL_COMPOST, wet: 0.5 };
  const planted: Omit<Hole, 'x'> = { depth: 12, pile: 0, wet: 0.5 };
  const cur = { x: hx - scroll, depth: lerp(PL_D, 12, fill), pile: lerp(46, 0, fill), compost: PL_COMPOST * (1 - smoothstep(0.47, 0.55, q)), wet: 0.5 };
  const holes: Hole[] = [
    { x: hx - SHIFT - scroll, ...planted },
    cur,
    { x: hx + SHIFT - scroll, ...open },
  ];
  const surf = holeSurface(g, holes);

  // tray: cell 0 is the one being emptied
  const tray = { x: 760, y: TRAY_Y, cells: 3, cellW: 110, cellH: 96 };
  const cell0 = tray.x + tray.cellW / 2;
  const inTray = TRAY_Y + 8;
  const push = 62 * smoothstep(0.03, 0.14, q);
  // seedling base (x, y): pushed up, lifted out, carried in an arc, set into the hole
  const sp = pose(q, [
    [0.14, cell0, inTray - 62],
    [0.19, cell0, inTray - 62],
    [0.25, cell0 - 70, 250],
    [0.33, hx + 10, 300],
    [0.41, hx, plantY],
  ]);
  const seedPos = q < 0.14 ? { x: cell0, y: inTray - push } : q < 0.84 ? { x: sp[0], y: sp[1] } : { x: hx - scroll, y: plantY };
  const tilt = (q > 0.19 && q < 0.41) ? -8 * Math.sin(Math.PI * smoothstep(0.19, 0.41, q)) : 0;
  const refill = smoothstep(0.85, 0.98, q);

  // the finger from below: comes up, pushes, drops away; back in place for the next loop
  const fp = pose(q, [
    [0.0, cell0, inTray + PLUG.h + 40],
    [0.03, cell0, inTray + PLUG.h - 2],
    [0.14, cell0, inTray + PLUG.h - 64],
    [0.2, cell0, inTray + PLUG.h - 64],
    [0.3, cell0 + 420, inTray + PLUG.h + 420],
    [0.86, cell0 + 420, inTray + PLUG.h + 420],
    [0.98, cell0, inTray + PLUG.h + 40],
  ]);

  // the pinching hand holds a seed leaf (never the stem) while it carries
  const leafPt = { x: seedPos.x - 14, y: seedPos.y - 50 };
  const attached = window01(q, 0.14, 0.18, 0.41, 0.44);
  const hp = pose(q, [
    [0.08, 1060, 40],
    [0.15, cell0 + 60, inTray - 210],
    [0.44, hx + 60, plantY - 160],
    [0.52, 1060, 40],
  ]);
  const hand = { x: lerp(hp[0], leafPt.x, attached), y: lerp(hp[1], leafPt.y, attached) };
  const handVis = window01(q, 0.07, 0.12, 0.47, 0.52);

  // firming: two flat hands press either side of the stem, three times
  const firm = window01(q, 0.46, 0.5, 0.7, 0.74);
  const press = q > 0.5 && q < 0.7 ? 0.5 + 0.5 * Math.cos(TAU * 3 * ((q - 0.5) / 0.2)) : 1;
  const firmY = (dx: number) => surf(hx + dx) - 4 - 36 * press - 140 * (1 - firm);
  const sparkle = window01(q, 0.7, 0.74, 0.82, 0.86);
  return (
    <Scene mood="morning" light={{ x: 700, y: 170 }} landscape={false}>
      <Motes count={10} area={[80, 80, 600, 260]} />
      <path d={`M -40 ${g - 60} C 200 ${g - 130} 420 ${g - 70} 640 ${g - 100} S 960 ${g - 140} 1120 ${g - 80} L 1120 ${g + 10} L -40 ${g + 10} Z`} fill="url(#hillFar)" opacity={0.8} />
      {/* a little stand under the tray, open below so a finger can reach the cells */}
      <g filter="url(#shadow)">
        {[tray.x + 22, tray.x + 300].map(lx => (
          <g key={lx}>
            <rect x={lx - 10} y={TRAY_Y + tray.cellH} width={20} height={g - TRAY_Y - tray.cellH + 10} fill={C.wood} />
            <rect x={lx - 10} y={TRAY_Y + tray.cellH} width={6} height={g - TRAY_Y - tray.cellH + 10} fill={C.woodDark} opacity={0.35} />
          </g>
        ))}
        <rect x={tray.x - 10} y={TRAY_Y + tray.cellH + 2} width={350} height={14} rx={4} fill={C.woodLight} />
      </g>
      <PlantingRow id="tpl" groundY={g} holes={holes} scroll={scroll} />
      <SeedlingTray {...tray} cutaway present={[0, 1, 1]} plantScale={ps} seed={20} />
      {/* the next seedling, waiting in cell 0 after the slide */}
      {refill > 0.01 && <Seedling x={cell0} y={inTray} scale={ps} plug={{ w: PLUG.w / ps, h: PLUG.h / ps }} seed={20} opacity={refill} />}
      {/* planted neighbour (left), and the compost under the current plug once it's in */}
      <CompostBed x={hx - SHIFT - scroll} />
      <Seedling x={hx - SHIFT - scroll} y={plantY} scale={ps} plug={{ w: PLUG.w / ps, h: PLUG.h / ps }} seed={20} />
      {q > 0.4 && <CompostBed x={hx - scroll} />}
      <Seedling x={seedPos.x} y={seedPos.y} scale={ps} plug={{ w: PLUG.w / ps, h: PLUG.h / ps }} seed={20} rotate={tilt} />
      {/* firming hands */}
      {firm > 0.01 && (
        <g opacity={firm}>
          <PatHand x={hx + 140} y={firmY(120)} scale={0.62} rotate={-4} />
          <g transform={`translate(${hx} 0) scale(-1 1) translate(${-hx} 0)`}>
            <PatHand x={hx + 140} y={firmY(-120)} scale={0.62} rotate={-4} />
          </g>
        </g>
      )}
      {[-1, 1].map(side => {
        const t = fract(q * 4 + (side + 1) / 4);
        return <Sparkle key={side} x={hx + side * 90 + 10 * wave(t, 1)} y={plantY - 120 - 40 * t} s={14 * Math.sin(Math.PI * t) * sparkle} />;
      })}
      <PushHand x={fp[0]} y={fp[1]} scale={0.7} />
      {handVis > 0.01 && (
        <g opacity={handVis}>
          <PinchHand x={hand.x} y={hand.y} scale={0.62} rub={0} />
        </g>
      )}
    </Scene>
  );
};

// ── transplant-water — slow watering, a mulch ring, a light shade cloth above ─
export const TransplantWater: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 730, w: 1000 };
  const at = bedTop(bed.x, bed.y, bed.w, 0.47);
  const base = { x: at.x, y: at.y + 12 };
  const can = { x: 930, y: 560, rot: 20 + 4 * wave(p, 1), s: 0.75 };
  const spout = canSpout(can.x, can.y, can.rot, can.s, true);
  return (
    <Scene mood="morning" light={{ x: 880, y: 170 }}>
      <Sun id="tws" cx={880} cy={150} r={60} warm={0.3} />
      <Motes count={12} area={[100, 320, 880, 300]} color="#fff6d8" />
      <SoilBed id="twb" x={bed.x} y={bed.y} w={bed.w} h={360} wet={0.25} />
      <ShadeCloth id="twc" x1={150} x2={840} y={300} groundY={base.y + 10} depth={74} sag={20} />
      <MulchRing x={base.x} y={base.y} rx={175} ry={36} density={60} seed={4} part="back" />
      {/* the damp patch inside the ring, where the water soaks in */}
      <ellipse cx={base.x + 70} cy={base.y + 2} rx={80 + 6 * wave(p, 2)} ry={14} fill={C.soilWet} opacity={0.55} />
      <Seedling x={base.x} y={base.y} scale={1.9} seed={7} />
      <MulchRing x={base.x} y={base.y} rx={175} ry={36} density={60} seed={4} part="front" />
      <Droplets from={spout} spread={60} groundY={base.y + 2} throwX={base.x + 80 - spout.x} count={20} cycles={2} size={11} jitter={14} />
      <g transform={`translate(${can.x} 0) scale(-1 1) translate(${-can.x} 0)`}>
        <WateringCan x={can.x} y={can.y} rotate={can.rot} scale={can.s} />
      </g>
    </Scene>
  );
};

// ── transplant-done — seedlings standing up, a new leaf unfolding ────────────
export const TransplantDone: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 790, w: 1000 };
  // the poster shows them upright with the new leaf open
  const q = fract(p + 0.7);
  const spots = [
    { u: 0.28, s: 1.65, seed: 31 },
    { u: 0.57, s: 2.25, seed: 32 },
    { u: 0.85, s: 1.55, seed: 33 },
  ];
  const back = 1 - smoothstep(0.9, 1, q);
  const unfold = smoothstep(0.32, 0.72, q) * back;
  const mid = bedTop(bed.x, bed.y, bed.w, spots[1].u);
  return (
    <Scene mood="morning" light={{ x: 780, y: 230 }} overlay={<Chupchu x={200} y={260} size={230} mood="happy" />}>
      <Motes count={20} area={[80, 80, 920, 600]} color="#fff6d8" />
      <SoilBed id="tdb" x={bed.x} y={bed.y} w={bed.w} h={300} />
      {spots.map((s, i) => {
        const at = bedTop(bed.x, bed.y, bed.w, s.u);
        const perk = smoothstep(0.02 + 0.06 * i, 0.3 + 0.06 * i, q) * back;
        return (
          <g key={i}>
            <MulchRing x={at.x} y={at.y + 10} rx={70 * s.s} ry={15 * s.s} density={40} seed={i * 50} part="back" />
            <Seedling x={at.x} y={at.y + 10} scale={s.s} seed={s.seed} droop={0.65 * (1 - perk)} unfold={i === 1 ? unfold : -1} />
            <MulchRing x={at.x} y={at.y + 10} rx={70 * s.s} ry={15 * s.s} density={40} seed={i * 50} part="front" />
          </g>
        );
      })}
      {/* sparkles around the new leaf as it opens */}
      {Array.from({ length: 5 }, (_, i) => {
        const t = fract(p * 2 + i / 5);
        const a = (i / 5) * TAU + p * TAU;
        const sx = mid.x + Math.cos(a) * (90 + 20 * t);
        const sy = mid.y - 330 + Math.sin(a) * 60;
        return <Sparkle key={i} x={sx} y={sy} s={11 * Math.sin(Math.PI * t) * smoothstep(0.4, 0.7, unfold)} />;
      })}
    </Scene>
  );
};
