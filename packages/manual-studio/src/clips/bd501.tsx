import React from 'react';
import { Scene } from '../kit/Scene';
import { Bucket } from '../kit/Bucket';
import { WaterSurface } from '../kit/Water';
import { Horn, SprayLance } from '../kit/Tools';
import { SoilBed, Motes } from '../kit/Nature';
import { Sun, Moon, LightBeams } from '../kit/Sky';
import { Glint, QuartzDish } from '../kit/Quartz';
import { LeafyPlant, Mist } from '../kit/Plants';
import { PinchHand, bedTop } from '../kit/Garden';
import { Chupchu } from '../kit/Chupchu';
import { C } from '../kit/palette';
import { TAU, bump, fract, lerp, rand, smoothstep, useLoop, wave } from '../kit/loop';

const at = (x: number, y: number, s: number, el: React.ReactNode) => (
  <g transform={`translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})`}>{el}</g>
);

/** A row of leafy plants standing on a SoilBed's top edge. */
const PlantRow: React.FC<{
  id: string; bed: { x: number; y: number; w: number }; spots: number[]; height?: number; glow?: (i: number) => number; light?: -1 | 1;
}> = ({ id, bed, spots, height = 260, glow = () => 0, light = -1 }) => (
  <g>
    {spots.map((u, i) => {
      const b = bedTop(bed.x, bed.y, bed.w, u);
      return (
        <LeafyPlant
          key={i}
          id={`${id}${i}`}
          x={b.x}
          y={b.y + 14}
          height={height * (0.8 + rand(i + 1600) * 0.35)}
          leaves={6 + (i % 3)}
          seed={i * 3 + 1}
          glow={glow(i)}
          light={light}
        />
      );
    })}
  </g>
);

// ── bd501-gather — cow horn, glinting quartz and a bucket of water at dawn ───
export const Bd501Gather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number) => 1 + 0.07 * bump(p, (i + 0.5) / 3, 0.09);
  return (
    <Scene mood="dawn" light={{ x: 690, y: 540 }} sky={<Sun id="gs" cx={690} cy={612} r={70} warm={1} />} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Motes count={12} area={[420, 120, 600, 440]} color="#fff6d8" />
      {/* a wooden plank to lay things on */}
      <g filter="url(#shadow)">
        <path d="M 90 820 L 990 790 L 1010 880 L 70 915 Z" fill={C.woodLight} />
        <path d="M 70 915 L 1010 880 L 1010 905 L 72 940 Z" fill={C.woodDark} />
        {[0.2, 0.45, 0.7].map(u => (
          <path key={u} d={`M ${90 + 900 * u} ${820 - 30 * u} L ${80 + 930 * u} ${915 - 35 * u}`} stroke={C.woodDark} strokeWidth={3} opacity={0.35} />
        ))}
      </g>
      {at(270, 700, pop(0), (
        <Bucket id="gb" cx={270} top={600} width={310} height={215}>
          {rim => (
            <>
              <WaterSurface id="gw" {...rim} spin={0.03} angle={p * TAU * 0.2} rippleCycles={2} arms={0.35} />
              {/* the dawn sky reflected warm on the water */}
              <ellipse cx={rim.cx - rim.rx * 0.25} cy={rim.cy - rim.ry * 0.1} rx={rim.rx * 0.5} ry={rim.ry * 0.45} fill={C.amberGlow} opacity={0.22 + 0.06 * wave(p, 2)} />
              <Glint x={rim.cx - rim.rx * 0.35} y={rim.cy - rim.ry * 0.2} size={20 * bump(p, 0.62, 0.08)} opacity={bump(p, 0.62, 0.08)} />
            </>
          )}
        </Bucket>
      ))}
      {at(560, 790, pop(1), <Horn x={560} y={792} scale={0.95} rotate={-8} />)}
      {at(860, 830, pop(2), <QuartzDish id="gq" x={845} y={842} w={170} />)}
    </Scene>
  );
};

