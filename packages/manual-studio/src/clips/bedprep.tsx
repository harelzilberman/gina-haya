import React from 'react';
import { Scene } from '../kit/Scene';
import { SoilBed, Sprout, Motes } from '../kit/Nature';
import { Moon, CalendarMotif } from '../kit/Sky';
import { Droplets } from '../kit/Droplets';
import { WateringCan } from '../kit/Tools';
import { Chupchu } from '../kit/Chupchu';
import {
  Basket, Broadfork, CompostLayer, CompostPile, DiggingFork, Rake, SoilHand, StrawLayer, Weed, Wheelbarrow, Worm, bedTop,
} from '../kit/Garden';
import { C } from '../kit/palette';
import { TAU, bump, clamp01, fract, lerp, rand, smoothstep, useLoop, wave } from '../kit/loop';

// ── bedprep-gather — fork, rake, a barrow of compost and the heap by the bed ─
export const BedprepGather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number, n: number) => 1 + 0.07 * bump(p, (i + 0.5) / n, 0.09);
  const at = (x: number, y: number, s: number, el: React.ReactNode) => (
    <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
  );
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Motes count={14} area={[420, 120, 600, 480]} />
      <SoilBed id="gb" x={560} y={760} w={520} h={340} />
      {at(210, 830, pop(0, 4), <CompostPile id="gp" x={210} y={840} w={380} h={220} />)}
      {at(800, 820, pop(1, 4), <DiggingFork x={800} y={800} rotate={6} scale={0.9} />)}
      {at(990, 760, pop(2, 4), <Rake x={1010} y={790} rotate={-12} scale={0.85} />)}
      {at(470, 960, pop(3, 4), <Wheelbarrow x={560} y={1040} scale={0.8} />)}
    </Scene>
  );
};

// ── bedprep-timing — a descending moon over the soil, the calendar's root day ─
export const BedprepTiming: React.FC = () => {
  const { p } = useLoop();
  // the moon's own cycle is shifted so frame 0 (the poster) shows it mid-way down
  const q = fract(p + 0.45);
  const fade = smoothstep(0, 0.12, q) * (1 - smoothstep(0.86, 1, q));
  const mx = 230 + 220 * q;
  const my = 180 + 330 * Math.pow(q, 1.15);
  return (
    <Scene mood="dusk" light={{ x: mx, y: my }}>
      <path d="M 220 170 Q 300 330 470 520" stroke="#fdf6e0" strokeWidth={4} strokeDasharray="2 18" strokeLinecap="round" fill="none" opacity={0.55} />
      {/* a soft glow reaches down into the soil as the moon sinks */}
      <ellipse cx={mx + 80} cy={830} rx={300} ry={50} fill="#fdf6e0" opacity={0.12 * fade * smoothstep(0.2, 0.8, q)} filter="url(#softer)" />
      <Moon id="bt" cx={mx} cy={my} r={58} phase={0.7} opacity={fade} />
      <CalendarMotif x={650} y={180} w={300} highlight={18} />
      <SoilBed id="bts" x={40} y={760} w={1000} h={340} />
      {/* roots below the surface, drinking in the descending moon */}
      {[220, 470, 760].map((rx, i) => (
        <g key={rx} opacity={0.55}>
          <path d={`M ${rx} 800 C ${rx - 10} 860 ${rx + 14} 900 ${rx} 960`} stroke="#e8d7b0" strokeWidth={5} fill="none" strokeLinecap="round" />
          <path d={`M ${rx} 860 C ${rx + 20} 880 ${rx + 30} 900 ${rx + 40} 930`} stroke="#e8d7b0" strokeWidth={3} fill="none" strokeLinecap="round" />
          <circle cx={rx} cy={960} r={5 + 3 * (0.5 + 0.5 * wave(p, 2, i / 3))} fill="#fdf6e0" opacity={0.6 * fade} />
        </g>
      ))}
    </Scene>
  );
};

