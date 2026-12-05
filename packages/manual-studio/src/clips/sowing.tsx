import React from 'react';
import { Scene } from '../kit/Scene';
import { Motes, SoilBed } from '../kit/Nature';
import { Moon } from '../kit/Sky';
import { Droplets } from '../kit/Droplets';
import { WateringCan } from '../kit/Tools';
import { Chupchu } from '../kit/Chupchu';
import { PinchHand, Worm, bedTop } from '../kit/Garden';
import {
  Emerging, Germinating, PartBadge, PatHand, Seed, SeedPacket, SoilSection, WetGlints, WoodTable, type PlantPart,
} from '../kit/Sowing';
import { C } from '../kit/palette';
import { TAU, bump, clamp01, fract, lerp, rand, smoothstep, useLoop, wave } from '../kit/loop';

// ── sowing-days — root, leaf, flower and fruit circling the moon ─────────────
export const SowingDays: React.FC = () => {
  const { p } = useLoop();
  const cx = 540;
  const cy = 450;
  const rx = 345;
  const ry = 112;
  const tilt = (-7 * Math.PI) / 180;
  const kinds: PlantPart[] = ['root', 'leaf', 'flower', 'fruit'];
  const place = (a: number) => {
    const ex = rx * Math.cos(a);
    const ey = ry * Math.sin(a);
    return { x: cx + ex * Math.cos(tilt) - ey * Math.sin(tilt), y: cy + ex * Math.sin(tilt) + ey * Math.cos(tilt), z: Math.sin(a) };
  };
  // one slow lap per loop; z > 0 = in front of the moon
  const items = kinds.map((kind, i) => {
    const a = TAU * (p + i / 4) + 0.5;
    return { kind, i, a, ...place(a) };
  });
  const badge = (it: (typeof items)[number]) => {
    const depth = (it.z + 1) / 2;
    const size = 104 + 54 * depth;
    const glow = smoothstep(0.55, 1, it.z);
    return (
      <g key={it.kind}>
        {/* a short trail of light behind each symbol */}
        {Array.from({ length: 7 }, (_, j) => {
          const pt = place(it.a - 0.24 - 0.07 * j);
          return <circle key={j} cx={pt.x} cy={pt.y} r={(7 - j * 0.8) * (0.7 + 0.5 * depth)} fill={C.amberGlow} opacity={(0.7 - j * 0.09) * (0.5 + 0.5 * depth)} />;
        })}
        <PartBadge id={`sd-${it.kind}`} kind={it.kind} x={it.x} y={it.y} size={size} glow={glow} opacity={0.72 + 0.28 * depth} />
      </g>
    );
  };
  const back = items.filter(it => it.z < 0).sort((a, b) => a.z - b.z);
  const front = items.filter(it => it.z >= 0).sort((a, b) => a.z - b.z);
  const orbit = (sweep: 0 | 1) => (
    <path
      d={`M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 ${sweep} ${cx + rx} ${cy}`}
      transform={`rotate(${(tilt * 180) / Math.PI} ${cx} ${cy})`}
      stroke="#fdf6e0"
      strokeWidth={4}
      strokeDasharray="2 16"
      strokeLinecap="round"
      fill="none"
      opacity={sweep ? 0.35 : 0.6}
    />
  );
  return (
    <Scene mood="dusk" light={{ x: cx, y: cy }} overlay={<Chupchu x={240} y={235} size={220} />}>
      {/* stars */}
      {Array.from({ length: 34 }, (_, i) => {
        const tw = 0.5 + 0.5 * wave(p, 2, rand(i + 2400));
        return <circle key={i} cx={rand(i + 2410) * 1080} cy={30 + rand(i + 2420) * 300} r={1.5 + rand(i + 2430) * 2.2} fill="#fff6dc" opacity={0.25 + 0.6 * tw} />;
      })}
      {orbit(1)}
      {back.map(badge)}
      <circle cx={cx} cy={cy} r={170 + 10 * wave(p, 2)} fill={C.amberGlow} opacity={0.12} filter="url(#softer)" />
      <Moon id="sdm" cx={cx} cy={cy} r={96} phase={0.5} />
      {orbit(0)}
      {front.map(badge)}
      {/* a young bed below, waiting for its day */}
      <SoilBed id="sdbed" x={60} y={850} w={960} h={260} />
      {[0.12, 0.28, 0.44, 0.6, 0.76, 0.9].map((u, i) => {
        const at = bedTop(60, 850, 960, u);
        return <Emerging key={u} id={`sdsp${i}`} x={at.x} y={at.y + 8} grow={1} scale={0.75 + 0.15 * rand(i + 2440)} seed={i} />;
      })}
    </Scene>
  );
};