// ── bd501-timing — sunrise over the garden, the moon rising (ascending) ──────
export const Bd501Timing: React.FC = () => {
  const { p } = useLoop();
  // shifted so frame 0 (the poster) shows the sun and moon part-way up
  const q = fract(p + 0.55);
  const ease = 1 - Math.pow(1 - q, 1.6);
  const fade = smoothstep(0, 0.1, q) * (1 - smoothstep(0.86, 1, q));
  const sx = 800 + 20 * q;
  // both start just below the far hill's ridge, so they appear almost at once
  const sy = lerp(690, 240, ease);
  const mq = smoothstep(0, 1, q);
  const mx = 250 + 80 * mq;
  const my = lerp(690, 220, mq);
  const bed = { x: 40, y: 790, w: 1000 };
  const warmth = fade * smoothstep(0.05, 0.6, q);
  return (
    <Scene
      mood="dawn"
      light={{ x: sx, y: Math.max(sy, 420) }}
      sky={
        <>
          {/* the moon's ascending path */}
          <path d="M 240 720 Q 250 420 330 200" stroke="#fdf6e0" strokeWidth={4} strokeDasharray="2 18" strokeLinecap="round" fill="none" opacity={0.6} />
          <Moon id="tm" cx={mx} cy={my} r={50} phase={0.32} opacity={fade} />
          <Sun id="ts" cx={sx} cy={sy} r={78} warm={1 - ease} opacity={fade} />
        </>
      }
    >
      <Motes count={10} area={[80, 120, 920, 420]} color="#fff6d8" />
      <SoilBed id="tb" x={bed.x} y={bed.y} w={bed.w} h={300} />
      <PlantRow id="tp" bed={bed} spots={[0.14, 0.38, 0.62, 0.86]} height={200} light={1} glow={i => 0.5 * warmth * (0.7 + 0.3 * wave(p, 1, i / 4))} />
    </Scene>
  );
};

// ── bd501-dose — a tiny pinch of fine powder into a large bucket of water ───
export const Bd501Dose: React.FC = () => {
  const { p } = useLoop();
  // two pinches per loop; shifted so frame 0 (the poster) shows powder falling
  const u = fract(p * 2 + 0.3);
  const rub = Math.sin(TAU * 8 * p) * bump(u, 0.16, 0.16);
  const pinch = { x: 548, y: 262 };
  const land = { x: 556, y: 636 };
  const grains = Array.from({ length: 64 }, (_, i) => {
    const t = (u - (0.06 + 0.2 * rand(i + 1700))) / 0.3;
    if (t <= 0 || t >= 1) return null;
    const y = lerp(pinch.y + 8, land.y, Math.pow(t, 1.5));
    const x = lerp(pinch.x, land.x, t) + (rand(i + 1710) - 0.5) * (4 + 34 * t);
    const r = 2 + rand(i + 1720) * 2.2;
    const tw = i % 5 === 0 ? Math.max(0, Math.sin(TAU * (12 * p + rand(i + 1730)))) : 0;
    return (
      <g key={i}>
        <circle cx={x} cy={y} r={r} fill="#f7f5ee" opacity={0.95} />
        {tw > 0.3 && <Glint x={x} y={y} size={9 * tw} opacity={tw} />}
      </g>
    );
  });
  return (
    <Scene mood="morning" light={{ x: 820, y: 180 }}>
      <Motes count={10} area={[60, 80, 400, 380]} />
      <Bucket id="db" cx={540} top={600} width={920} height={460} taper={0.8}>
        {rim => {
          const k = rim.ry / rim.rx;
          return (
            <>
              <WaterSurface id="dw" {...rim} spin={0.02} angle={p * TAU * 0.1} rippleCycles={1} arms={0.3} />
              <defs>
                <clipPath id="dw-in"><ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} /></clipPath>
              </defs>
              <g clipPath="url(#dw-in)">
                {/* the powder's faint bloom spreading on the surface */}
                {(() => {
                  const v = (u - 0.4) / 0.55;
                  if (v <= 0 || v >= 1) return null;
                  const r = 20 + 150 * Math.sqrt(v);
                  return <ellipse cx={land.x} cy={land.y} rx={r} ry={r * k} fill="#fbf7ea" opacity={0.35 * Math.sin(Math.PI * v)} filter="url(#soft)" />;
                })()}
                {/* rings where the grains touch the water */}
                {[0, 1, 2].map(j => {
                  const v = (u - 0.42 - j * 0.05) / 0.45;
                  if (v <= 0 || v >= 1) return null;
                  const r = 10 + 190 * v;
                  return <ellipse key={j} cx={land.x} cy={land.y} rx={r} ry={r * k} fill="none" stroke={C.foam} strokeWidth={3} opacity={0.7 * (1 - v)} />;
                })}
              </g>
            </>
          );
        }}
      </Bucket>
      {grains}
      <PinchHand x={pinch.x} y={pinch.y} scale={1.1} rub={rub} />
    </Scene>
  );
};

