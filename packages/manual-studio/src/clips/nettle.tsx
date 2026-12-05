import React from 'react';
import { Scene } from '../kit/Scene';
import { Bucket } from '../kit/Bucket';
import { StirringStick } from '../kit/Tools';
import { Meadow, Motes, SoilBed } from '../kit/Nature';
import { LightBeams, Moon, Sun } from '../kit/Sky';
import { Chupchu } from '../kit/Chupchu';
import { Basket, bedTop } from '../kit/Garden';
import { SurfacePops } from '../kit/Tea';
import { Sparkle, window01 } from '../kit/Transplant';
import { mixColor } from '../kit/GreenManure';
import {
  BREW, BrewSurface, BucketLid, Cup, GloveFist, LeafHeap, NETTLE, NettleNode, NettleSprig, OpenCan, Rosette, Shears, WorkGlove, cupLip, openCanMouth,
} from '../kit/Ferment';
import { C } from '../kit/palette';
import { TAU, bump, clamp01, fract, lerp, pose, rand, smoothstep, useLoop, wave } from '../kit/loop';

const scaleAt = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

// ── nettle-gather — work gloves, a basket of nettles and a lidded bucket ────
export const NettleGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 3, 0.12);
  const bucket = { cx: 270, top: 640, width: 300, height: 190 };
  const basket = { x: 810, y: 772, w: 250, h: 96 };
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
      {/* the bucket with its lid on */}
      {scaleAt(bucket.cx, bucket.top + bucket.height, pop(0), (
        <g>
          <Bucket id="ngb" {...bucket} />
          <BucketLid id="ngl" {...bucket} lift={2} tilt={-2} />
        </g>
      ))}
      {/* a pair of work gloves lying on the plank */}
      {scaleAt(555, 862, pop(1), (
        <g transform="translate(555 862) scale(1 0.76) translate(-555 -862)">
          <WorkGlove x={491} y={852} rotate={-16} scale={0.64} />
          <WorkGlove x={625} y={864} rotate={19} scale={0.64} flip />
        </g>
      ))}
      {/* a basket of freshly cut nettles */}
      {scaleAt(basket.x, basket.y + basket.h, pop(2), (
        <g>
          <Basket {...basket} part="back" />
          {[
            { dx: -70, a: -30, len: 270, s: 3 },
            { dx: 60, a: 26, len: 280, s: 5 },
            { dx: -25, a: -10, len: 330, s: 1 },
            { dx: 25, a: 9, len: 320, s: 2 },
          ].map((n, i) => (
            <NettleSprig key={i} x={basket.x + n.dx} y={basket.y + 30} angle={n.a} length={n.len} nodes={4} leaf={92} seed={n.s} sway={6 * wave(p, 1, i * 0.2)} catkins={i > 1} />
          ))}
          <Basket {...basket} part="front" />
        </g>
      ))}
    </Scene>
  );
};

// ── nettle-cut — shears snip the leafy stem into the bucket ─────────────────
const CUT = { x: 590, y: 372, D: 150, leaf: 100 };
const SNIPS = 3;
const SNIP = 0.64; // within each snip period: when the blades close
const CUT_SHIFT = 0.75; // the poster shows a piece just cut and falling
const LANDS = [
  { x: 565, y: 702, r: 150 },
  { x: 700, y: 694, r: 205 },
  { x: 625, y: 716, r: 240 },
];

/** One cut piece of stem with its leaf pair, centred on its node. */
const StemPiece: React.FC<{ D: number; L: number }> = ({ D, L }) => (
  <g>
    <line x1={-D / 2} y1={0} x2={D / 2} y2={0} stroke={NETTLE.stem} strokeWidth={9} />
    {[-D / 2, D / 2].map(x => <ellipse key={x} cx={x} cy={0} rx={3} ry={5} fill="#cfe0a0" />)}
    <NettleNode x={0} y={0} angle={90} L={L} seed={1} />
  </g>
);

