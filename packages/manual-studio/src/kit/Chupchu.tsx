import React from 'react';
import { Img, staticFile } from 'remotion';
import { C } from './palette';
import { TAU, rand, useLoop, wave } from './loop';

// Crop of public/chupchu_final.png (1024×1024) around the head and chest.
const CROP = { x: 380, y: 20, size: 350 };
const EYES = [{ x: 470, y: 205 }, { x: 556, y: 198 }];
const ANTENNA_TIPS = [{ x: 453, y: 72 }, { x: 637, y: 55 }];

interface ChupchuProps {
  /** Centre of the badge in clip pixels. */
  x: number;
  y: number;
  size?: number;
  mood?: 'idle' | 'happy';
}

/**
 * Chupchu as a round portrait badge from the official illustration, with a
 * gentle idle: head bob, eye-glow pulse and glowing antenna tips that bob.
 * 'happy' adds two little hops per loop and sparkles.
 */
export const Chupchu: React.FC<ChupchuProps> = ({ x, y, size = 220, mood = 'idle' }) => {
  const { p } = useLoop();
  const s = size / CROP.size;
  const hop = mood === 'happy' ? Math.pow(Math.abs(wave(p, 2)), 1.5) * -18 : 0;
  const bob = wave(p, 1) * 4 + hop;
  const tilt = wave(p, 1, 0.25) * (mood === 'happy' ? 3 : 1.2);
  const glow = 0.55 + 0.45 * (0.5 + 0.5 * wave(p, 2));
  const at = (pt: { x: number; y: number }) => ({ left: (pt.x - CROP.x) * s, top: (pt.y - CROP.y) * s });

  return (
    <div
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        width: size,
        height: size,
        transform: `translateY(${bob}px) rotate(${tilt}deg)`,
      }}
    >
      {/* amber halo */}
      <div
        style={{
          position: 'absolute',
          inset: -size * 0.12,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${C.amberGlow}66 0%, ${C.amberGlow}00 70%)`,
          opacity: glow,
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '50%',
          overflow: 'hidden',
          border: `${Math.max(4, size * 0.03)}px solid ${C.amber}`,
          boxShadow: '0 18px 40px rgba(42,23,8,0.45)',
          background: '#123d33',
        }}
      >
        <Img
          src={staticFile('chupchu_final.png')}
          style={{
            position: 'absolute',
            width: 1024 * s,
            height: 1024 * s,
            left: -CROP.x * s,
            top: -CROP.y * s,
            maxWidth: 'none',
          }}
        />
        {/* eye glow */}
        {EYES.map((e, i) => {
          const { left, top } = at(e);
          const r = 46 * s;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: left - r,
                top: top - r,
                width: r * 2,
                height: r * 2,
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(255,246,200,0.95) 0%, rgba(255,214,110,0.55) 35%, rgba(255,200,80,0) 70%)',
                mixBlendMode: 'screen',
                opacity: glow,
              }}
            />
          );
        })}
        {/* antenna tips */}
        {ANTENNA_TIPS.map((t, i) => {
          const { left, top } = at(t);
          const r = 14 * s + 4;
          const dy = wave(p, 2, i * 0.5) * 5 * s;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: left - r,
                top: top - r + dy,
                width: r * 2,
                height: r * 2,
                borderRadius: '50%',
                background: 'radial-gradient(circle, rgba(255,240,190,1) 0%, rgba(255,190,80,0.7) 45%, rgba(255,190,80,0) 75%)',
                mixBlendMode: 'screen',
              }}
            />
          );
        })}
      </div>

      {mood === 'happy' &&
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * TAU + p * TAU;
          const rr = size * (0.62 + 0.08 * wave(p, 2, rand(i)));
          const tw = 0.5 + 0.5 * wave(p, 3, rand(i + 5));
          const sz = 10 + 10 * tw;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: size / 2 + Math.cos(a) * rr - sz / 2,
                top: size / 2 + Math.sin(a) * rr - sz / 2,
                width: sz,
                height: sz,
                background: C.amberGlow,
                clipPath: 'polygon(50% 0%, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0% 50%, 39% 39%)',
                opacity: 0.4 + 0.6 * tw,
              }}
            />
          );
        })}
    </div>
  );
};