// ── bd501-mist — a fine mist drifts up and settles over leaves in low light ──
export const Bd501Mist: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 20, y: 800, w: 1040 };
  const nozzle = { x: 840, y: 470 };
  return (
    <Scene mood="dawn" light={{ x: 110, y: 560 }} sky={<Sun id="ms" cx={110} cy={626} r={72} warm={1} />}>
      <LightBeams id="mb" from={{ x: 110, y: 600 }} angle={-4} spread={26} count={5} length={1200} width={70} opacity={0.55} />
      <SoilBed id="mbed" x={bed.x} y={bed.y} w={bed.w} h={300} />
      <PlantRow id="mp" bed={bed} spots={[0.24, 0.42, 0.6, 0.78]} height={230} light={-1} glow={i => 0.22 + 0.1 * wave(p, 1, i / 4)} />
      {/* the mist that has already settled: a soft breathing veil over the leaves */}
      <ellipse cx={560} cy={640} rx={480} ry={110} fill="#fffaf0" opacity={0.2 + 0.07 * wave(p, 1)} filter="url(#softer)" />
      <Mist
        id="mm"
        from={nozzle}
        top={260}
        settleY={600}
        spread={460}
        drift={-360}
        puffs={16}
        drops={90}
        cycles={1}
        light={{ x: 140, y: 600 }}
      />
      {/* the fine spray leaving the nozzle (up and to the left), flickering */}
      <defs>
        <linearGradient id="mm-cone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.85" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g transform={`translate(${nozzle.x} ${nozzle.y}) rotate(${58 + 180})`} filter="url(#soft)" opacity={0.75 + 0.15 * wave(p, 6)}>
        <path d="M 0 -4 L 190 -46 Q 205 0 190 46 L 0 4 Z" fill="url(#mm-cone)" />
      </g>
      <SprayLance x={nozzle.x} y={nozzle.y} rotate={58} length={720} />
    </Scene>
  );
};

// ── bd501-done — the plants glow softly in the morning light ────────────────
export const Bd501Done: React.FC = () => {
  const { p } = useLoop();
  const bed = { x: 40, y: 780, w: 1000 };
  const spots = [0.12, 0.36, 0.6, 0.84];
  return (
    <Scene mood="morning" light={{ x: 180, y: 260 }} overlay={<Chupchu x={830} y={250} size={230} mood="happy" />}>
      <LightBeams id="db" from={{ x: 120, y: 160 }} angle={38} spread={28} count={6} length={1300} width={80} opacity={0.45} />
      <Motes count={22} area={[60, 80, 960, 640]} color="#fff6d8" />
      <SoilBed id="dbed" x={bed.x} y={bed.y} w={bed.w} h={300} />
      <PlantRow id="dp" bed={bed} spots={spots} height={290} light={-1} glow={i => 0.6 + 0.35 * wave(p, 1, i / spots.length)} />
      {/* little glints rising from the leaves */}
      {Array.from({ length: 10 }, (_, i) => {
        const t = fract(p + i / 10);
        const b = bedTop(bed.x, bed.y, bed.w, spots[i % spots.length]);
        const x = b.x + (rand(i + 1800) - 0.5) * 160 + wave(t, 1, rand(i + 1810)) * 20;
        const y = b.y - 120 - t * 260;
        const s = Math.sin(Math.PI * t);
        return <Glint key={i} x={x} y={y} size={18 * s} opacity={0.9 * s} rotate={t * 90} />;
      })}
    </Scene>
  );
};
