import React from 'react';
import { C } from './palette';
import { TAU, fract, lerp, rand, useLoop, wave } from './loop';
import { BroadLeaf } from './Tea';

// ── Herbal decoctions (horsetail, chamomile …) and fine foliar sprays: dried
//    horsetail, a cooking pot and lid, a small fire, a pressure sprayer, a glass
//    jar with a straining cloth, a fine spray cone, a leafy twig and dew beads ───

/** Dried horsetail: sage-olive stems, straw lights, dark toothed sheaths. */
export const HORSETAIL = {
  stem: '#8b8a52',
  light: '#cbbf84',
  dry: '#b09b5f',
  deep: '#575232',
  sheath: '#33281a',
};

/** The decoction: a clear greenish amber. */
export const DECOCTION = { deep: '#6d5216', body: '#a9812a', light: '#d9b355' };

/**
 * One dried horsetail shoot in its own frame: base at (0, 0), growing up (−y).
 * A jointed stem with dark sheaths and a whorl of thin upswept branches at each
 * joint, getting shorter toward the tip. bend: sideways curve of the tip (px).
 */
export const HorsetailStem: React.FC<{ length?: number; bend?: number; seed?: number; whorls?: number; bare?: number; width?: number }> = ({
  length = 300, bend = 0, seed = 0, whorls = 7, bare = 0.28, width = 7,
}) => {
  const at = (s: number) => ({ x: bend * s * s, y: -length * s });
  const tip = at(1);
  return (
    <g strokeLinecap="round" fill="none">
      <path d={`M 0 0 Q 0 ${-length * 0.5} ${tip.x} ${tip.y}`} stroke={HORSETAIL.deep} strokeWidth={width + 2} />
      <path d={`M 0 0 Q 0 ${-length * 0.5} ${tip.x} ${tip.y}`} stroke={HORSETAIL.stem} strokeWidth={width} />
      {Array.from({ length: whorls }, (_, i) => {
        const s = bare + ((1 - bare - 0.04) * i) / whorls;
        const n = at(s);
        const reach = length * 0.3 * (1 - s * 0.7);
        return (
          <g key={i}>
            {[-1, -0.55, 0.55, 1].map((sd, j) => {
              const r = reach * (0.75 + rand(seed * 41 + i * 5 + j + 9100) * 0.4) * (Math.abs(sd) < 1 ? 0.82 : 1);
              const ex = n.x + sd * r * 0.72;
              const ey = n.y - r * (Math.abs(sd) < 1 ? 0.9 : 0.62);
              const col = j % 3 === 0 ? HORSETAIL.light : j % 3 === 1 ? HORSETAIL.stem : HORSETAIL.dry;
              return <path key={j} d={`M ${n.x} ${n.y} Q ${n.x + sd * r * 0.55} ${n.y - r * 0.12} ${ex} ${ey}`} stroke={col} strokeWidth={Math.max(2, width * 0.42)} />;
            })}
            <line x1={n.x - width * 0.55} y1={n.y} x2={n.x + width * 0.55} y2={n.y} stroke={HORSETAIL.sheath} strokeWidth={width * 0.85} strokeLinecap="butt" />
          </g>
        );
      })}
      {/* joints on the bare lower stem */}
      {[0.1, 0.2].filter(s => s < bare).map(s => {
        const n = at(s);
        return <line key={s} x1={n.x - width * 0.6} y1={n.y} x2={n.x + width * 0.6} y2={n.y} stroke={HORSETAIL.sheath} strokeWidth={width * 0.8} strokeLinecap="butt" />;
      })}
    </g>
  );
};

/**
 * A bundle of dried horsetail tied with amber twine. (x, y) = the tie; the
 * shoots fan upward and their cut ends stick out below. rotate lays it down.
 */