export const NettleCut: React.FC = () => {
  const { p } = useLoop();
  const u = fract(p * SNIPS + CUT_SHIFT);
  const f = u < SNIP ? smoothstep(0.05, 0.5, u) : 0;
  const open = 24 * smoothstep(0, 0.14, u) * (1 - smoothstep(0.55, SNIP, u));
  const end = CUT.x + f * CUT.D;
  const bucket = { cx: 640, top: 730, width: 480, height: 250 };
  // shears: blades point up-left across the stem, handles to the lower right
  const th = (-118 * Math.PI) / 180;
  const jolt = 6 * bump(u, SNIP, 0.05);
  const piv = { x: CUT.x + 4 - 85 * Math.cos(th) + jolt * Math.cos(th), y: CUT.y - 85 * Math.sin(th) + jolt * Math.sin(th) };
  return (
    <Scene mood="morning" light={{ x: 860, y: 190 }}>
      <Motes count={12} area={[620, 80, 420, 300]} color="#fff6d8" />
      <Meadow id="ncm" />
      {/* the nettle patch behind */}
      {[
        { x: 60, len: 400, s: 11 },
        { x: 905, len: 430, s: 12 },
        { x: 985, len: 520, s: 13 },
        { x: 1055, len: 450, s: 14 },
      ].map((n, i) => (
        <NettleSprig key={i} x={n.x} y={840} length={n.len} nodes={5} leaf={88} seed={n.s} sway={8 * wave(p, 1, i * 0.23)} />
      ))}
      <Bucket id="ncb" {...bucket}>
        {rim => (
          <>
            <LeafHeap rim={rim} heap={34} count={46} leaf={84} seed={2} />
            {/* the cut pieces: fall, land on the heap, then settle in */}
            {Array.from({ length: SNIPS }, (_, k) => {
              const tk = fract((SNIP - CUT_SHIFT + k) / SNIPS);
              const t = fract(p - tk);
              const FALL = 0.13;
              const L = LANDS[k];
              if (t > 0.86) return null;
              const v = Math.min(1, t / FALL);
              const x = lerp(CUT.x + CUT.D / 2, L.x, smoothstep(0, 1, v));
              const y = CUT.y + (L.y - CUT.y) * v * v - (t > FALL ? 4 * bump(t, FALL + 0.02, 0.02) : 0);
              const sy = lerp(1, 0.62, smoothstep(0.7, 1, v));
              const o = 1 - smoothstep(0.55, 0.86, t);
              return (
                <g key={k} opacity={o} transform={`translate(${x} ${y}) scale(1 ${sy}) rotate(${L.r * v})`}>
                  <StemPiece D={CUT.D} L={CUT.leaf} />
                </g>
              );
            })}
          </>
        )}
      </Bucket>
      {/* the stem, fed through the gloved hand toward the shears */}
      <g>
        <line x1={-60} y1={CUT.y} x2={end} y2={CUT.y} stroke={NETTLE.stem} strokeWidth={9} />
        {Array.from({ length: 22 }, (_, i) => {
          const hx = fract(i / 22 + (f * CUT.D) / 660) * 660 - 60;
          return hx < end - 4 ? <line key={i} x1={hx} y1={CUT.y + (i % 2 ? -4 : 4)} x2={hx + 6} y2={CUT.y + (i % 2 ? -11 : 11)} stroke={NETTLE.hair} strokeWidth={1.2} opacity={0.5} /> : null;
        })}
        <ellipse cx={end} cy={CUT.y} rx={3} ry={5} fill="#cfe0a0" />
        {Array.from({ length: 5 }, (_, j) => {
          const nx = end - CUT.D / 2 - j * CUT.D;
          return <NettleNode key={j} x={nx} y={CUT.y} angle={90} L={CUT.leaf} seed={1} />;
        })}
      </g>
      <GloveFist x={250} y={CUT.y} arm={{ x: -330, y: 520 }} />
      <Shears x={piv.x} y={piv.y} rotate={-118} open={open} />
    </Scene>
  );
};