/** A soil block in cross-section: dark topsoil, brown middle, ochre subsoil with stones. */
const SoilBlock: React.FC<{ id: string; x: number; y: number; w: number; h: number; rough?: number }> = ({ id, x, y, w, h, rough = 14 }) => {
  const top = Array.from({ length: 13 }, (_, i) => {
    const u = i / 12;
    return `${i ? 'L' : 'M'} ${x + w * u} ${y + (rand(i + 700) - 0.5) * rough}`;
  }).join(' ');
  const outline = `${top} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sb`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a2614" />
          <stop offset="0.35" stopColor="#4c321b" />
          <stop offset="0.36" stopColor="#6b4a2a" />
          <stop offset="0.7" stopColor="#7d5a36" />
          <stop offset="0.71" stopColor="#a17a4a" />
          <stop offset="1" stopColor="#b48d57" />
        </linearGradient>
        <clipPath id={`${id}-clip`}><path d={outline} /></clipPath>
      </defs>
      <path d={outline} fill={`url(#${id}-sb)`} filter="url(#shadow)" />
      <g clipPath={`url(#${id}-clip)`}>
        {Array.from({ length: 40 }, (_, i) => (
          <circle key={i} cx={x + rand(i + 720) * w} cy={y + rand(i + 730) * h * 0.35} r={2 + rand(i + 740) * 3} fill={i % 2 ? '#2a1a0c' : '#6b4a2a'} opacity={0.7} />
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <ellipse key={`s${i}`} cx={x + rand(i + 750) * w} cy={y + h * (0.76 + rand(i + 760) * 0.2)} rx={10 + rand(i + 770) * 14} ry={7 + rand(i + 780) * 8} fill="#cdb48a" opacity={0.8} />
        ))}
      </g>
    </g>
  );
};

// ── bedprep-soiltest — a hand squeezes a crumbly ball; worms move in a cut clod ─
export const BedprepSoiltest: React.FC = () => {
  const { p } = useLoop();
  // close 0.08–0.3, hold, open 0.42–0.56; crumbs fall 0.58–0.85, the ball re-forms behind the closing fingers
  const close = smoothstep(0.06, 0.28, p) * (1 - smoothstep(0.42, 0.56, p));
  const crumble = smoothstep(0.58, 0.8, p) * (1 - smoothstep(0.96, 1, p));
  return (
    <Scene mood="morning" light={{ x: 760, y: 220 }} landscape>
      <Motes count={10} area={[80, 80, 920, 360]} />
      {/* the bag under the clod */}
      <path d="M 560 860 L 1040 840 L 1060 930 L 540 950 Z" fill="#dfe3dc" filter="url(#shadow)" />
      <path d="M 560 860 L 1040 840 L 1044 856 L 562 876 Z" fill="#f2f4ef" />
      <SoilBlock id="st" x={600} y={560} w={400} h={310} />
      {/* worms: two in the clod face, one peeking over the top */}
      <Worm x={700 + 36 * wave(p, 1)} y={640 + 10 * wave(p, 1, 0.2)} angle={0.15} phase={p * 3} length={140} />
      <Worm x={900 - 30 * wave(p, 1, 0.5)} y={730} angle={Math.PI + 0.25} phase={p * 3 + 0.4} length={120} width={13} />
      <Worm x={810 + 20 * wave(p, 1, 0.3)} y={568 - 18 * (0.5 + 0.5 * wave(p, 1))} angle={-Math.PI / 2 + 0.4 * wave(p, 2)} phase={p * 2} length={90} width={12} />
      <SoilHand x={320} y={690} close={close} crumble={crumble} scale={1.15} />
    </Scene>
  );
};

