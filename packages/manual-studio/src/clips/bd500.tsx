import React from 'react';
import { Scene } from '../kit/Scene';
import { Bucket } from '../kit/Bucket';
import { WaterSurface } from '../kit/Water';
import { StirringStick, Horn, Brush, WateringCan } from '../kit/Tools';
import { Droplets } from '../kit/Droplets';
import { SoilBed, Sprout, Motes } from '../kit/Nature';
import { SunPosition, Moon, CalendarMotif } from '../kit/Sky';
import { Chupchu } from '../kit/Chupchu';
import { C } from '../kit/palette';
import { TAU, bump, fract, rand, smoothstep, useLoop, wave } from '../kit/loop';

// ── bd500-gather — the tools appear one by one, Chupchu watches ─────────────
export const Bd500Gather: React.FC = () => {
  const { p } = useLoop();
  const pop = (i: number, n: number) => 1 + 0.08 * bump(p, (i + 0.5) / n, 0.09);
  const items = 4;
  return (
    <Scene mood="afternoon" light={{ x: 860, y: 200 }} overlay={<Chupchu x={250} y={270} size={250} />}>
      <Motes count={14} area={[80, 120, 920, 560]} />
      {/* a wooden plank to lay things on */}
      <g filter="url(#shadow)">
        <path d="M 90 820 L 990 790 L 1010 880 L 70 915 Z" fill={C.woodLight} />
        <path d="M 70 915 L 1010 880 L 1010 905 L 72 940 Z" fill={C.woodDark} />
        {[0.2, 0.45, 0.7].map(u => (
          <path key={u} d={`M ${90 + 900 * u} ${820 - 30 * u} L ${80 + 930 * u} ${915 - 35 * u}`} stroke={C.woodDark} strokeWidth={3} opacity={0.35} />
        ))}
      </g>
      <g transform={`translate(400 600) scale(${pop(0, items)}) translate(-400 -600)`}>
        <Bucket id="gb" cx={400} top={590} width={270} height={220} />
      </g>
      <g transform={`translate(640 800) scale(${pop(1, items)}) translate(-640 -800)`}>
        <Horn x={640} y={790} scale={1.05} rotate={-8} />
      </g>
      <g transform={`translate(880 760) scale(${pop(2, items)}) translate(-880 -760)`}>
        <WateringCan x={880} y={740} scale={0.8} rotate={-4} />
      </g>
      <g transform={`translate(180 820) scale(${pop(3, items)}) translate(-180 -820)`}>
        <Brush x={185} y={800} rotate={-62} scale={0.9} />
      </g>
    </Scene>
  );
};

// ── bd500-water — rain falls into a warm bucket, steam rises ────────────────
export const Bd500Water: React.FC = () => {
  const { p } = useLoop();
  const cloudX = 540 + wave(p, 1) * 10;
  return (
    <Scene mood="morning" light={{ x: 240, y: 200 }}>
      {/* soft rain cloud */}
      <g filter="url(#soft)" opacity={0.95}>
        {[[-120, 10, 90], [-40, -30, 120], [70, -10, 105], [150, 20, 75]].map(([dx, dy, r], i) => (
          <circle key={i} cx={cloudX + dx} cy={150 + dy} r={r} fill={i % 2 ? '#e9edf0' : '#dfe5ea'} />
        ))}
        <rect x={cloudX - 210} y={150} width={420} height={80} rx={40} fill="#dfe5ea" />
      </g>
      <Bucket id="wb" cx={540} top={600} width={640} height={330}>
        {rim => (
          <>
            <WaterSurface id="ww" {...rim} spin={0.05} angle={p * TAU * 0.25} rippleCycles={3} />
            {/* lukewarm: a faint amber warmth on the surface */}
            <ellipse cx={rim.cx} cy={rim.cy} rx={rim.rx} ry={rim.ry} fill={C.amberGlow} opacity={0.1 + 0.04 * wave(p, 2)} />
          </>
        )}
      </Bucket>
      <Droplets from={{ x: 540, y: 220 }} spread={420} groundY={600} count={18} cycles={3} size={12} color={C.water} />
      {/* steam wisps */}
      {Array.from({ length: 5 }, (_, i) => {
        const t = fract(p * 2 + i / 5);
        const x = 380 + i * 80 + wave(t, 1, rand(i)) * 26;
        const y = 590 - t * 180;
        return (
          <path
            key={i}
            d={`M ${x} ${y} q -26 -22 0 -46 q 24 -22 0 -46`}
            stroke="#ffffff"
            strokeWidth={9}
            strokeLinecap="round"
            fill="none"
            filter="url(#soft)"
            opacity={0.35 * Math.sin(Math.PI * t)}
          />
        );
      })}
    </Scene>
  );
};

