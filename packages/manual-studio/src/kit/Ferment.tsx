import React from 'react';
import { C } from './palette';
import { TAU, clamp01, lerp, rand, smoothstep, useLoop, wave } from './loop';
import { mixColor } from './GreenManure';
import { BroadLeaf, Foam } from './Tea';

// ── Fermented plant feeds (nettle, comfrey …): nettle leaves and sprigs, work
//    gloves, shears, a bucket lid, a leaf heap, a darkening brew surface, a cup,
//    a big open watering can and a lush leaf rosette ─────────────────────────────

/** Nettle greens, plus the browns a leaf turns as it ferments. */
export const NETTLE = {
  deep: '#24401b',
  leaf: '#3d6a2a',
  light: '#73a046',
  stem: '#4a6127',
  hair: '#eef3d6',
  wilt: '#5e4d22',
  wiltLight: '#857036',
  wiltDeep: '#2e2410',
};

/** Brew colours: fresh (olive green) → fermented (very dark brown). */
export const BREW = {
  fresh: { edge: '#94a05a', mid: '#6f7c3c', centre: '#4f5a27' },
  dark: { edge: '#5b4626', mid: '#38291a', centre: '#1b130a' },
  stream: '#2c1d0d',
};

const pt = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** The serrated blade outline: base at (0, 0), tip at (0, -L), half width W. */
function nettleBlade(L: number, W: number, teeth = 8) {
  const N = teeth * 2;
  const right: [number, number][] = [[W * 0.28, L * 0.03]];
  for (let k = 1; k < N; k++) {
    const s = k / N;
    let w = W * Math.sin(Math.PI * Math.pow(s, 0.68));
    let y = -L * s;
    if (s > 0.05 && s < 0.95) {
      if (k % 2 === 1) y -= (L / N) * 0.5; // tooth tips lean toward the tip
      else w *= 0.82; // notches
    }
    right.push([w, y]);
  }
  const r = right.map(([x, y]) => `L ${pt(x, y)}`).join(' ');
  const l = [...right].reverse().map(([x, y]) => `L ${pt(-x, y)}`).join(' ');
  const half = `M 0 0 ${[...right].map(([x, y]) => `L ${pt(-x, y)}`).join(' ')} L 0 ${-L} Z`;
  return { full: `M 0 0 ${r} L 0 ${-L} ${l} Z`, half, tips: right.filter((_, i) => i % 2 === 1) };
}

/**
 * A stinging-nettle leaf in its own frame: the stalk starts at (0, 0) and the
 * blade points up (−y). Heart-shaped base, saw-toothed edge, deep-set veins and
 * fine pale hairs. wilt: 0 fresh green … 1 limp brown (fermenting).
 */
export const NettleLeaf: React.FC<{ L: number; W?: number; stalk?: number; wilt?: number; hairs?: boolean; lit?: -1 | 1; opacity?: number }> = ({
  L, W = L * 0.5, stalk = L * 0.2, wilt = 0, hairs = true, lit = -1, opacity = 1,
}) => {
  const b = nettleBlade(L, W, L > 60 ? 8 : 6);
  const base = mixColor(NETTLE.leaf, NETTLE.wilt, wilt);
  const light = mixColor(NETTLE.light, NETTLE.wiltLight, wilt);
  const deep = mixColor(NETTLE.deep, NETTLE.wiltDeep, wilt);
  return (
    <g opacity={opacity}>
      <line x1={0} y1={0} x2={0} y2={-stalk - 2} stroke={mixColor(NETTLE.stem, NETTLE.wiltDeep, wilt)} strokeWidth={Math.max(1.5, L * 0.045)} strokeLinecap="round" />
      <g transform={`translate(0 ${-stalk})`}>
        <path d={b.full} fill={base} />
        <path d={b.half} fill={light} opacity={0.5} transform={lit > 0 ? 'scale(-1 1)' : undefined} />
        {/* deep-set side veins: a dark groove with a pale ridge beside it */}
        {Array.from({ length: 5 }, (_, i) => {
          const s0 = 0.1 + i * 0.15;
          const s1 = s0 + 0.2;
          const reach = W * 0.8 * Math.sin(Math.PI * Math.pow(Math.min(0.98, s1), 0.68));
          return [-1, 1].map(sd => {
            const d = `M 0 ${-L * s0} Q ${sd * reach * 0.45} ${-L * (s0 + 0.03)} ${sd * reach} ${-L * s1}`;
            return (
              <g key={`${i}${sd}`} fill="none" strokeLinecap="round">
                <path d={d} stroke={deep} strokeWidth={Math.max(1, L * 0.022)} opacity={0.6} />
                <path d={d} stroke="#ffffff" strokeWidth={Math.max(0.6, L * 0.01)} opacity={0.16 * (1 - wilt)} transform={`translate(0 ${-L * 0.018})`} />
              </g>
            );
          });
        })}
        <path d={`M 0 0 Q ${W * 0.04} ${-L * 0.5} 0 ${-L * 0.94}`} stroke={mixColor('#b9d28a', NETTLE.wiltLight, wilt)} strokeWidth={Math.max(1, L * 0.02)} fill="none" opacity={0.7} />
        {/* stinging hairs on the teeth */}
        {hairs && L > 30 && b.tips.map(([x, y], i) => i % 2 === 0 && (
          <g key={i} stroke={NETTLE.hair} strokeWidth={1.2} opacity={0.55 * (1 - wilt)}>
            <line x1={x} y1={y} x2={x + L * 0.05} y2={y - L * 0.03} />
            <line x1={-x} y1={y} x2={-x - L * 0.05} y2={y - L * 0.03} />
          </g>
        ))}
      </g>
    </g>
  );
};