// ── nettle-ferment — the brew darkens, slow bubbles, a stir now and then ────
const FERMENT_SHIFT = 0.3; // the poster shows the brew half dark

export const NettleFerment: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + FERMENT_SHIFT);
  const dark = smoothstep(0.02, 0.86, q);
  const reset = smoothstep(0.88, 0.99, q);
  const STIR_A = 0.4;
  const STIR_B = 0.64;
  const sa = -0.35 + 2 * TAU * smoothstep(STIR_A, STIR_B, q);
  const liquidAngle = TAU * smoothstep(STIR_A + 0.02, STIR_B + 0.1, q);
  const swirl = window01(q, STIR_A, STIR_A + 0.06, STIR_B, STIR_B + 0.12);
  // days pass in the sky: a sun crosses, then a moon
  const u = fract(q * 2);
  const vis = smoothstep(0, 0.08, u) * (1 - smoothstep(0.92, 1, u));
  const sx = lerp(70, 1010, u);
  const sy = 600 - 510 * Math.sin(Math.PI * u); // high enough to clear the stick
  const night = q >= 0.5 ? vis : 0;
  return (
    <Scene
      mood="morning"
      light={{ x: 860, y: 180 }}
      sky={
        <>
          <rect x={0} y={0} width={1080} height={700} fill="#34386a" opacity={0.55 * night} />
          {q < 0.5 ? <Sun id="nfsun" cx={sx} cy={sy} r={50} opacity={vis} warm={0.3} /> : <Moon id="nfmoon" cx={sx} cy={sy} r={44}phase={0.5} opacity={vis} />}
        </>
      }
    >
      <Bucket id="nfb" cx={540} top={560} width={800} height={400} taper={0.8}>
        {rim => {
          const tx = rim.cx + rim.rx * 0.5 * Math.cos(sa);
          const ty = rim.cy + rim.ry * 0.5 * Math.sin(sa);
          return (
            <>
              {reset > 0 && <BrewSurface id="nff" {...rim} dark={0} sink={0} leaves={20} />}
              <g opacity={1 - reset}>
                <BrewSurface id="nfs" {...rim} dark={dark} sink={smoothstep(0.08, 0.9, q)} angle={liquidAngle} swirl={swirl} leaves={20} />
              </g>
              {/* slow bubbles coming up as it ferments */}
              <g opacity={0.3 + 0.7 * dark * (1 - reset)}>
                <SurfacePops x={rim.cx - 40} y={rim.cy + 8} rx={rim.rx * 0.72} ry={rim.ry * 0.7} count={9} cycles={1} size={12} seed={5} />
                <SurfacePops x={rim.cx + 60} y={rim.cy - 4} rx={rim.rx * 0.6} ry={rim.ry * 0.6} count={6} cycles={2} size={7} seed={6} />
              </g>
              {/* a wake around the stick while it stirs */}
              {[0, 1].map(i => {
                const t = fract(p * 6 + i / 2);
                return <ellipse key={i} cx={tx} cy={ty + 14} rx={34 + 60 * t} ry={10 + 20 * t} fill="none" stroke="#e9dfc0" strokeWidth={3} opacity={0.5 * (1 - t) * swirl} />;
              })}
              <StirringStick x={tx} y={ty} lean={-0.3 + 0.12 * Math.cos(sa)} length={325} />
            </>
          );
        }}
      </Bucket>
    </Scene>
  );
};

// ── nettle-use — a cup of the dark brew poured into a big watering can ──────
const CAN = { x: 360, y: 975, s: 1.12 };
const BK = { cx: 830, top: 740, width: 340, height: 220 };
const USE_SHIFT = 0.6; // the poster shows the pour
const TILT = -108;