// ── sowing-choose — seed packets on a table; a hand picks one up ─────────────
const PACKETS: { x: number; y: number; r: number; kind: PlantPart }[] = [
  { x: 300, y: 320, r: -7, kind: 'root' },
  { x: 740, y: 300, r: 5, kind: 'leaf' },
  { x: 320, y: 760, r: 4, kind: 'flower' },
  { x: 760, y: 750, r: -5, kind: 'fruit' },
];
const PICK = 3;
const PH = 280;

export const SowingChoose: React.FC = () => {
  const { p } = useLoop();
  // the poster (frame 0) shows the chosen packet held up
  const q = fract(p + 0.6);
  const lift = smoothstep(0.38, 0.52, q) * (1 - smoothstep(0.7, 0.82, q));
  const pk = PACKETS[PICK];
  const hold = smoothstep(0.5, 0.56, q) * (1 - smoothstep(0.66, 0.72, q));
  const sway = 4 * wave(q, 3) * hold;
  const px = lerp(pk.x, 640, lift);
  const py = lerp(pk.y, 640, lift);
  const pr = lerp(pk.r, 4, lift) + sway;
  const ps = 1 + 0.18 * lift;
  // pinch point = just inside the packet's top edge
  const grip = (x: number, y: number, rDeg: number, s: number) => {
    const a = (rDeg * Math.PI) / 180;
    const d = (-PH / 2 + 16) * s;
    return { x: x - Math.sin(a) * d, y: y + Math.cos(a) * d };
  };
  const onPacket = grip(px, py, pr, ps);
  const A = { x: 770, y: 175 };           // hovering over the leaf packet
  const B = { x: 752, y: 600 };           // hovering over the fruit packet
  const toB = smoothstep(0.12, 0.3, q);
  const back = smoothstep(0.86, 1, q);
  const hover = { x: lerp(lerp(A.x, B.x, toB), A.x, back), y: lerp(lerp(A.y, B.y, toB), A.y, back) + 8 * wave(q, 2) * (1 - smoothstep(0.3, 0.36, q)) * (1 - smoothstep(0.2, 0.3, q)) };
  const attached = smoothstep(0.3, 0.37, q) * (1 - smoothstep(0.8, 0.87, q));
  const hand = { x: lerp(hover.x, onPacket.x, attached), y: lerp(hover.y, onPacket.y, attached) };
  // closer to the camera = a little bigger: high while hovering, low on the table, high when lifting
  const handScale = 0.78 - 0.06 * attached + 0.14 * lift;
  return (
    <Scene mood="morning" landscape={false}>
      <WoodTable id="sct" light={{ x: 640, y: 420 }} />
      {/* a few loose seeds on the table */}
      {Array.from({ length: 9 }, (_, i) => (
        <Seed key={i} x={500 + rand(i + 2500) * 100} y={950 + rand(i + 2510) * 60} size={28} rotate={rand(i + 2520) * 180} shape={i % 3 ? 'bean' : 'flat'} color={i % 2 ? '#c79a5b' : '#d9b77a'} />
      ))}
      {PACKETS.map((k, i) => i !== PICK && (
        <SeedPacket key={k.kind} id={`scp${i}`} x={k.x} y={k.y} rotate={k.r} kind={k.kind} h={PH} seed={i % 2 ? 'flat' : 'bean'} />
      ))}
      <SeedPacket id="scpick" x={px} y={py} rotate={pr} kind={pk.kind} h={PH} lift={lift} glow={lift * (0.6 + 0.4 * (0.5 + 0.5 * wave(q, 2)))} seed="round" />
      <PinchHand x={hand.x} y={hand.y} scale={handScale} rub={0} />
    </Scene>
  );
};