/**
 * A pair of opposite nettle leaves at one point of a stem. angle: the stem's
 * direction at that point (deg, 0 = up). spread: angle of each leaf off the stem.
 */
export const NettleNode: React.FC<{ x: number; y: number; angle?: number; L: number; spread?: number; wilt?: number; seed?: number }> = ({
  x, y, angle = 0, L, spread = 58, wilt = 0, seed = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${angle})`}>
    {[-1, 1].map(sd => (
      <g key={sd} transform={`rotate(${sd * (spread + (rand(seed * 3 + sd + 9000) - 0.5) * 12)})`}>
        <NettleLeaf L={L * (0.92 + rand(seed * 3 + sd + 9010) * 0.16)} wilt={wilt} lit={sd < 0 ? -1 : 1} />
      </g>
    ))}
    <circle cx={0} cy={0} r={Math.max(2, L * 0.05)} fill={mixColor(NETTLE.stem, NETTLE.wiltDeep, wilt)} />
  </g>
);

/**
 * A nettle shoot: a hairy square stem with opposite leaf pairs that get smaller
 * toward the tip, a tuft of young leaves on top and (optionally) dangling
 * green flower strings. (x, y) = the stem's base; angle (deg, 0 = up).
 * sway: how far the tip bends (px).
 */
export const NettleSprig: React.FC<{
  x: number; y: number; angle?: number; length?: number; nodes?: number; leaf?: number; sway?: number; seed?: number; wilt?: number; catkins?: boolean;
}> = ({ x, y, angle = 0, length = 320, nodes = 4, leaf = 100, sway = 0, seed = 0, wilt = 0, catkins = true }) => {
  const bend = (rand(seed + 9100) - 0.5) * 40 + sway;
  const at = (s: number) => ({ x: bend * s * s, y: -length * s });
  const dirAt = (s: number) => (Math.atan2(2 * bend * s, length) * 180) / Math.PI;
  const stem = mixColor(NETTLE.stem, NETTLE.wiltDeep, wilt);
  const tip = at(1);
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle})`}>
      <path d={`M 0 0 Q ${bend * 0.5} ${-length * 0.5} ${tip.x} ${tip.y}`} stroke={stem} strokeWidth={Math.max(3, leaf * 0.07)} strokeLinecap="round" fill="none" />
      {/* hairs along the stem */}
      {Array.from({ length: 12 }, (_, i) => {
        const s = (i + 0.5) / 12;
        const q = at(s);
        const sd = i % 2 ? 1 : -1;
        return <line key={i} x1={q.x} y1={q.y} x2={q.x + sd * leaf * 0.06} y2={q.y - leaf * 0.05} stroke={NETTLE.hair} strokeWidth={1.2} opacity={0.5 * (1 - wilt)} />;
      })}
      {Array.from({ length: nodes }, (_, j) => {
        const s = 0.2 + (0.66 * j) / Math.max(1, nodes - 1);
        const q = at(s);
        const L = leaf * (1 - 0.42 * s);
        // every other pair faces the viewer, so it looks narrower
        const turned = j % 2 === 1;
        return (
          <g key={j}>
            {catkins && s < 0.7 && Array.from({ length: 3 }, (_, k) => {
              const sd = k === 1 ? -1 : 1;
              const len = leaf * (0.45 + rand(seed * 10 + j * 3 + k + 9120) * 0.25);
              const ex = q.x + sd * leaf * (0.12 + 0.1 * k);
              return (
                <g key={k} opacity={1 - wilt * 0.5}>
                  <path d={`M ${q.x} ${q.y} Q ${ex} ${q.y + len * 0.2} ${ex + sd * 4} ${q.y + len}`} stroke="#9bb05a" strokeWidth={2.5} fill="none" strokeLinecap="round" />
                  {Array.from({ length: 5 }, (_, m) => (
                    <circle key={m} cx={lerp(q.x, ex + sd * 4, 0.3 + m * 0.17)} cy={q.y + len * (0.3 + m * 0.17)} r={2.6} fill="#b7c77a" />
                  ))}
                </g>
              );
            })}
            <g transform={`translate(${q.x} ${q.y}) scale(${turned ? 0.78 : 1} 1) translate(${-q.x} ${-q.y})`}>
              <NettleNode x={q.x} y={q.y} angle={dirAt(s)} L={L} spread={turned ? 48 : 62} wilt={wilt} seed={seed * 10 + j} />
            </g>
          </g>
        );
      })}
      {/* the young tip */}
      <g transform={`translate(${tip.x} ${tip.y}) rotate(${dirAt(1)})`}>
        {[-1, 1].map(sd => (
          <g key={sd} transform={`rotate(${sd * 22})`}><NettleLeaf L={leaf * 0.36} wilt={wilt} hairs={false} /></g>
        ))}
        <NettleLeaf L={leaf * 0.24} wilt={wilt} hairs={false} />
      </g>
    </g>
  );
};

