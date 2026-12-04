import React from 'react';
import { C } from './palette';

/** A wooden stirring stick. (x, y) is where it meets the water; it leans by `lean` radians. */
export const StirringStick: React.FC<{ x: number; y: number; lean?: number; length?: number }> = ({ x, y, lean = -0.35, length = 460 }) => {
  const tx = x + Math.sin(lean) * length;
  const ty = y - Math.cos(lean) * length;
  return (
    <g filter="url(#shadow)">
      <defs>
        <linearGradient id="stick" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={C.woodDark} />
          <stop offset="0.4" stopColor={C.woodLight} />
          <stop offset="1" stopColor={C.wood} />
        </linearGradient>
      </defs>
      <line x1={x} y1={y + 18} x2={tx} y2={ty} stroke="url(#stick)" strokeWidth={22} strokeLinecap="round" />
      {/* wet tip + little splash ring */}
      <line x1={x} y1={y + 18} x2={x + Math.sin(lean) * 40} y2={y - Math.cos(lean) * 40} stroke={C.woodDark} strokeWidth={22} strokeLinecap="round" opacity={0.55} />
      <ellipse cx={x} cy={y + 14} rx={34} ry={10} fill="none" stroke={C.foam} strokeWidth={3} opacity={0.7} />
    </g>
  );
};

/** A cow horn (the BD 500 vessel). */
export const Horn: React.FC<{ x: number; y: number; scale?: number; rotate?: number }> = ({ x, y, scale = 1, rotate = 0 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <defs>
      <linearGradient id="horn" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f1e3c4" />
        <stop offset="0.6" stopColor={C.horn} />
        <stop offset="1" stopColor="#5b4630" />
      </linearGradient>
    </defs>
    <path d="M -90 -30 C -40 -70 60 -80 120 -40 C 150 -20 165 10 160 30 C 120 0 60 -10 0 10 C -40 22 -70 20 -95 10 Z" fill="url(#horn)" />
    <ellipse cx={-92} cy={-10} rx={14} ry={21} fill="#3a2a18" />
    <ellipse cx={-92} cy={-10} rx={9} ry={15} fill={C.soilDeep} />
  </g>
);

/** A small hand broom / brush used to flick big drops. */
export const Brush: React.FC<{ x: number; y: number; rotate?: number; scale?: number }> = ({ x, y, rotate = 0, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <rect x={-10} y={-190} width={20} height={150} rx={9} fill={C.woodLight} />
    <rect x={-10} y={-190} width={7} height={150} rx={3} fill={C.woodDark} opacity={0.35} />
    <rect x={-26} y={-48} width={52} height={20} rx={6} fill={C.metal} />
    {Array.from({ length: 13 }, (_, i) => {
      const u = i / 12;
      const xx = -30 + 60 * u;
      return <path key={i} d={`M ${xx * 0.8} -30 Q ${xx} 20 ${xx * 1.3} 62`} stroke="#c9a45c" strokeWidth={6} strokeLinecap="round" fill="none" />;
    })}
  </g>
);

/**
 * A sprayer lance: a thin brass-tipped tube with a grip and a small valve.
 * (x, y) = the nozzle; the tube runs back from it at `rotate` degrees
 * (0 = to the right, 90 = straight down).
 */
export const SprayLance: React.FC<{ x: number; y: number; rotate?: number; length?: number; scale?: number }> = ({ x, y, rotate = 50, length = 640, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <line x1={20} y1={0} x2={length} y2={0} stroke="#8d949a" strokeWidth={14} strokeLinecap="round" />
    <line x1={20} y1={-3} x2={length} y2={-3} stroke="#c7ccd0" strokeWidth={4} strokeLinecap="round" opacity={0.7} />
    {/* nozzle */}
    <path d="M 0 -11 L 30 -9 L 30 9 L 0 11 Z" fill="#c9a050" />
    <rect x={-6} y={-12} width={10} height={24} rx={3} fill="#a77f36" />
    {/* valve + grip */}
    <rect x={length * 0.62} y={-14} width={34} height={28} rx={6} fill="#5d6469" />
    <path d={`M ${length * 0.62 + 17} -14 L ${length * 0.62 + 4} -48`} stroke={C.amber} strokeWidth={10} strokeLinecap="round" />
    <rect x={length * 0.7} y={-17} width={length * 0.3} height={34} rx={14} fill={C.woodDark} />
    <rect x={length * 0.7} y={-17} width={length * 0.3} height={10} rx={5} fill={C.wood} opacity={0.7} />
  </g>
);

/** A simple watering can silhouette with volume. */
export const WateringCan: React.FC<{ x: number; y: number; rotate?: number; scale?: number }> = ({ x, y, rotate = 0, scale = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} filter="url(#shadow)">
    <defs>
      <linearGradient id="can" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#4f7a86" />
        <stop offset="0.4" stopColor="#7fb0bc" />
        <stop offset="1" stopColor="#3f6470" />
      </linearGradient>
    </defs>
    <path d="M 60 -20 L 190 -110 L 202 -96 L 80 10 Z" fill="#46707c" />
    <ellipse cx={196} cy={-104} rx={18} ry={10} transform="rotate(-35 196 -104)" fill="#2f4c55" />
    <rect x={-90} y={-60} width={170} height={130} rx={26} fill="url(#can)" />
    <path d="M -60 -60 C -60 -130 50 -130 50 -60" stroke="#46707c" strokeWidth={16} fill="none" />
  </g>
);