// ── sowing-seeds — seeds sprouting on a damp paper towel ─────────────────────
export const SowingSeeds: React.FC = () => {
  const { p } = useLoop();
  // the poster shows them sprouted
  const q = fract(p + 0.75);
  const seeds = [
    // roots run downward-ish (angle ≈ 90°) so neighbours don't tangle
    { x: -185, y: -175, a: 70, flip: false },
    { x: 5, y: -150, a: 100, flip: true },
    { x: 190, y: -170, a: 80, flip: false },
    { x: -175, y: 45, a: 105, flip: true },
    { x: 10, y: 65, a: 75, flip: false },
    { x: 195, y: 40, a: 95, flip: true },
  ];
  return (
    <Scene mood="morning" landscape={false}>
      <WoodTable id="sst" light={{ x: 620, y: 380 }} />
      <defs>
        <radialGradient id="ss-plate" cx="0.45" cy="0.4" r="0.6">
          <stop offset="0" stopColor="#fbfaf5" />
          <stop offset="0.85" stopColor="#e6e4da" />
          <stop offset="1" stopColor="#d6d2c4" />
        </radialGradient>
        <pattern id="ss-quilt" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(-6)">
          <circle cx="8" cy="8" r="3" fill="#cfc8b4" opacity="0.6" />
          <circle cx="25" cy="25" r="3" fill="#cfc8b4" opacity="0.6" />
        </pattern>
      </defs>
      {/* plate */}
      <circle cx={540} cy={560} r={430} fill="url(#ss-plate)" filter="url(#shadow)" />
      <circle cx={540} cy={560} r={350} fill="#ebe8de" />
      <circle cx={540} cy={560} r={350} fill="none" stroke="#ffffff" strokeWidth={6} opacity={0.6} />
      {/* damp paper towel */}
      <g transform="translate(540 560) rotate(-6)">
        <rect x={-300} y={-280} width={600} height={560} rx={14} fill="#f3f0e6" filter="url(#shadow)" />
        <rect x={-300} y={-280} width={600} height={560} rx={14} fill="url(#ss-quilt)" />
        <rect x={-300} y={-280} width={600} height={560} rx={14} fill="#b4c2bb" opacity={0.22} />
        {[[-120, -40, 200, 150], [140, 60, 170, 190], [-40, 180, 220, 90]].map(([ex, ey, erx, ery], i) => (
          <ellipse key={i} cx={ex} cy={ey} rx={erx} ry={ery} fill="#9fb3b8" opacity={0.22} filter="url(#softer)" />
        ))}
        <line x1={-300} y1={0} x2={300} y2={0} stroke="#d8d2c0" strokeWidth={3} opacity={0.6} />
        {/* a slow sheen of light across the wet paper */}
        <ellipse cx={-260 + 520 * (0.5 + 0.5 * wave(p, 1))} cy={-60} rx={120} ry={260} fill="#ffffff" opacity={0.1} filter="url(#softer)" transform="rotate(25)" />
        {seeds.map((s, i) => {
          const g = smoothstep(0.03 + 0.05 * i, 0.6 + 0.05 * i, q) * (1 - smoothstep(0.88, 0.99, q));
          return <Germinating key={i} x={s.x} y={s.y} grow={g} angle={s.a} size={54} flip={s.flip} />;
        })}
        <WetGlints area={[-280, -260, 560, 520]} count={18} />
      </g>
    </Scene>
  );
};

// ── sowing-depth — a small seed shallow, a large seed deeper ─────────────────
export const SowingDepth: React.FC = () => {
  const { p } = useLoop();
  const groundY = 380;
  // the poster shows the measuring stacks
  const q = fract(p + 0.5);
  const out = 1 - smoothstep(0.8, 0.94, q);
  const small = { x: 300, size: 40, h: 40, shape: 'round' as const };
  const big = { x: 720, size: 150, h: 99, shape: 'bean' as const };
  const col = (s: typeof small | typeof big, key: string) => {
    const cy = groundY + 2 * s.h + s.h / 2;
    const glow = 0.5 + 0.5 * wave(p, 2);
    const line = smoothstep(0.08, 0.2, q) * out;
    const lx = s.x + s.size * 0.5 + 40;
    return (
      <g key={key}>
        <circle cx={s.x} cy={cy} r={s.size * 0.9} fill={C.amberGlow} opacity={0.18 + 0.14 * glow} filter="url(#softer)" />
        {/* stacked ghost seeds: the depth is about two seeds deep */}
        {[1, 2].map(k => {
          const o = smoothstep(0.12 + 0.14 * k, 0.24 + 0.14 * k, q) * out;
          return (
            <g key={k} opacity={o} transform={`translate(${s.x} ${cy - k * s.h}) scale(${s.size})`}>
              <path
                d={s.shape === 'round' ? 'M -0.5 0 A 0.5 0.5 0 1 1 0.5 0 A 0.5 0.5 0 1 1 -0.5 0 Z' : 'M -0.5 0 C -0.5 -0.32 -0.25 -0.34 0 -0.3 C 0.25 -0.34 0.5 -0.32 0.5 0 C 0.5 0.3 0.3 0.32 0.08 0.21 Q 0 0.17 -0.08 0.21 C -0.3 0.32 -0.5 0.3 -0.5 0 Z'}
                fill={C.amberGlow}
                fillOpacity={0.18}
                stroke={C.amberGlow}
                strokeWidth={3 / s.size}
                strokeDasharray={`${8 / s.size} ${6 / s.size}`}
              />
            </g>
          );
        })}
        {/* a bracket from the surface down to the seed */}
        <g opacity={line} stroke={C.amber} strokeWidth={5} strokeLinecap="round">
          <line x1={lx} y1={groundY + 4} x2={lx} y2={lerp(groundY + 4, cy - s.h / 2, smoothstep(0.08, 0.26, q))} />
          <line x1={lx - 12} y1={groundY + 4} x2={lx + 12} y2={groundY + 4} />
          <line x1={lx - 12} y1={cy - s.h / 2} x2={lx + 12} y2={cy - s.h / 2} opacity={smoothstep(0.2, 0.26, q)} />
        </g>
        <Seed x={s.x} y={cy} size={s.size} shape={s.shape} color={s.shape === 'bean' ? '#c08d52' : '#c9a26a'} />
        {/* a dot on the surface right above the seed */}
        <circle cx={s.x} cy={groundY - 2} r={7} fill={C.amberGlow} opacity={(0.4 + 0.5 * glow) * line} />
      </g>
    );
  };
  return (
    <Scene mood="morning" light={{ x: 860, y: 170 }} landscape={false}>
      <Motes count={12} area={[80, 80, 920, 220]} />
      <path d={`M -40 ${groundY - 50} C 200 ${groundY - 110} 420 ${groundY - 60} 640 ${groundY - 90} S 960 ${groundY - 120} 1120 ${groundY - 70} L 1120 ${groundY + 10} L -40 ${groundY + 10} Z`} fill="url(#hillFar)" opacity={0.8} />
      <SoilSection id="sdp" y={groundY} />
      <Worm x={560 + 30 * wave(p, 1)} y={groundY + 330} angle={0.1} phase={p * 3} length={110} width={12} />
      {col(small, 's')}
      {col(big, 'b')}
    </Scene>
  );
};