const GLOVE = { body: '#d6b07a', shade: '#ae8650', seam: '#8a6236', cuff: '#efe1bf' };

/**
 * A leather work glove lying flat, seen from above: fingers toward −y, the
 * cuff (with an amber band) toward +y. (x, y) = the middle of the palm.
 * flip mirrors it (the other hand).
 */
export const WorkGlove: React.FC<{ x: number; y: number; rotate?: number; scale?: number; flip?: boolean }> = ({ x, y, rotate = 0, scale = 1, flip = false }) => {
  const fingers = [
    { fx: -36, len: 74, a: -9 },
    { fx: -12, len: 92, a: -3 },
    { fx: 12, len: 88, a: 3 },
    { fx: 35, len: 70, a: 10 },
  ];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${flip ? -scale : scale} ${scale})`} filter="url(#shadow)">
      {fingers.map((f, i) => {
        const r = (f.a * Math.PI) / 180;
        const ex = f.fx + Math.sin(r) * f.len;
        const ey = -36 - Math.cos(r) * f.len;
        return (
          <g key={i} strokeLinecap="round">
            <line x1={f.fx} y1={-30} x2={ex} y2={ey} stroke={GLOVE.body} strokeWidth={27} />
            <line x1={f.fx + 7} y1={-30} x2={ex + 6} y2={ey + 2} stroke={GLOVE.shade} strokeWidth={6} opacity={0.5} />
            <line x1={lerp(f.fx, ex, 0.55) - 9} y1={lerp(-30, ey, 0.55)} x2={lerp(f.fx, ex, 0.55) + 9} y2={lerp(-30, ey, 0.55) + 1} stroke={GLOVE.seam} strokeWidth={2} opacity={0.5} />
          </g>
        );
      })}
      {/* thumb */}
      <line x1={-44} y1={12} x2={-94} y2={-38} stroke={GLOVE.body} strokeWidth={29} strokeLinecap="round" />
      <line x1={-50} y1={20} x2={-96} y2={-30} stroke={GLOVE.shade} strokeWidth={6} strokeLinecap="round" opacity={0.45} />
      {/* palm */}
      <rect x={-58} y={-52} width={116} height={112} rx={38} fill={GLOVE.body} />
      <path d="M 10 50 C 40 40 54 10 54 -20" stroke={GLOVE.shade} strokeWidth={10} fill="none" opacity={0.4} strokeLinecap="round" />
      <path d="M -40 -40 C -10 -48 20 -48 44 -40" stroke={GLOVE.seam} strokeWidth={2.5} fill="none" opacity={0.5} />
      {/* cuff */}
      <path d="M -60 46 L 60 46 L 76 140 Q 0 150 -76 140 Z" fill={GLOVE.cuff} />
      <path d="M -63 64 L 63 64 L 66 80 L -66 80 Z" fill={C.amber} />
      <path d="M -76 140 Q 0 150 76 140" stroke="#cdbb92" strokeWidth={5} fill="none" />
      {[-40, -10, 20, 50].map(fx => <line key={fx} x1={fx} y1={90} x2={fx * 1.15} y2={136} stroke="#d8c7a0" strokeWidth={2} />)}
    </g>
  );
};

const SLEEVE = { body: '#a65f3f', shade: '#7e432b', fold: '#c27a55' };

/**
 * A gloved fist gripping a horizontal stem at (x, y), seen from the side: the
 * back of the hand above, four curled fingers in front of the stem, the thumb
 * over it, then the glove's cuff and a shirt sleeve reaching toward `arm`
 * (relative to the fist; put it outside the frame).
 */
export const GloveFist: React.FC<{ x: number; y: number; scale?: number; rotate?: number; arm?: { x: number; y: number } }> = ({
  x, y, scale = 1, rotate = 0, arm = { x: -230, y: 360 },
}) => {
  const dx = arm.x + 40;
  const dy = arm.y - 30;
  const len = Math.hypot(dx, dy);
  const turn = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    {/* forearm, drawn along +x from the wrist: sleeve, then the glove cuff */}
    <g transform={`translate(-40 30) rotate(${turn})`}>
      <path d={`M 104 -45 C ${len * 0.5} -56 ${len * 0.75} -74 ${len} -82 L ${len} 82 C ${len * 0.75} 74 ${len * 0.5} 56 104 45 Z`} fill={SLEEVE.body} />
      <path d={`M 104 -45 C ${len * 0.5} -56 ${len * 0.75} -74 ${len} -82 L ${len} -40 C ${len * 0.6} -30 220 -22 104 -20 Z`} fill={SLEEVE.shade} opacity={0.55} />
      {[168, 232].map(u => <path key={u} d={`M ${u} -34 Q ${u + 26} 4 ${u + 6} 38`} stroke={SLEEVE.fold} strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.7} />)}
      <rect x={96} y={-52} width={28} height={104} rx={12} fill={SLEEVE.shade} />
      <path d="M -6 -36 L 110 -47 Q 120 0 110 47 L -6 36 Z" fill={GLOVE.cuff} />
      <path d="M 56 -42 L 76 -44 Q 84 0 76 44 L 56 42 Z" fill={C.amber} />
    </g>
    {/* back of the hand */}
    <ellipse cx={-14} cy={-30} rx={70} ry={46} fill={GLOVE.body} transform="rotate(-10 -14 -30)" />
    <path d="M -70 -40 C -40 -70 20 -76 50 -52" stroke="#e8c896" strokeWidth={8} fill="none" opacity={0.6} strokeLinecap="round" />
    {/* thumb over the stem */}
    <path d="M -56 -20 C -20 -30 20 -26 52 -14" stroke={GLOVE.body} strokeWidth={30} strokeLinecap="round" fill="none" />
    <path d="M -50 -8 C -16 -16 20 -12 48 -2" stroke={GLOVE.shade} strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.5} />
    {/* curled fingers in front of the stem */}
    {[-46, -16, 14, 42].map((fx, i) => (
      <g key={i}>
        <rect x={fx - 15} y={-4 + i * 2} width={30} height={52 - i * 4} rx={14} fill={GLOVE.body} />
        <rect x={fx + 6} y={-2 + i * 2} width={8} height={46 - i * 4} rx={4} fill={GLOVE.shade} opacity={0.45} />
      </g>
    ))}
  </g>
  );
};

/**
 * Garden shears / scissors. (x, y) = the pivot; the blades point along +x
 * (then `rotate`, deg). open: half-angle between the blades (deg, 0 = closed).
 */
export const Shears: React.FC<{ x: number; y: number; rotate?: number; open?: number; scale?: number }> = ({ x, y, rotate = 0, open = 0, scale = 1 }) => {
  const piece = (sd: 1 | -1) => (
    <g transform={`rotate(${-sd * open}) scale(1 ${sd})`}>
      {/* handle + loop */}
      <path d="M 6 -2 L -96 -20" stroke={C.amber} strokeWidth={17} strokeLinecap="round" />
      <ellipse cx={-128} cy={-30} rx={34} ry={24} fill="none" stroke={C.amber} strokeWidth={15} transform="rotate(-12 -128 -30)" />
      <path d="M 0 -6 L -92 -24" stroke="#ffd58a" strokeWidth={4} strokeLinecap="round" opacity={0.6} />
      {/* blade: curved back, straight cutting edge on the inside */}
      <path d="M -10 -11 C 50 -16 120 -12 176 1 C 120 4 50 6 -10 6 Z" fill="#c6ccd1" />
      <path d="M -6 -9 C 50 -14 118 -10 172 0" stroke="#8a9197" strokeWidth={3} fill="none" />
      <path d="M 0 4 L 170 2" stroke="#f2f5f7" strokeWidth={3} strokeLinecap="round" opacity={0.9} />
    </g>
  );
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
      {piece(-1)}
      {piece(1)}
      <circle cx={0} cy={0} r={11} fill="#6f6a62" />
      <circle cx={0} cy={0} r={4.5} fill={C.amberGlow} />
    </g>
  );
};

/**
 * A wooden lid for a `Bucket` with the same cx / top / width: a plank disc with
 * a thickness and a knob. lift raises it off the rim (px); tilt (deg) cocks it.
 */
export const BucketLid: React.FC<{ id: string; cx: number; top: number; width: number; lift?: number; tilt?: number; thickness?: number }> = ({
  id, cx, top, width, lift = 0, tilt = 0, thickness = 18,
}) => {
  const rx = width / 2 + 6;
  const ry = width * 0.2 + 2;
  const cy = top - lift - thickness;
  const side = `M ${cx - rx} ${cy} L ${cx - rx} ${cy + thickness} A ${rx} ${ry} 0 0 0 ${cx + rx} ${cy + thickness} L ${cx + rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx - rx} ${cy} Z`;
  return (
    <g transform={`rotate(${tilt} ${cx} ${cy + thickness})`} filter="url(#shadow)">
      <defs>
        <linearGradient id={`${id}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c99a62" />
          <stop offset="0.6" stopColor={C.woodLight} />
          <stop offset="1" stopColor={C.wood} />
        </linearGradient>
        <clipPath id={`${id}-clip`}><ellipse cx={cx} cy={cy} rx={rx} ry={ry} /></clipPath>
      </defs>
      <path d={side} fill={C.woodDark} />
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id}-top)`} />
      <g clipPath={`url(#${id}-clip)`}>
        {[-0.5, 0, 0.5].map(u => (
          <line key={u} x1={cx + u * rx - ry * 0.6} y1={cy - ry} x2={cx + u * rx + ry * 0.6} y2={cy + ry} stroke={C.woodDark} strokeWidth={3} opacity={0.4} />
        ))}
      </g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#d9ad73" strokeWidth={3} opacity={0.6} />
      {/* the knob */}
      <ellipse cx={cx} cy={cy + 4} rx={rx * 0.22} ry={ry * 0.22} fill="#2a1708" opacity={0.3} />
      <path d={`M ${cx - rx * 0.16} ${cy} L ${cx - rx * 0.13} ${cy - 22} L ${cx + rx * 0.13} ${cy - 22} L ${cx + rx * 0.16} ${cy} Z`} fill={C.woodDark} />
      <ellipse cx={cx} cy={cy - 22} rx={rx * 0.13} ry={ry * 0.12} fill="#c08a52" />
    </g>
  );
};