export const NettleUse: React.FC = () => {
  const { p } = useLoop();
  const q = fract(p + USE_SHIFT);
  const mouth = openCanMouth(CAN.x, CAN.y, CAN.s);
  const rimCy = BK.top + 4;
  const ABOVE = { x: BK.cx, y: rimCy - 150 };
  const DIP = { x: BK.cx + 10, y: rimCy + 52 };
  const lipOff = cupLip(0, 0, TILT);
  const POUR = { x: mouth.cx + 16 - lipOff.x, y: mouth.cy - 170 - lipOff.y };
  const [cx, cy, rot] = pose(q, [
    [0, ABOVE.x, ABOVE.y, 0],
    [0.1, DIP.x, DIP.y, -14],
    [0.18, DIP.x, DIP.y, -2],
    [0.28, ABOVE.x, ABOVE.y, 0],
    [0.42, POUR.x, POUR.y - 30, 0],
    [0.5, POUR.x, POUR.y, TILT],
    [0.7, POUR.x, POUR.y + 6, TILT - 10],
    [0.78, POUR.x, POUR.y - 30, 0],
    [1, ABOVE.x, ABOVE.y, 0],
  ]);
  const fill = smoothstep(0.1, 0.18, q) * (1 - smoothstep(0.5, 0.7, q));
  const inBucket = cy > ABOVE.y + 6 && cx > BK.cx - 60;
  const cup = <Cup id="nuc" x={cx} y={cy} rotate={rot} fill={fill} />;
  // the stream: its head falls from the lip, later its tail follows
  const lip = cupLip(cx, cy, rot);
  const FT = 0.035;
  const head = clamp01((q - 0.49) / FT);
  const tail = clamp01((q - 0.7) / FT);
  const target = { x: mouth.cx + 8, y: mouth.cy };
  const ctrl = { x: lip.x - 18, y: lip.y + 50 };
  const at = (s: number) => ({
    x: (1 - s) * (1 - s) * lip.x + 2 * s * (1 - s) * ctrl.x + s * s * target.x + 2.2 * Math.sin(TAU * (6 * p + s * 2)) * s,
    y: (1 - s) * (1 - s) * lip.y + 2 * s * (1 - s) * ctrl.y + s * s * target.y,
  });
  let stream = '';
  if (head > tail) {
    for (let j = 0; j <= 20; j++) {
      const s = lerp(tail, head, j / 20);
      const pt = at(s);
      stream += `${j ? 'L' : 'M'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)} `;
    }
  }
  const landing = head >= 1 && tail < 1 ? 1 : 0;
  const tint = smoothstep(0.52, 0.72, q) * (1 - smoothstep(0.84, 1, q));
  return (
    <Scene mood="morning" light={{ x: 240, y: 200 }}>
      <Motes count={12} area={[80, 100, 900, 360]} color="#fff6d8" />
      <Meadow id="num" />
      <OpenCan id="nuo" x={CAN.x} y={CAN.y} scale={CAN.s} liquid={mixColor(C.water, '#6b4a22', 0.8 * tint)} />
      {/* mixing rings in the can's opening */}
      <g>
        <defs><clipPath id="nu-mouth"><ellipse cx={mouth.cx} cy={mouth.cy} rx={mouth.rx} ry={mouth.ry} /></clipPath></defs>
        <g clipPath="url(#nu-mouth)">
          <ellipse cx={target.x} cy={target.y} rx={mouth.rx * 0.6} ry={mouth.ry * 0.6} fill="#3a2812" opacity={0.5 * tint} filter="url(#soft)" />
          {[0, 1, 2].map(i => {
            const t = fract(p * 8 + i / 3);
            return <ellipse key={i} cx={target.x} cy={target.y} rx={8 + mouth.rx * 0.9 * t} ry={3 + mouth.ry * 0.9 * t} fill="none" stroke="#e9dfc0" strokeWidth={2.5} opacity={0.7 * (1 - t) * landing} />;
          })}
        </g>
      </g>
      <Bucket id="nub" {...BK}>
        {rim => (
          <>
            <BrewSurface id="nus" {...rim} dark={1} sink={1} leaves={10} froth={0.7} />
            {[0, 1].map(i => {
              const t = fract(q * 10 + i / 2);
              const w = window01(q, 0.07, 0.1, 0.22, 0.3);
              return <ellipse key={i} cx={DIP.x} cy={rim.cy + 4} rx={60 + 50 * t} ry={14 + 12 * t} fill="none" stroke="#d9cba3" strokeWidth={3} opacity={0.6 * (1 - t) * w} />;
            })}
            {inBucket && (
              <>
                {/* the waterline curves round the front of the dipped cup */}
                <defs><clipPath id="nu-above"><path d={`M 0 -200 H 1080 V ${rim.cy} H ${DIP.x + 110} Q ${DIP.x} ${rim.cy + 24} ${DIP.x - 110} ${rim.cy} H 0 Z`} /></clipPath></defs>
                <g clipPath="url(#nu-above)">{cup}</g>
              </>
            )}
          </>
        )}
      </Bucket>
      {!inBucket && cup}
      {stream && (
        <g strokeLinecap="round" fill="none">
          <path d={stream} stroke={BREW.stream} strokeWidth={12} />
          <path d={stream} stroke="#7a5630" strokeWidth={3} opacity={0.8} transform="translate(-3 0)" />
        </g>
      )}
      {/* a few splashes where it lands */}
      {landing > 0 && Array.from({ length: 5 }, (_, i) => {
        const t = fract(p * 9 + rand(i + 9500));
        const dir = (rand(i + 9510) - 0.5) * 2;
        return <circle key={i} cx={target.x + dir * 40 * t} cy={target.y - 30 * Math.sin(Math.PI * t)} r={3.5} fill="#4a3216" opacity={1 - t} />;
      })}
    </Scene>
  );
};