export const HorsetailBundle: React.FC<{ x: number; y: number; scale?: number; rotate?: number; stems?: number; length?: number; seed?: number }> = ({
  x, y, scale = 1, rotate = 0, stems = 11, length = 290, seed = 0,
}) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    {/* cut ends below the tie */}
    {Array.from({ length: stems }, (_, i) => {
      const u = i / (stems - 1) - 0.5;
      const len = 80 + rand(seed + i + 9150) * 30;
      return (
        <g key={`e${i}`} strokeLinecap="round">
          <line x1={u * 26} y1={0} x2={u * 74} y2={len} stroke={i % 2 ? HORSETAIL.stem : HORSETAIL.dry} strokeWidth={8} />
          <circle cx={u * 74} cy={len} r={3} fill={HORSETAIL.light} />
          <line x1={u * 52 - 5} y1={len * 0.58} x2={u * 52 + 5} y2={len * 0.58} stroke={HORSETAIL.sheath} strokeWidth={6} />
        </g>
      );
    })}
    {Array.from({ length: stems }, (_, i) => {
      // draw the outer shoots first so the middle ones sit on top
      const k = i % 2 ? (i - 1) / 2 : stems - 1 - i / 2;
      const u = k / (stems - 1) - 0.5;
      return (
        <g key={i} transform={`translate(${u * 30} 6) rotate(${u * 52 + (rand(seed + k + 9160) - 0.5) * 8})`}>
          <HorsetailStem length={length * (0.82 + rand(seed + k + 9170) * 0.28)} bend={u * 40} seed={seed + k} />
        </g>
      );
    })}
    {/* the twine */}
    {[-9, 3, 15].map(dy => <path key={dy} d={`M -31 ${dy - 3} Q 0 ${dy + 9} 31 ${dy - 3}`} stroke={C.amber} strokeWidth={9} strokeLinecap="round" fill="none" />)}
    <path d="M 24 4 q 34 10 32 44 M 24 6 q 12 28 2 50" stroke={C.amber} strokeWidth={5} strokeLinecap="round" fill="none" />
    <circle cx={25} cy={5} r={8} fill={C.amberGlow} />
  </g>
);

/** Rim lip of a CookPot (side `dir`) after rotating it about its centre. */
export function potLip(x: number, y: number, rotate: number, w: number, h: number, dir: -1 | 1 = 1) {
  const a = (rotate * Math.PI) / 180;
  const lx = dir * (w / 2 + 8);
  const ly = -h / 2;
  return { x: x + lx * Math.cos(a) - ly * Math.sin(a), y: y + lx * Math.sin(a) + ly * Math.cos(a) };
}

/** A pot lid with a wooden knob. (x, y) = the middle of its lower edge. */
export const PotLid: React.FC<{ id: string; x: number; y: number; w?: number; rotate?: number }> = ({ id, x, y, w = 300, rotate = 0 }) => {
  const rx = w / 2 + 10;
  const ry = w * 0.12;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} filter="url(#shadow)">
      <defs>
        <radialGradient id={`${id}-lid`} cx="0.35" cy="0.3" r="0.75">
          <stop offset="0" stopColor="#f0b98a" />
          <stop offset="0.45" stopColor="#bd7040" />
          <stop offset="1" stopColor="#6e3a1e" />
        </radialGradient>
      </defs>
      <path d={`M ${-rx} 0 C ${-rx * 0.86} ${-w * 0.27} ${rx * 0.86} ${-w * 0.27} ${rx} 0 A ${rx} ${ry} 0 0 1 ${-rx} 0 Z`} fill={`url(#${id}-lid)`} />
      <path d={`M ${-rx} 0 A ${rx} ${ry} 0 0 0 ${rx} 0`} stroke="#e3a06e" strokeWidth={9} fill="none" strokeLinecap="round" />
      <path d={`M ${-rx * 0.62} ${-w * 0.12} Q ${-rx * 0.3} ${-w * 0.19} ${rx * 0.05} ${-w * 0.19}`} stroke="#ffffff" strokeWidth={7} strokeLinecap="round" fill="none" opacity={0.35} />
      <rect x={-13} y={-w * 0.25} width={26} height={w * 0.07} rx={6} fill={C.woodDark} />
      <ellipse cx={0} cy={-w * 0.265} rx={w * 0.11} ry={w * 0.052} fill={C.wood} />
      <ellipse cx={-w * 0.025} cy={-w * 0.28} rx={w * 0.055} ry={w * 0.018} fill={C.woodLight} />
    </g>
  );
};

/**
 * A round-bellied copper cooking pot with two side handles, seen from slightly
 * above. (x, y) = the centre of its body (the pivot for tipping). open: show the
 * mouth with `liquid` inside (children draw on that surface).
 */