// ── bedprep-weeds — weeds come out roots and all, into the basket ───────────
export const BedprepWeeds: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 20, y: 720, w: 760 };
  const basket = { x: 900, y: 690, w: 260, h: 190 };
  const spots = [0.2, 0.47, 0.74];
  return (
    <Scene mood="morning" light={{ x: 300, y: 200 }}>
      <Motes count={12} area={[60, 80, 960, 420]} />
      <SoilBed id="wb" x={bed.x} y={bed.y} w={bed.w} h={380} />
      <Basket {...basket} part="back" />
      {spots.map((u, i) => {
        const t = fract(p + i / spots.length);
        const ground = bedTop(bed.x, bed.y, bed.w, u);
        const grow = smoothstep(0.0, 0.14, t);
        const lift = smoothstep(0.3, 0.5, t);
        const fly = smoothstep(0.5, 0.78, t);
        const sink = smoothstep(0.8, 0.92, t);
        const x = lerp(ground.x, basket.x, fly);
        const yLift = ground.y + 6 - lift * 120;
        const y = lerp(yLift, basket.y - 40, fly) - Math.sin(Math.PI * fly) * 140 + sink * 90;
        const rot = fly * 70;
        const visible = t < 0.94;
        return (
          <g key={i}>
            {visible && (
              <>
                {lift > 0.05 && fly < 1 && <ellipse cx={ground.x} cy={ground.y + 12} rx={46} ry={10} fill={C.soilDeep} opacity={0.6 * lift * (1 - fly)} />}
                <Weed x={x} y={y} scale={0.95 * (0.3 + 0.7 * grow)} rotate={rot} seed={i} roots={lift} />
                {/* soil crumbs dropping off the roots */}
                {lift > 0.3 && fly < 0.4 && [0, 1, 2].map(k => (
                  <circle key={k} cx={x + (k - 1) * 14} cy={y + 60 + fract(p * 6 + k / 3) * 70} r={4} fill={C.soil} opacity={1 - fly * 2.5} />
                ))}
              </>
            )}
          </g>
        );
      })}
      <Basket {...basket} part="front" />
      {/* a few weeds already in the basket */}
      <g opacity={0.9}>
        <path d="M 820 700 q 20 -60 40 -10 q 20 -70 40 -5 q 30 -50 40 5" fill={C.leaf} />
      </g>
    </Scene>
  );
};

// ── bedprep-loosen — the broadfork goes in, rocks, cracks open, layers stay ─
export const BedprepLoosen: React.FC = () => {
  const { p } = useLoop();
  const groundY = 440;
  const enter = smoothstep(0.04, 0.24, p);
  const exit = smoothstep(0.66, 0.86, p);
  const depth = enter * (1 - exit);
  const rockPhase = clamp01((p - 0.26) / 0.38);
  const rock = p > 0.26 && p < 0.64 ? Math.sin(TAU * 2 * rockPhase) * 9 * Math.sin(Math.PI * rockPhase) : 0;
  // cracks open with the rocking and close again slowly
  const crack = smoothstep(0.28, 0.6, p) * (1 - smoothstep(0.86, 1, p));
  const forkY = groundY - 250 + depth * 270;
  const tines = [-120, -60, 0, 60, 120];
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 160 }} landscape={false}>
      {/* far hills */}
      <path d={`M -40 ${groundY - 60} C 200 ${groundY - 120} 420 ${groundY - 70} 640 ${groundY - 100} S 960 ${groundY - 130} 1120 ${groundY - 80} L 1120 ${groundY + 10} L -40 ${groundY + 10} Z`} fill="url(#hillFar)" opacity={0.8} />
      {/* soil layers in cross-section */}
      <rect x={0} y={groundY} width={1080} height={200} fill="#3d2814" />
      <rect x={0} y={groundY + 200} width={1080} height={190} fill="#6e4c2b" />
      <rect x={0} y={groundY + 390} width={1080} height={300} fill="#a8804f" />
      <path d={`M 0 ${groundY + 200} Q 540 ${groundY + 214} 1080 ${groundY + 196}`} stroke="#2a1a0c" strokeWidth={3} opacity={0.35} fill="none" />
      <path d={`M 0 ${groundY + 390} Q 540 ${groundY + 380} 1080 ${groundY + 396}`} stroke="#5a3d20" strokeWidth={3} opacity={0.35} fill="none" />
      {Array.from({ length: 60 }, (_, i) => (
        <circle key={i} cx={rand(i + 800) * 1080} cy={groundY + 10 + rand(i + 810) * 180} r={2 + rand(i + 820) * 3} fill={i % 2 ? '#24160a' : '#5a3d20'} opacity={0.7} />
      ))}
      {Array.from({ length: 14 }, (_, i) => (
        <ellipse key={`s${i}`} cx={rand(i + 830) * 1080} cy={groundY + 420 + rand(i + 840) * 220} rx={14 + rand(i + 850) * 16} ry={9 + rand(i + 860) * 8} fill="#cdb48a" opacity={0.85} />
      ))}
      {/* roots + a worm living in the top layer, undisturbed */}
      {[140, 900].map((rx, i) => (
        <path key={rx} d={`M ${rx} ${groundY} C ${rx + 10} ${groundY + 80} ${rx - 16} ${groundY + 160} ${rx + 6} ${groundY + 260}`} stroke="#e8d7b0" strokeWidth={4 - i} fill="none" opacity={0.7} />
      ))}
      <Worm x={250 + 30 * wave(p, 1)} y={groundY + 120} angle={0.1} phase={p * 3} length={110} width={12} />
      {/* the cracks the tines open: light, airy wedges that stay vertical — the layers don't flip */}
      {tines.map((tx, i) => {
        const cx = 540 + tx;
        const wdt = crack * (16 + rand(i + 870) * 8);
        const len = 270 * Math.min(1, crack * 1.4);
        return (
          <g key={tx} opacity={Math.min(1, crack * 3)}>
            <path d={`M ${cx - wdt} ${groundY} L ${cx + wdt} ${groundY} L ${cx + 2} ${groundY + len} Z`} fill="#1c1006" />
            {[0.3, 0.55, 0.8].map((v, j) => (
              <circle key={j} cx={cx + (j - 1) * 3} cy={groundY + len * v - fract(p * 3 + rand(i * 3 + j)) * 30} r={3} fill="#f6ecd6" opacity={0.6 * crack} />
            ))}
          </g>
        );
      })}
      {/* surface: a thin grassy edge with mulch bits */}
      {Array.from({ length: 50 }, (_, i) => {
        const gx = (i + 0.5) * (1080 / 50) + (rand(i + 880) - 0.5) * 10;
        const hgt = 14 + rand(i + 890) * 22;
        const sway = wave(p, 1, rand(i + 900)) * 5;
        return <path key={i} d={`M ${gx} ${groundY + 2} Q ${gx + sway} ${groundY - hgt * 0.6} ${gx + sway * 1.6} ${groundY - hgt}`} stroke={i % 2 ? C.leaf : C.moss} strokeWidth={4} strokeLinecap="round" fill="none" />;
      })}
      {/* the broadfork: tines under the surface are seen through the cut */}
      <Broadfork x={540} y={forkY} rotate={rock} scale={0.95} />
      {/* a little lift of the surface where the fork rocks */}
      <ellipse cx={540 + rock * 4} cy={groundY + 2} rx={170} ry={10 * Math.abs(rock) / 9} fill="#4c321b" />
    </Scene>
  );
};