// ── sowing-sow — seeds into the furrow, soil patted closed, gentle water ─────
// The row slides slowly to the left past three fixed stations (drop, pat,
// water), so the work repeats without ever undoing itself.
export const SowingSow: React.FC = () => {
  const { p } = useLoop();
  const SHIFT = 600;                  // px the soil travels per loop (one texture tile)
  const SP = 200;                     // seed spacing → 3 seeds per loop
  const scroll = SHIFT * p;
  const s = fract(3 * p);             // phase within one seed
  const landX = 800;
  const patX = 480;
  const yBank = 588;                  // top of the far furrow wall
  const yF = 656;                     // furrow bottom
  const yC = 594;                     // closed surface
  const top = (x: number) => lerp(yC, yF, smoothstep(patX - 30, patX + 70, x));
  const seedSize = 38;
  const seedY = yF - 11;
  const handY = 430;
  const fall = clamp01((s - 0.62) / 0.38);
  const patLift = 0.5 + 0.5 * Math.cos(TAU * 6 * p);
  return (
    <Scene mood="morning" light={{ x: 640, y: 170 }} landscape={false}>
      <defs>
        {/* damp soil: strongest at the surface on the left, fading right and downward */}
        <linearGradient id="sw-wet-x" x1="0" y1="0" x2="1080" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.28" stopColor="#ffffff" stopOpacity="0.8" />
          <stop offset="0.38" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="sw-wet-y" x1="0" y1={yC} x2="0" y2={yC + 160} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={C.soilWet} stopOpacity="0.65" />
          <stop offset="1" stopColor={C.soilWet} stopOpacity="0" />
        </linearGradient>
        <mask id="sw-wet-mask" maskUnits="userSpaceOnUse" x="-20" y="0" width="1120" height="1080">
          <rect x={-20} y={0} width={1120} height={1080} fill="url(#sw-wet-x)" />
        </mask>
      </defs>
      <Motes count={10} area={[300, 80, 700, 240]} />
      <path d="M -40 540 C 200 470 420 520 640 490 S 960 460 1120 510 L 1120 600 L -40 600 Z" fill="url(#hillFar)" opacity={0.8} />
      {/* the far wall of the furrow + its grassy edge, sliding with the row */}
      <rect x={-20} y={yBank} width={1120} height={120} fill="#6b4a2a" />
      <rect x={-20} y={yBank} width={1120} height={14} fill="#7d5634" />
      {[0, 1, 2].flatMap(t => Array.from({ length: 16 }, (_, i) => {
        const gx = rand(i + 2600) * 600 + t * 600 - (scroll % 600) - 60;
        const hgt = 14 + rand(i + 2610) * 20;
        const sw = wave(p, 1, rand(i + 2620)) * 4;
        return <path key={`${t}-${i}`} d={`M ${gx} ${yBank + 4} Q ${gx + sw} ${yBank - hgt * 0.6} ${gx + sw * 1.6} ${yBank - hgt}`} stroke={i % 2 ? C.leaf : C.moss} strokeWidth={4} strokeLinecap="round" fill="none" />;
      }))}
      {[0, 1, 2].flatMap(t => Array.from({ length: 14 }, (_, i) => (
        <circle key={`b${t}-${i}`} cx={rand(i + 2630) * 600 + t * 600 - (scroll % 600) - 60} cy={yBank + 20 + rand(i + 2640) * 40} r={2 + rand(i + 2650) * 3} fill="#4a3220" opacity={0.6} />
      )))}
      {/* the soil, cut away along the row */}
      <SoilSection id="sws" y={yC} top={top} scroll={scroll} grass={false} />
      <rect x={-20} y={yC} width={1120} height={160} fill="url(#sw-wet-y)" mask="url(#sw-wet-mask)" />
      {/* the seeds in the row (carried left), visible in the cut */}
      {Array.from({ length: 6 }, (_, j) => {
        const x = landX - SP * (j + s);
        return <Seed key={j} x={x} y={seedY} size={seedSize} rotate={(rand(j + 2660) - 0.5) * 30} shape="bean" color="#c79a5b" />;
      })}
      {/* the next seed: held in the pinch, then dropped */}
      <Seed x={landX} y={lerp(handY + 4, seedY, fall * fall)} size={seedSize} rotate={fall * 120} shape="bean" color="#c79a5b" opacity={smoothstep(0, 0.1, s)} />
      <PinchHand x={landX + 2} y={handY - 4 * bump(s, 0.6, 0.1)} scale={0.72} rub={bump(s, 0.6, 0.12)} />
      {/* the patting hand closes the furrow */}
      <PatHand x={patX - 10} y={yC - 2 - 46 * patLift} scale={0.8} rotate={-3 + 4 * patLift} />
      {/* gentle water on the closed row */}
      <WateringCan x={30} y={300} scale={0.75} rotate={25 + 3 * wave(p, 2)} />
      <Droplets from={{ x: 200, y: 295 }} spread={220} groundY={578} throwX={50} count={10} cycles={2} size={10} />
    </Scene>
  );
};