export const CookPot: React.FC<{
  id: string; x: number; y: number; w?: number; h?: number; rotate?: number; open?: boolean; liquid?: string; children?: React.ReactNode;
}> = ({ id, x, y, w = 300, h = 210, rotate = 0, open = false, liquid = DECOCTION.body, children }) => {
  const rx = w / 2;
  const ry = w * 0.12;
  const top = -h / 2;
  const bot = h / 2;
  const body = `M ${-rx} ${top} C ${-rx * 1.1} ${top + h * 0.45} ${-rx * 1.06} ${bot - h * 0.06} ${-rx * 0.72} ${bot} Q 0 ${bot + ry * 0.9} ${rx * 0.72} ${bot} C ${rx * 1.06} ${bot - h * 0.06} ${rx * 1.1} ${top + h * 0.45} ${rx} ${top} A ${rx} ${ry} 0 0 1 ${-rx} ${top} Z`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`} filter="url(#shadow)">
      <defs>
        <linearGradient id={`${id}-copper`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#6a351b" />
          <stop offset="0.26" stopColor="#dd9461" />
          <stop offset="0.42" stopColor="#bd7040" />
          <stop offset="0.8" stopColor="#8e4c28" />
          <stop offset="1" stopColor="#552a15" />
        </linearGradient>
      </defs>
      {[-1, 1].map(sd => (
        <g key={sd} fill="none" strokeLinecap="round">
          <path d={`M ${sd * rx * 0.97} ${top + h * 0.17} C ${sd * (rx + 64)} ${top + h * 0.08} ${sd * (rx + 64)} ${top + h * 0.44} ${sd * rx * 1.0} ${top + h * 0.4}`} stroke="#4a3a30" strokeWidth={19} />
          <path d={`M ${sd * rx * 0.97} ${top + h * 0.17} C ${sd * (rx + 58)} ${top + h * 0.1} ${sd * (rx + 58)} ${top + h * 0.36} ${sd * rx * 1.0} ${top + h * 0.38}`} stroke="#8a7566" strokeWidth={5} />
        </g>
      ))}
      <path d={body} fill={`url(#${id}-copper)`} />
      <path d={`M ${-rx * 0.66} ${top + h * 0.32} C ${-rx * 0.72} ${top + h * 0.55} ${-rx * 0.66} ${bot - h * 0.2} ${-rx * 0.5} ${bot - h * 0.08}`} stroke="#ffffff" strokeWidth={13} strokeLinecap="round" fill="none" opacity={0.25} />
      {/* rivets */}
      {[-0.82, 0.82].map(u => <circle key={u} cx={rx * u} cy={top + h * 0.28} r={7} fill="#f0b98a" />)}
      {open ? (
        <g>
          <ellipse cx={0} cy={top} rx={rx} ry={ry} fill="#4a2512" />
          <ellipse cx={0} cy={top + 7} rx={rx - 18} ry={ry - 10} fill={liquid} />
          {children}
          <ellipse cx={0} cy={top} rx={rx} ry={ry} fill="none" stroke="#e3a06e" strokeWidth={10} />
        </g>
      ) : (
        <ellipse cx={0} cy={top} rx={rx} ry={ry} fill="#5a2e17" />
      )}
    </g>
  );
};

/** One tongue of flame, base at (0, 0). */
const flame = (w: number, h: number, lean: number) =>
  `M 0 6 C ${w} 4 ${w * 0.9} ${-h * 0.4} ${lean} ${-h} C ${-w * 0.9} ${-h * 0.4} ${-w} 4 0 6 Z`;

/**
 * A small hearth: two flat stones, an iron grate and a low fire between them.
 * (x, y) = the top of the grate, where a pot stands. w: grate width.
 */