/** Chopped leaves heaped in a bucket: pass Bucket's inner rim. */
export const LeafHeap: React.FC<{ rim: { cx: number; cy: number; rx: number; ry: number }; heap?: number; count?: number; leaf?: number; seed?: number; wilt?: number }> = ({
  rim, heap = 40, count = 40, leaf = 80, seed = 0, wilt = 0,
}) => {
  const { cx, cy, rx, ry } = rim;
  const items = Array.from({ length: count }, (_, i) => {
    const k = seed * 100 + i;
    const a = rand(k + 9200) * TAU;
    const d = Math.sqrt(rand(k + 9210)) * 0.78;
    const by = cy + Math.sin(a) * ry * d;
    return { i, x: cx + Math.cos(a) * rx * d, by, y: by - heap * (1 - d * d), rot: rand(k + 9220) * 360, s: 0.7 + rand(k + 9230) * 0.5, w: wilt * (0.7 + 0.3 * rand(k + 9240)) };
  }).sort((a, b) => a.by - b.by);
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="#1c2712" />
      <ellipse cx={cx} cy={cy - heap * 0.5} rx={rx * 0.8} ry={ry * 0.7 + heap * 0.4} fill={mixColor(NETTLE.deep, NETTLE.wiltDeep, wilt)} opacity={0.9} />
      {items.map(it => (
        <g key={it.i} transform={`translate(${it.x} ${it.y}) scale(1 0.62) rotate(${it.rot})`}>
          <NettleLeaf L={leaf * it.s} wilt={it.w} hairs={false} />
        </g>
      ))}
    </g>
  );
};