// ── nettle-done — lush green leaves in the morning light ───────────────────
const DONE_BED = { x: 30, y: 790, w: 1020 };
const BACK_ROW = [0.1, 0.37, 0.63, 0.9];
const FRONT_ROW = [0.22, 0.52, 0.81];

export const NettleDone: React.FC = () => {
  const { p } = useLoop();
  return (
    <Scene mood="morning" light={{ x: 200, y: 180 }} overlay={<Chupchu x={860} y={230} size={230} mood="happy" />}>
      <LightBeams id="ndl" from={{ x: 140, y: 120 }} angle={40} spread={30} count={6} length={1300} width={80} opacity={0.38} />
      <Motes count={16} area={[80, 120, 920, 560]} color="#fff6d8" />
      <SoilBed id="ndb" x={DONE_BED.x} y={DONE_BED.y} w={DONE_BED.w} h={300} />
      {BACK_ROW.map((u, i) => {
        const b = bedTop(DONE_BED.x, DONE_BED.y, DONE_BED.w, u);
        return <Rosette key={i} id={`ndr${i}`} x={b.x} y={b.y + 20} size={220} leaves={9} spread={134} seed={i + 10} />;
      })}
      {FRONT_ROW.map((u, i) => {
        const b = bedTop(DONE_BED.x, DONE_BED.y, DONE_BED.w, u);
        return <Rosette key={i} id={`ndf${i}`} x={b.x} y={b.y + 90} size={300} leaves={9} spread={136} seed={i} />;
      })}
      {/* glints on the leaves, and sparkles drifting up */}
      {Array.from({ length: 10 }, (_, i) => {
        const tw = bump(p, fract(rand(i + 9600) + i * 0.1), 0.07);
        return <Sparkle key={i} x={120 + rand(i + 9610) * 840} y={520 + rand(i + 9620) * 260} s={18 * tw} />;
      })}
      {Array.from({ length: 5 }, (_, i) => {
        const t = fract(p + i / 5);
        return <Sparkle key={`r${i}`} x={160 + i * 190 + 20 * wave(t, 1)} y={800 - 340 * t} s={12 * Math.sin(Math.PI * t)} opacity={0.75} />;
      })}
    </Scene>
  );
};