export const Hearth: React.FC<{ x: number; y: number; w?: number; fire?: number }> = ({ x, y, w = 380, fire = 1 }) => {
  const { p } = useLoop();
  const hw = w / 2;
  const n = 11;
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx={0} cy={112} rx={hw + 110} ry={30} fill="#1d1008" opacity={0.45} filter="url(#soft)" />
      {/* the sooty back of the fire pit, so the flames stand out */}
      <path d={`M ${-hw - 4} 112 C ${-hw * 0.9} 34 ${hw * 0.9} 34 ${hw + 4} 112 Z`} fill="#24140b" opacity={0.85} filter="url(#soft)" />
      <ellipse cx={0} cy={86} rx={hw * 0.85} ry={42} fill={C.amber} opacity={(0.34 + 0.07 * wave(p, 5) + 0.05 * wave(p, 11, 0.3)) * fire} filter="url(#softer)" />
      {/* logs */}
      <g strokeLinecap="round">
        <line x1={-hw * 0.72} y1={104} x2={hw * 0.42} y2={86} stroke={C.woodDark} strokeWidth={30} />
        <line x1={-hw * 0.4} y1={84} x2={hw * 0.74} y2={106} stroke={C.wood} strokeWidth={28} />
        <line x1={-hw * 0.36} y1={80} x2={hw * 0.3} y2={92} stroke={C.amber} strokeWidth={5} opacity={0.6 + 0.3 * wave(p, 7)} />
      </g>
      {Array.from({ length: n }, (_, i) => {
        const u = i / (n - 1) - 0.5;
        const k = 7 + (i % 4);
        const hgt = (62 + rand(i + 9200) * 30) * (1 - Math.abs(u) * 0.7) * (1 + 0.18 * wave(p, k, rand(i + 9210)) + 0.1 * wave(p, k + 6, rand(i + 9220))) * fire;
        const lean = 11 * wave(p, k - 3, rand(i + 9230));
        return (
          <g key={i} transform={`translate(${u * w * 0.76} ${88 + rand(i + 9240) * 10})`}>
            <path d={flame(25, hgt, lean)} fill="#e8742c" opacity={0.9} />
            <path d={flame(16, hgt * 0.68, lean * 0.7)} fill={C.amber} />
            <path d={flame(8, hgt * 0.4, lean * 0.4)} fill="#fff0bd" />
          </g>
        );
      })}
      {/* iron grate on two legs */}
      <rect x={-hw - 6} y={0} width={w + 12} height={15} rx={7} fill="#3b332d" />
      <rect x={-hw} y={2} width={w} height={4} rx={2} fill="#9c8e80" opacity={0.7} />
      {[-1, 1].map(sd => <line key={sd} x1={sd * (hw - 8)} y1={12} x2={sd * (hw + 2)} y2={66} stroke="#3b332d" strokeWidth={14} strokeLinecap="round" />)}
      {/* stones */}
      {[-1, 1].map(sd => (
        <g key={sd} transform={`translate(${sd * (hw + 18)} 88)`}>
          <path d="M -66 26 C -74 -14 -34 -34 8 -30 C 52 -28 74 -4 66 26 C 30 40 -34 40 -66 26 Z" fill="#8c8272" />
          <path d="M -50 -8 C -30 -28 20 -30 46 -14 C 12 -12 -20 -8 -50 -8 Z" fill="#bcb29e" opacity={0.8} />
          <path d={`M ${-sd * 62} 20 C ${-sd * 66} -4 ${-sd * 46} -22 ${-sd * 28} -26`} stroke={C.amberGlow} strokeWidth={6} strokeLinecap="round" fill="none" opacity={0.5 + 0.15 * wave(p, 7)} />
        </g>
      ))}
    </g>
  );
};

/**
 * A hand-pump pressure sprayer: a rounded tank with a T-handle pump on top and
 * a hose to a brass-tipped wand parked on its side. (x, y) = the middle of its
 * base. level: how full the tank looks (0..1).
 */
export const PumpSprayer: React.FC<{
  id: string; x: number; y: number; scale?: number; level?: number; liquid?: { body: string; light: string };
}> = ({ id, x, y, scale = 1, level = 0.55, liquid = DECOCTION }) => {
  const tank = 'M -92 -8 L -92 -196 C -92 -250 -44 -262 0 -262 C 44 -262 92 -250 92 -196 L 92 -8 Q 0 20 -92 -8 Z';
  const ly = lerp(-8, -220, level);
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx={10} cy={8} rx={150} ry={18} fill="#1d1008" opacity={0.35} filter="url(#soft)" />
      <g filter="url(#shadow)">
        <defs>
          <linearGradient id={`${id}-tank`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#9c9576" />
            <stop offset="0.3" stopColor="#f4efd9" />
            <stop offset="0.65" stopColor="#ddd6b8" />
            <stop offset="1" stopColor="#8e876a" />
          </linearGradient>
          <clipPath id={`${id}-clip`}><path d={tank} /></clipPath>
        </defs>
        <path d={tank} fill={`url(#${id}-tank)`} />
        <g clipPath={`url(#${id}-clip)`}>
          <rect x={-100} y={ly} width={200} height={300} fill={liquid.body} opacity={0.55} />
          <ellipse cx={0} cy={ly} rx={92} ry={12} fill={liquid.light} opacity={0.8} />
          <rect x={-62} y={-250} width={22} height={250} rx={11} fill="#ffffff" opacity={0.35} />
          <rect x={-100} y={-44} width={200} height={80} fill="#4f6b3a" />
          <rect x={-100} y={-44} width={200} height={9} fill={C.amber} />
        </g>
        {/* neck, collar, pump shaft and T-handle */}
        <rect x={-40} y={-284} width={80} height={30} rx={8} fill="#4f6b3a" />
        <rect x={-40} y={-284} width={80} height={9} rx={4} fill="#7d9a5c" />
        <rect x={-10} y={-338} width={20} height={58} fill="#8d949a" />
        <rect x={-4} y={-338} width={5} height={58} fill="#dfe4e6" />
        <rect x={-70} y={-362} width={140} height={30} rx={15} fill={C.amber} />
        <rect x={-58} y={-357} width={116} height={7} rx={3} fill="#ffe0a0" opacity={0.8} />
        {/* hose from the shoulder down to the wand */}
        <path d="M 72 -228 C 150 -250 178 -150 146 -96 C 130 -66 128 -40 132 -30" stroke="#3e4a34" strokeWidth={13} strokeLinecap="round" fill="none" />
        {/* the wand, parked upright beside the tank */}
        <g transform="translate(172 -286) rotate(100)">
          <line x1={16} y1={0} x2={268} y2={0} stroke="#8d949a" strokeWidth={11} strokeLinecap="round" />
          <line x1={16} y1={-3} x2={268} y2={-3} stroke="#d3d8db" strokeWidth={3} strokeLinecap="round" />
          <path d="M -4 -13 L 26 -8 L 26 8 L -4 13 Z" fill="#c9a050" />
          <rect x={184} y={-14} width={86} height={28} rx={12} fill={C.woodDark} />
          <rect x={190} y={-14} width={74} height={8} rx={4} fill={C.wood} />
        </g>
        {/* a clip holding the wand to the tank */}
        <rect x={86} y={-150} width={58} height={16} rx={7} fill="#4f6b3a" />
      </g>
    </g>
  );
};