/**
 * A fermenting brew in a bucket, seen from above: pass Bucket's inner rim.
 * dark: 0 fresh olive-green … 1 near-black brown. Leaves float on top and
 * sink (fading below the surface) as `sink` rises. angle: rotation of the
 * floating bits (radians; for stirring). swirl: how visible the stir lines are.
 */
export const BrewSurface: React.FC<{
  id: string; cx: number; cy: number; rx: number; ry: number; dark: number; sink?: number; angle?: number; swirl?: number; leaves?: number; seed?: number; froth?: number;
}> = ({ id, cx, cy, rx, ry, dark, sink = dark, angle = 0, swirl = 0, leaves = 18, seed = 0, froth = dark }) => {
  const d = clamp01(dark);
  const col = (k: 'edge' | 'mid' | 'centre') => mixColor(BREW.fresh[k], BREW.dark[k], d);
  const k = ry / rx;
  return (
    <g>
      <defs>
        <clipPath id={`${id}-clip`}><ellipse cx={cx} cy={cy} rx={rx} ry={ry} /></clipPath>
        <radialGradient id={`${id}-body`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor={col('centre')} />
          <stop offset="0.65" stopColor={col('mid')} />
          <stop offset="1" stopColor={col('edge')} />
        </radialGradient>
      </defs>
      <g clipPath={`url(#${id}-clip)`}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${id}-body)`} />
        {Array.from({ length: leaves }, (_, i) => {
          const s = seed * 100 + i;
          const r = Math.sqrt(rand(s + 9300)) * 0.86;
          const th = rand(s + 9310) * TAU + angle;
          const x = cx + Math.cos(th) * rx * r;
          const y = cy + Math.sin(th) * ry * r;
          const rot = rand(s + 9320) * 360 + (angle * 180) / Math.PI;
          const th0 = 0.15 + 0.65 * rand(s + 9330);
          const up = 1 - smoothstep(th0, th0 + 0.22, sink);
          const L = rx * (0.13 + rand(s + 9340) * 0.1);
          const w = clamp01(d * 1.3 - 0.1 + rand(s + 9350) * 0.2);
          return (
            <g key={i} transform={`translate(${x} ${y}) scale(1 ${k * 1.6}) rotate(${rot})`}>
              {up < 0.99 && <g opacity={0.35 * (1 - up) * (1 - d * 0.7)} filter="url(#soft)"><NettleLeaf L={L} wilt={1} hairs={false} /></g>}
              {up > 0.01 && <NettleLeaf L={L} wilt={w} hairs={false} opacity={up} />}
            </g>
          );
        })}
        {/* stir lines: a loose spiral turning with the liquid */}
        {swirl > 0.01 && Array.from({ length: 4 }, (_, i) => {
          const a0 = angle * 1.4 + (i / 4) * TAU;
          let dd = '';
          for (let j = 0; j <= 24; j++) {
            const u = j / 24;
            const th = a0 + u * 2.2;
            const r = rx * (0.25 + 0.6 * u);
            dd += `${j ? 'L' : 'M'} ${pt(cx + Math.cos(th) * r, cy + Math.sin(th) * r * k)} `;
          }
          return <path key={i} d={dd} stroke={mixColor('#d9d2a8', '#8a7350', d)} strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.45 * swirl} />;
        })}
        {/* a little froth along the edge */}
        <Foam cx={cx + rx * 0.05} cy={cy} rx={rx * 0.98} ry={ry * 0.95} amount={0.15 + 0.45 * clamp01(froth)} count={70} size={rx * 0.022} seed={seed + 4} tint={mixColor('#e6e2bf', '#b59d6e', d)} />
        {/* a dark ring at the wall, sheen of the sky */}
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#120c05" strokeWidth={10} opacity={0.35} />
        <ellipse cx={cx - rx * 0.3} cy={cy - ry * 0.42} rx={rx * 0.5} ry={ry * 0.3} fill="#ffffff" opacity={0.08 + 0.06 * (1 - d)} filter="url(#softer)" />
      </g>
    </g>
  );
};

/** Where a Cup's pouring lip is, for a cup drawn at (x, y) with rotate / scale. */
export function cupLip(x: number, y: number, rotate: number, scale = 1) {
  const a = (rotate * Math.PI) / 180;
  const lx = -58;
  const ly = -110;
  return { x: x + (lx * Math.cos(a) - ly * Math.sin(a)) * scale, y: y + (lx * Math.sin(a) + ly * Math.cos(a)) * scale };
}

/**
 * A small cream enamel cup with an amber rim. (x, y) = the middle of its base.
 * fill: 0 empty … 1 full (the liquid shows in the mouth while upright). It pours
 * from its left lip when rotated negative (see cupLip).
 */
export const Cup: React.FC<{ id: string; x: number; y: number; rotate?: number; scale?: number; fill?: number; liquid?: string }> = ({
  id, x, y, rotate = 0, scale = 1, fill = 1, liquid = BREW.stream,
}) => {
  const up = clamp01(Math.cos((rotate * Math.PI) / 180) * 1.6 - 0.3);
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d9ccb0" />
          <stop offset="0.35" stopColor="#fbf4e4" />
          <stop offset="1" stopColor="#c9b994" />
        </linearGradient>
      </defs>
      <path d="M 54 -90 C 104 -92 108 -28 50 -30" stroke="#e9dfc8" strokeWidth={15} fill="none" strokeLinecap="round" />
      <path d="M 54 -90 C 104 -92 108 -28 50 -30" stroke="#bfae88" strokeWidth={4} fill="none" strokeLinecap="round" opacity={0.6} />
      <path d="M -60 -110 L -50 -8 Q -48 0 -38 0 L 38 0 Q 48 0 50 -8 L 60 -110 Z" fill={`url(#${id}-body)`} />
      <path d="M -50 -8 Q -48 0 -38 0 L 38 0 Q 48 0 50 -8" stroke={C.amber} strokeWidth={5} fill="none" />
      <ellipse cx={0} cy={-110} rx={60} ry={14} fill="#4a3824" />
      {fill > 0.02 && <ellipse cx={0} cy={-108 + 8 * (1 - fill)} rx={54 - 6 * (1 - fill)} ry={11} fill={liquid} opacity={up} />}
      {fill > 0.02 && <ellipse cx={-14} cy={-111 + 8 * (1 - fill)} rx={20} ry={3} fill="#ffffff" opacity={0.25 * up} />}
      <ellipse cx={0} cy={-110} rx={60} ry={14} fill="none" stroke={C.amber} strokeWidth={6} />
      <rect x={-48} y={-96} width={12} height={78} rx={6} fill="#ffffff" opacity={0.35} />
    </g>
  );
};

/** The fill opening of an OpenCan drawn at (x, y) with `scale` (its liquid ellipse). */
export function openCanMouth(x: number, y: number, scale = 1) {
  return { cx: x - 60 * scale, cy: y - 318 * scale, rx: 66 * scale, ry: 17 * scale };
}

/**
 * A big watering can seen from the side, with an open fill hole on top (the
 * liquid inside shows in it), a back handle, a top handle and a long spout with
 * a rose. (x, y) = the middle of its base. liquid: colour in the opening.
 */
export const OpenCan: React.FC<{ id: string; x: number; y: number; scale?: number; liquid?: string }> = ({ id, x, y, scale = 1, liquid = C.water }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <defs>
      <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#3f6470" />
        <stop offset="0.3" stopColor="#7fb0bc" />
        <stop offset="0.55" stopColor="#5f8f9b" />
        <stop offset="1" stopColor="#355661" />
      </linearGradient>
      <linearGradient id={`${id}-spout`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#6c9aa6" />
        <stop offset="1" stopColor="#3d606b" />
      </linearGradient>
      <radialGradient id={`${id}-liq`} cx="0.45" cy="0.45" r="0.6">
        <stop offset="0" stopColor={mixColor(liquid, '#ffffff', 0.18)} />
        <stop offset="1" stopColor={mixColor(liquid, '#0d1a22', 0.35)} />
      </radialGradient>
    </defs>
    <g filter="url(#shadow)">
      {/* spout + rose */}
      <path d="M 140 -70 L 348 -366 L 372 -350 L 166 -24 Z" fill={`url(#${id}-spout)`} />
      <g transform="translate(362 -360) rotate(-56)">
        <path d="M -14 -10 L -14 10 L 26 30 L 26 -30 Z" fill="#46707c" />
        <ellipse cx={28} cy={0} rx={10} ry={32} fill="#2f4c55" />
        {[-18, -6, 6, 18].map(h => <circle key={h} cx={29} cy={h} r={2.5} fill="#9fc3cc" />)}
      </g>
      {/* back handle */}
      <path d="M -170 -250 C -262 -236 -262 -86 -170 -70" stroke="#46707c" strokeWidth={24} fill="none" strokeLinecap="round" />
      {/* body */}
      <path d="M -170 -300 L -170 0 A 170 38 0 0 0 170 0 L 170 -300 A 170 38 0 0 1 -170 -300 Z" fill={`url(#${id}-body)`} />
      <path d="M -170 -60 A 170 38 0 0 0 170 -60" stroke="#2f4c55" strokeWidth={6} fill="none" opacity={0.5} />
      <path d="M -170 -250 A 170 38 0 0 0 170 -250" stroke="#2f4c55" strokeWidth={6} fill="none" opacity={0.4} />
      <rect x={-118} y={-290} width={22} height={270} rx={11} fill="#ffffff" opacity={0.18} />
      {/* top */}
      <ellipse cx={0} cy={-300} rx={170} ry={38} fill="#8dbac5" />
      <ellipse cx={0} cy={-300} rx={170} ry={38} fill="none" stroke="#46707c" strokeWidth={6} />
      {/* the fill hole: a short collar, dark inside, the liquid a little below */}
      <path d="M -142 -300 L -142 -318 A 82 22 0 0 0 22 -318 L 22 -300 A 82 22 0 0 1 -142 -300 Z" fill="#5f8f9b" />
      <ellipse cx={-60} cy={-318} rx={82} ry={22} fill="#1f3138" />
      <ellipse cx={-60} cy={-316} rx={66} ry={17} fill={`url(#${id}-liq)`} />
      <ellipse cx={-60} cy={-318} rx={82} ry={22} fill="none" stroke="#9cc6d0" strokeWidth={6} />
      {/* top handle, to the right of the hole */}
      <path d="M 44 -318 C 56 -420 150 -420 158 -312" stroke="#46707c" strokeWidth={20} fill="none" strokeLinecap="round" />
      <path d="M 50 -330 C 66 -408 142 -408 152 -330" stroke="#8dbac5" strokeWidth={5} fill="none" strokeLinecap="round" opacity={0.6} />
    </g>
  </g>
);

/**
 * A lush leafy plant seen from the side: big glossy leaves (BroadLeaf) fanned
 * out from (x, y), the upright inner ones behind, the wide outer ones in front.
 * They sway and breathe gently.
 */
export const Rosette: React.FC<{ id: string; x: number; y: number; size?: number; leaves?: number; spread?: number; seed?: number; lit?: -1 | 1 }> = ({
  id, x, y, size = 300, leaves = 9, spread = 160, seed = 0, lit = -1,
}) => {
  const { p } = useLoop();
  const items = Array.from({ length: leaves }, (_, i) => {
    const u = leaves === 1 ? 0.5 : i / (leaves - 1);
    const a = (u - 0.5) * spread + (rand(seed * 20 + i + 9400) - 0.5) * 10;
    return { i, a, L: size * (1 - 0.38 * Math.abs(a) / 90) * (0.85 + rand(seed * 20 + i + 9410) * 0.3), tone: Math.abs(a) < 30 ? 0.35 : rand(seed * 20 + i + 9420) * 0.3 };
  }).sort((m, n) => Math.abs(m.a) - Math.abs(n.a));
  return (
    <g>
      <ellipse cx={x} cy={y + 6} rx={size * 0.55} ry={size * 0.06} fill={C.soilDeep} opacity={0.5} filter="url(#soft)" />
      {items.map(it => {
        const sway = 2.5 * wave(p, 1, rand(seed * 20 + it.i + 9430));
        const breathe = 1 + 0.025 * wave(p, 1, 0.1 * it.i);
        return (
          <g key={it.i} transform={`translate(${x} ${y}) rotate(${it.a + sway}) scale(${breathe})`}>
            <BroadLeaf id={`${id}-${it.i}`} L={it.L} W={it.L * 0.33} tone={it.tone} lit={it.a < 0 ? -1 : lit === 1 ? 1 : -1} />
          </g>
        );
      })}
    </g>
  );
};