// ── bedprep-compost — dark compost spread over the bed with a rake ──────────
export const BedprepCompost: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 640, w: 1000 };
  const u = 0.5 + 0.3 * wave(p, 1);           // where the rake works along the bed
  const dir = Math.cos(TAU * p);               // direction of travel (sign)
  const head = bedTop(bed.x, bed.y, bed.w, u);
  const pull = 0.5 + 0.5 * wave(p, 2);
  return (
    <Scene mood="afternoon" light={{ x: 880, y: 220 }}>
      <Motes count={10} area={[80, 80, 920, 380]} />
      <SoilBed id="cb" x={bed.x} y={bed.y} w={bed.w} h={460} />
      <CompostLayer x={bed.x} y={bed.y} w={bed.w} thickness={46} heapAt={u + 0.06 * dir} heap={34} />
      {/* crumbs tumbling ahead of the rake */}
      {Array.from({ length: 10 }, (_, i) => {
        const t = fract(p * 4 + rand(i + 950));
        const cx = head.x + dir * (30 + t * 90) + (rand(i + 960) - 0.5) * 60;
        const cy = head.y - 8 - Math.sin(Math.PI * t) * 26;
        return <circle key={i} cx={cx} cy={cy} r={4 + rand(i + 970) * 4} fill="#2b1b0d" opacity={0.9 * Math.sin(Math.PI * t)} />;
      })}
      <Rake x={head.x} y={head.y - 14 - 6 * pull} rotate={18 - dir * 10} scale={1.05} handle={620} />
    </Scene>
  );
};