const glassBody = (w: number, h: number) => {
  const hw = w / 2;
  return `M ${-hw * 0.82} ${-h} L ${-hw * 0.82} ${-h * 0.9} C ${-hw * 0.84} ${-h * 0.82} ${-hw} ${-h * 0.82} ${-hw} ${-h * 0.72} L ${-hw} -30 C ${-hw} -4 ${-hw * 0.8} 6 0 6 C ${hw * 0.8} 6 ${hw} -4 ${hw} -30 L ${hw} ${-h * 0.72} C ${hw} ${-h * 0.82} ${hw * 0.84} ${-h * 0.82} ${hw * 0.82} ${-h * 0.9} L ${hw * 0.82} ${-h} Z`;
};

/** Height of the liquid surface in a GlassJar, relative to its base. */
export const jarSurfaceY = (h: number, level: number) => -lerp(4, h * 0.72, level);

/**
 * A wide-mouthed glass jar. (x, y) = the middle of its base. level: 0 empty … 1
 * up to the shoulder. `inside` draws behind the front glass (a cloth, drips) and
 * `over` in front of it, both in the jar's own frame.
 */
export const GlassJar: React.FC<{
  id: string; x: number; y: number; w?: number; h?: number; level?: number; extra?: { level: number; opacity: number };
  liquid?: { deep: string; body: string; light: string }; inside?: React.ReactNode; over?: React.ReactNode;
}> = ({ id, x, y, w = 300, h = 390, level = 0.5, extra, liquid = DECOCTION, inside, over }) => {
  const hw = w / 2;
  const mouth = hw * 0.82;
  const body = glassBody(w, h);
  const fill = (lv: number, o: number) => {
    if (lv <= 0.005 || o <= 0.005) return null;
    const sy = jarSurfaceY(h, lv);
    return (
      <g opacity={o}>
        <g clipPath={`url(#${id}-clip)`}>
          <rect x={-hw - 10} y={sy} width={w + 20} height={-sy + 40} fill={`url(#${id}-liq)`} opacity={0.9} />
        </g>
        <ellipse cx={0} cy={sy} rx={hw - 2} ry={hw * 0.17} fill={liquid.light} />
        <ellipse cx={-hw * 0.28} cy={sy - hw * 0.04} rx={hw * 0.4} ry={hw * 0.05} fill="#fff3cc" opacity={0.55} />
      </g>
    );
  };
  return (
    <g transform={`translate(${x} ${y})`}>
      <defs>
        <clipPath id={`${id}-clip`}><path d={body} /></clipPath>
        <linearGradient id={`${id}-liq`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={liquid.deep} />
          <stop offset="0.35" stopColor={liquid.body} />
          <stop offset="0.65" stopColor={liquid.body} />
          <stop offset="1" stopColor={liquid.deep} />
        </linearGradient>
      </defs>
      <ellipse cx={0} cy={10} rx={hw * 1.2} ry={22} fill="#1d1008" opacity={0.35} filter="url(#soft)" />
      <path d={body} fill="#eef6ee" opacity={0.28} />
      <path d={`M ${-mouth} ${-h} A ${mouth} ${mouth * 0.17} 0 0 1 ${mouth} ${-h}`} stroke="#f4fbf6" strokeWidth={6} fill="none" opacity={0.7} />
      {fill(level, 1)}
      {extra && fill(extra.level, extra.opacity)}
      {inside}
      {/* front glass: outline, rim and reflections */}
      <path d={body} fill="none" stroke="#f4fbf6" strokeWidth={6} opacity={0.8} />
      <path d={`M ${-hw * 0.8} ${-h * 0.66} L ${-hw * 0.8} ${-h * 0.14}`} stroke="#ffffff" strokeWidth={18} strokeLinecap="round" opacity={0.35} />
      <path d={`M ${hw * 0.78} ${-h * 0.6} L ${hw * 0.78} ${-h * 0.34}`} stroke="#ffffff" strokeWidth={8} strokeLinecap="round" opacity={0.3} />
      <path d={`M ${-mouth} ${-h} A ${mouth} ${mouth * 0.17} 0 0 0 ${mouth} ${-h}`} stroke="#f4fbf6" strokeWidth={9} fill="none" opacity={0.9} />
      {over}
    </g>
  );
};

/**
 * A straining cloth tied over a GlassJar's mouth, in the jar's frame (pass as
 * `inside`/`over`). part 'pouch' = the sag inside the neck; 'collar' = the folds
 * outside with the twine. sag: depth of the pouch; stain: 0 dry … 1 wet.
 */
export const StrainCloth: React.FC<{ part: 'pouch' | 'collar'; w?: number; h?: number; sag?: number; stain?: number }> = ({ part, w = 300, h = 390, sag = 110, stain = 0 }) => {
  const m = (w / 2) * 0.82 + 5;
  const my = m * 0.17;
  const top = -h;
  if (part === 'pouch') {
    const pouch = `M ${-m} ${top} C ${-m * 0.8} ${top + sag * 0.55} ${-m * 0.45} ${top + sag} 0 ${top + sag} C ${m * 0.45} ${top + sag} ${m * 0.8} ${top + sag * 0.55} ${m} ${top} A ${m} ${my} 0 0 1 ${-m} ${top} Z`;
    return (
      <g>
        <path d={`M ${-m} ${top} A ${m} ${my} 0 0 1 ${m} ${top} A ${m} ${my} 0 0 1 ${-m} ${top} Z`} fill="#d9ccab" />
        <path d={pouch} fill={C.cream} opacity={0.96} />
        <path d={`M ${-m * 0.62} ${top + sag * 0.4} C ${-m * 0.3} ${top + sag * 1.1} ${m * 0.3} ${top + sag * 1.1} ${m * 0.62} ${top + sag * 0.4} C ${m * 0.3} ${top + sag * 0.66} ${-m * 0.3} ${top + sag * 0.66} ${-m * 0.62} ${top + sag * 0.4} Z`} fill={DECOCTION.light} opacity={0.75 * stain} />
        {/* weave folds */}
        {[-0.55, -0.2, 0.22, 0.58].map(u => (
          <path key={u} d={`M ${m * u} ${top + my * 0.6} Q ${m * u * 0.7} ${top + sag * 0.55} ${m * u * 0.3} ${top + sag * 0.9}`} stroke="#b9a981" strokeWidth={3} fill="none" opacity={0.65} />
        ))}
      </g>
    );
  }
  const hem = `M ${-m} ${top} A ${m} ${my} 0 0 0 ${m} ${top} L ${m + 26} ${top + 72} Q ${m * 0.72} ${top + 46} ${m * 0.55} ${top + 82} Q ${m * 0.28} ${top + 56} ${m * 0.08} ${top + 94} Q ${-m * 0.22} ${top + 58} ${-m * 0.48} ${top + 86} Q ${-m * 0.7} ${top + 50} ${-m - 26} ${top + 70} Z`;
  return (
    <g>
      <path d={hem} fill={C.cream} />
      {[-0.7, -0.3, 0.12, 0.5, 0.82].map(u => (
        <path key={u} d={`M ${m * u} ${top + 34} Q ${m * u * 1.06} ${top + 52} ${m * u * 1.1} ${top + 68}`} stroke="#c3b38c" strokeWidth={3.5} strokeLinecap="round" fill="none" />
      ))}
      <path d={`M ${-m - 5} ${top + 18} A ${m + 5} ${my + 3} 0 0 0 ${m + 5} ${top + 18}`} stroke={C.amber} strokeWidth={10} fill="none" strokeLinecap="round" />
      <path d={`M ${m * 0.5} ${top + 38} q 30 16 26 52 M ${m * 0.5} ${top + 38} q 4 30 -14 48`} stroke={C.amber} strokeWidth={5} strokeLinecap="round" fill="none" />
      <path d={`M ${-m} ${top} A ${m} ${my} 0 0 0 ${m} ${top}`} stroke="#fffaf0" strokeWidth={8} fill="none" strokeLinecap="round" />
    </g>
  );
};

/**
 * A fine spray cone from a nozzle: tiny droplets and a soft haze flying along
 * `angle` (deg, 0 = right, 90 = down) out to `reach`. on(p) gives the valve
 * opening at loop time p; each droplet keeps the value from when it left, so the
 * spray starts and stops from the nozzle. flights: integer trips per loop.
 */
export const FineSpray: React.FC<{
  id: string; aim: (p: number) => { x: number; y: number; angle: number }; on: (p: number) => number;
  spread?: number; reach?: number; count?: number; flights?: number; seed?: number;
}> = ({ id, aim, on, spread = 30, reach = 380, count = 170, flights = 9, seed = 0 }) => {
  const { p } = useLoop();
  const parts = (n: number, k0: number) => Array.from({ length: n }, (_, i) => {
    const k = seed * 1000 + k0 + i;
    const t = fract(p * flights + rand(k + 9300));
    const born = fract(p - t / flights);
    const v = on(born);
    if (v < 0.02) return null;
    const nz = aim(born);
    const a = ((nz.angle + (rand(k + 9310) - 0.5) * spread) * Math.PI) / 180;
    const d = reach * (0.8 + rand(k + 9320) * 0.35) * (1 - Math.pow(1 - t, 1.5));
    return {
      i, t, k,
      x: nz.x + Math.cos(a) * d,
      y: nz.y + Math.sin(a) * d + 30 * t * t,
      a: (a * 180) / Math.PI,
      o: v * Math.min(1, t * 9) * (1 - Math.pow(t, 2.4)),
    };
  });
  return (
    <g>
      <defs>
        <filter id={`${id}-haze`} x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
      </defs>
      <g filter={`url(#${id}-haze)`}>
        {parts(26, 0).map(q => q && <circle key={q.i} cx={q.x} cy={q.y} r={8 + 36 * q.t} fill={q.i % 3 ? '#fffdf4' : '#ffe2a4'} opacity={0.42 * q.o} />)}
      </g>
      {parts(count, 100).map(q => q && (
        <ellipse
          key={q.i} cx={q.x} cy={q.y} rx={3 + 5 * (1 - q.t) + rand(q.k + 9330) * 2} ry={1.4 + rand(q.k + 9340) * 1.8}
          transform={`rotate(${q.a} ${q.x} ${q.y})`}
          fill={rand(q.k + 9350) > 0.8 ? '#ffedb8' : '#ffffff'} opacity={q.o}
        />
      ))}
    </g>
  );
};

/** A glassy bead of water. (x, y) = its centre; hang > 0 stretches it into a pendant drop. */
export const DewBead: React.FC<{ x: number; y: number; r: number; hang?: number; opacity?: number }> = ({ x, y, r, hang = 0, opacity = 1 }) => {
  if (r < 0.6 || opacity < 0.02) return null;
  const s = 1 + hang;
  const d = `M ${x} ${y - r * s} C ${x + r * (0.55 - 0.25 * hang)} ${y - r * s * 0.9} ${x + r} ${y - r * 0.55} ${x + r} ${y} C ${x + r} ${y + r * 0.55} ${x + r * 0.55} ${y + r} ${x} ${y + r} C ${x - r * 0.55} ${y + r} ${x - r} ${y + r * 0.55} ${x - r} ${y} C ${x - r} ${y - r * 0.55} ${x - r * (0.55 - 0.25 * hang)} ${y - r * s * 0.9} ${x} ${y - r * s} Z`;
  return (
    <g opacity={opacity}>
      {hang === 0 && <ellipse cx={x + r * 0.3} cy={y + r * 0.5} rx={r * 0.98} ry={r * 0.72} fill="#0d260b" opacity={0.48} />}
      <path d={d} fill="#d4eef2" fillOpacity={0.36} stroke="#f4feff" strokeWidth={Math.max(1, r * 0.07)} strokeOpacity={0.65} />
      <ellipse cx={x + r * 0.18} cy={y + r * 0.5} rx={r * 0.52} ry={r * 0.24} fill="#fff6c8" opacity={0.75} />
      <circle cx={x - r * 0.35} cy={y - r * 0.3} r={r * 0.26} fill="#ffffff" />
    </g>
  );
};

export interface TwigLeaf { s: number; side: -1 | 1; L: number; W: number; angle: number; tone?: number }

/** A point on a twig's stem (quadratic from→via→to) at s (0..1), with its direction in deg (0 = up). */
export function twigPoint(from: [number, number], via: [number, number], to: [number, number], s: number) {
  const u = 1 - s;
  const x = u * u * from[0] + 2 * u * s * via[0] + s * s * to[0];
  const y = u * u * from[1] + 2 * u * s * via[1] + s * s * to[1];
  const dx = 2 * u * (via[0] - from[0]) + 2 * s * (to[0] - via[0]);
  const dy = 2 * u * (via[1] - from[1]) + 2 * s * (to[1] - via[1]);
  return { x, y, dir: (Math.atan2(dx, -dy) * 180) / Math.PI };
}

/** World position of a point on a twig leaf: along 0 stalk … 1 tip, across −1 … 1 of the half width. */
export function twigLeafPoint(from: [number, number], via: [number, number], to: [number, number], leaf: TwigLeaf, along: number, across: number, sway = 0) {
  const n = twigPoint(from, via, to, leaf.s);
  const a = ((n.dir + leaf.side * leaf.angle + sway) * Math.PI) / 180;
  const lx = across * leaf.W;
  const ly = -(18 + along * leaf.L);
  return { x: n.x + lx * Math.cos(a) - ly * Math.sin(a), y: n.y + lx * Math.sin(a) + ly * Math.cos(a) };
}

/**
 * A compound leaf: broad leaflets on short stalks along a curved twig. Each
 * leaflet leaves the stem `angle` degrees to `side`; side leaves get the sway.
 */
export const LeafTwig: React.FC<{
  id: string; from: [number, number]; via: [number, number]; to: [number, number]; leaves: TwigLeaf[]; sway?: (i: number) => number; width?: number;
  /** Draws one leaf at the stalk tip, pointing up (default: BroadLeaf). */
  renderLeaf?: (leafId: string, leaf: TwigLeaf) => React.ReactNode;
  /** Stem colours (default: green shoot). */
  stem?: { deep: string; light: string };
}> = ({ id, from, via, to, leaves, sway = () => 0, width = 16, renderLeaf, stem = { deep: C.leafDeep, light: C.leafLight } }) => {
  const d = `M ${from[0]} ${from[1]} Q ${via[0]} ${via[1]} ${to[0]} ${to[1]}`;
  return (
    <g>
      <path d={d} stroke={stem.deep} strokeWidth={width} strokeLinecap="round" fill="none" />
      <path d={d} stroke={stem.light} strokeWidth={width * 0.28} strokeLinecap="round" fill="none" opacity={0.55} transform="translate(-2 -3)" />
      {leaves.map((l, i) => {
        const n = twigPoint(from, via, to, l.s);
        return (
          <g key={i} transform={`translate(${n.x} ${n.y}) rotate(${n.dir + l.side * l.angle + sway(i)})`}>
            <line x1={0} y1={0} x2={0} y2={-22} stroke={stem.deep} strokeWidth={width * 0.45} strokeLinecap="round" />
            <g transform="translate(0 -18)" filter="url(#shadow)">
              {renderLeaf ? renderLeaf(`${id}-${i}`, l) : <BroadLeaf id={`${id}-${i}`} L={l.L} W={l.W} tone={l.tone ?? 0} lit={-1} />}
            </g>
          </g>
        );
      })}
    </g>
  );
};

/** Slow, soft vapour puffs from a point (a lid gap or spout). cycles: integer. */
export const Puffs: React.FC<{ id: string; x: number; y: number; dx?: number; rise?: number; count?: number; cycles?: number; size?: number; opacity?: number; seed?: number }> = ({
  id, x, y, dx = 0, rise = 260, count = 7, cycles = 2, size = 46, opacity = 0.6, seed = 0,
}) => {
  const { p } = useLoop();
  return (
    <g>
      <defs>
        <filter id={`${id}-puff`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
      </defs>
      <g filter={`url(#${id}-puff)`}>
        {Array.from({ length: count }, (_, i) => {
          const t = fract(p * cycles + i / count);
          const cx = x + dx * t + wave(t, 1, rand(seed + i + 9400)) * 30 * t + Math.sin(TAU * rand(seed + i + 9410)) * 12;
          const r = size * (0.3 + 0.9 * t);
          return <ellipse key={i} cx={cx} cy={y - rise * t} rx={r} ry={r * 0.82} fill={i % 3 ? '#fffaf0' : '#ffe9c2'} opacity={opacity * Math.min(1, t * 5) * (1 - t)} />;
        })}
      </g>
    </g>
  );
};