// ── bd500-stir — vortex forms, deepens, breaks into chaos, re-forms the other way
/** One half-cycle (one direction): build slowly, hold deep, break fast. */
function halfCycle(u: number) {
  return smoothstep(0.04, 0.72, u) * (1 - smoothstep(0.8, 1.0, u));
}
export function stirSpin(p: number) {
  return p < 0.5 ? halfCycle(p * 2) : -halfCycle(p * 2 - 1);
}

export const Bd500Stir: React.FC = () => {
  const { p, frame, dur } = useLoop();
  const spin = stirSpin(p);
  const chaos = Math.pow(1 - Math.abs(spin), 3);
  // Rotation = integral of spin. The two halves cancel, so it returns to 0 → seamless.
  let angle = 0;
  for (let i = 0; i < frame; i++) angle += stirSpin(i / dur) * 0.16;

  return (
    <Scene mood="afternoon" light={{ x: 860, y: 160 }}>
      <Motes count={10} area={[60, 80, 960, 300]} />
      <Bucket id="sb" cx={540} top={470} width={900} height={520} taper={0.8}>
        {rim => {
          const sa = angle * 1.05 + (chaos * 0.4 * Math.sin(TAU * 6 * p));
          const sx = rim.cx + rim.rx * 0.5 * Math.cos(sa);
          const sy = rim.cy + rim.ry * 0.5 * Math.sin(sa);
          return (
            <>
              <WaterSurface id="sw" {...rim} spin={spin} angle={angle} chaos={chaos} rippleCycles={2} />
              <StirringStick x={sx} y={sy} lean={-0.3 + 0.12 * Math.cos(sa)} length={520} />
            </>
          );
        }}
      </Bucket>
    </Scene>
  );
};

// ── bd500-timing — the sun lowers into the afternoon, the moon descends ─────
export const Bd500Timing: React.FC = () => {
  const { p } = useLoop();
  const fade = smoothstep(0, 0.1, p) * (1 - smoothstep(0.88, 1, p));
  const t = 0.1 + 0.8 * p;
  const mx = 210 + 140 * p;
  const my = 210 + 260 * Math.pow(p, 1.1);
  return (
    <Scene mood="dusk" light={{ x: 560 + 360 * t, y: 260 + 300 * t }}>
      <SunPosition t={t} horizonY={640} opacity={fade} />
      {/* the moon's descending path */}
      <path d="M 200 190 Q 260 330 360 500" stroke="#fdf6e0" strokeWidth={4} strokeDasharray="2 18" strokeLinecap="round" fill="none" opacity={0.55} />
      <Moon id="tm" cx={mx} cy={my} r={62} phase={0.64} opacity={fade} />
      <g transform="translate(0 0)">
        <CalendarMotif x={560} y={600} w={340} highlight={17} />
      </g>
    </Scene>
  );
};

// ── bd500-spray — big drops flicked from a brush onto the soil ──────────────
export const Bd500Spray: React.FC = () => {
  const { p } = useLoop();
  const flick = wave(p, 2);
  const brushRot = -38 + flick * 16;
  return (
    <Scene mood="afternoon" light={{ x: 900, y: 330 }} landscape>
      <SunPosition t={0.55} horizonY={700} opacity={0.9} r={64} />
      <SoilBed id="sp" x={40} y={700} w={1000} h={300} />
      <Droplets from={{ x: 330, y: 420 }} spread={560} groundY={760} throwX={300} count={16} cycles={2} size={20} />
      <Brush x={260} y={470} rotate={brushRot} scale={1.25} />
      <Motes count={12} area={[500, 100, 520, 500]} />
    </Scene>
  );
};

// ── bd500-done — Chupchu is happy, a sprout grows ───────────────────────────
export const Bd500Done: React.FC = () => {
  const { p } = useLoop();
  const grow = smoothstep(0.04, 0.5, p) * (1 - smoothstep(0.9, 1, p));
  return (
    <Scene mood="morning" light={{ x: 760, y: 240 }} overlay={<Chupchu x={300} y={360} size={300} mood="happy" />}>
      <Motes count={20} area={[80, 80, 920, 600]} color="#fff6d8" />
      <SoilBed id="dn" x={40} y={720} w={1000} h={280} />
      <Sprout x={690} y={770} grow={grow} scale={1.6} />
      <Sprout x={880} y={790} grow={Math.max(0, grow - 0.25) / 0.75} scale={0.9} />
    </Scene>
  );
};