// ── bedprep-mulch — straw settles over the bed, gentle drops of water ───────
export const BedprepMulch: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 720, w: 1000 };
  return (
    <Scene mood="morning" light={{ x: 820, y: 220 }}>
      <Motes count={14} area={[80, 80, 920, 420]} color="#fff6d8" />
      <SoilBed id="mb" x={bed.x} y={bed.y} w={bed.w} h={320} />
      <CompostLayer x={bed.x} y={bed.y} w={bed.w} thickness={12} />
      <StrawLayer x={bed.x} y={bed.y} w={bed.w} thickness={30} density={11} />
      {/* straw pieces drifting down and settling, each landing where it fades into the layer */}
      {Array.from({ length: 9 }, (_, i) => {
        const t = fract(p * 2 + rand(i + 1000));
        const u = 0.06 + rand(i + 1010) * 0.88;
        const land = bedTop(bed.x, bed.y, bed.w, u);
        const fall = smoothstep(0, 0.7, t);
        const x = land.x + wave(t, 1, rand(i + 1020)) * 40 * (1 - fall);
        const y = lerp(450 + rand(i + 1030) * 80, land.y - 6, fall);
        const a = (rand(i + 1040) - 0.5) * 60 + wave(t, 2) * 40 * (1 - fall);
        const len = 40 + rand(i + 1050) * 30;
        const o = Math.min(1, t * 8) * (1 - smoothstep(0.85, 1, t));
        return (
          <line
            key={i}
            x1={x - (len / 2) * Math.cos((a * Math.PI) / 180)}
            y1={y - (len / 2) * Math.sin((a * Math.PI) / 180)}
            x2={x + (len / 2) * Math.cos((a * Math.PI) / 180)}
            y2={y + (len / 2) * Math.sin((a * Math.PI) / 180)}
            stroke={i % 2 ? '#e8cd7a' : '#d9b45a'}
            strokeWidth={5}
            strokeLinecap="round"
            opacity={o}
          />
        );
      })}
      <WateringCan x={200} y={330} scale={0.85} rotate={25 + 3 * wave(p, 2)} />
      <Droplets from={{ x: 410, y: 330 }} spread={300} groundY={720} throwX={170} count={10} cycles={2} size={10} />
    </Scene>
  );
};

// ── bedprep-done — Chupchu beside the finished bed, a sprout appears ────────
export const BedprepDone: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 740, w: 1000 };
  const grow = smoothstep(0.06, 0.5, p) * (1 - smoothstep(0.9, 1, p));
  const spot = bedTop(bed.x, bed.y, bed.w, 0.66);
  return (
    <Scene mood="morning" light={{ x: 760, y: 240 }} overlay={<Chupchu x={270} y={450} size={300} mood="happy" />}>
      <Motes count={20} area={[80, 80, 920, 600]} color="#fff6d8" />
      <SoilBed id="db" x={bed.x} y={bed.y} w={bed.w} h={300} />
      <CompostLayer x={bed.x} y={bed.y} w={bed.w} thickness={10} />
      <StrawLayer x={bed.x} y={bed.y} w={bed.w} thickness={26} density={10} seed={40} />
      {/* the mulch is parted where the sprout comes up */}
      <ellipse cx={spot.x} cy={spot.y + 6} rx={60} ry={14} fill="#2b1b0d" />
      <Sprout x={spot.x} y={spot.y + 8} grow={grow} scale={1.4} />
      {/* sparkles around the sprout */}
      {Array.from({ length: 6 }, (_, i) => {
        const t = fract(p * 2 + i / 6);
        const a = (i / 6) * TAU + p * TAU;
        const r = 110 + 30 * t;
        const sx = spot.x + Math.cos(a) * r;
        const sy = spot.y - 120 + Math.sin(a) * r * 0.6;
        const s = 10 * Math.sin(Math.PI * t) * grow;
        return <path key={i} d={`M ${sx} ${sy - s} L ${sx + s * 0.3} ${sy - s * 0.3} L ${sx + s} ${sy} L ${sx + s * 0.3} ${sy + s * 0.3} L ${sx} ${sy + s} L ${sx - s * 0.3} ${sy + s * 0.3} L ${sx - s} ${sy} L ${sx - s * 0.3} ${sy - s * 0.3} Z`} fill={C.amberGlow} opacity={0.9} />;
      })}
    </Scene>
  );
};