// ── sowing-done — first sprouts breaking the soil ────────────────────────────
export const SowingDone: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 760, w: 1000 };
  // the poster shows them up
  const q = fract(p + 0.7);
  const spots = [0.14, 0.32, 0.5, 0.68, 0.86];
  return (
    <Scene mood="morning" light={{ x: 780, y: 240 }} overlay={<Chupchu x={220} y={300} size={240} mood="happy" />}>
      <Motes count={20} area={[80, 80, 920, 620]} color="#fff6d8" />
      <SoilBed id="sdb" x={bed.x} y={bed.y} w={bed.w} h={300} />
      {spots.map((u, i) => {
        const at = bedTop(bed.x, bed.y, bed.w, u);
        const g = smoothstep(0.02 + 0.05 * i, 0.5 + 0.05 * i, q) * (1 - smoothstep(0.88, 0.99, q));
        return <Emerging key={i} id={`sde${i}`} x={at.x} y={at.y + 10} grow={g} scale={1.5 + 0.25 * rand(i + 2700)} seed={i} />;
      })}
      {/* small sparkles over the sprouts that are fully open */}
      {spots.map((u, i) => {
        const at = bedTop(bed.x, bed.y, bed.w, u);
        const open = smoothstep(0.42 + 0.05 * i, 0.5 + 0.05 * i, q) * (1 - smoothstep(0.86, 0.92, q));
        const t = fract(p * 2 + i / 5);
        const sx = at.x + 40 * wave(t, 1, i * 0.2);
        const sy = at.y - 190 - 50 * t;
        const sz = 11 * Math.sin(Math.PI * t) * open;
        return <path key={i} d={`M ${sx} ${sy - sz} L ${sx + sz * 0.3} ${sy - sz * 0.3} L ${sx + sz} ${sy} L ${sx + sz * 0.3} ${sy + sz * 0.3} L ${sx} ${sy + sz} L ${sx - sz * 0.3} ${sy + sz * 0.3} L ${sx - sz} ${sy} L ${sx - sz * 0.3} ${sy - sz * 0.3} Z`} fill={C.amberGlow} opacity={0.9} />;
      })}
    </Scene>
  );
};
