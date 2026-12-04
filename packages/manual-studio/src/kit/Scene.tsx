import React from 'react';
import { AbsoluteFill } from 'remotion';
import { C } from './palette';
import { CLIP_SIZE, useLoop, wave } from './loop';

export type Mood = 'dawn' | 'morning' | 'afternoon' | 'dusk';

const SKIES: Record<Mood, [string, string, string]> = {
  dawn:      ['#b9a6bd', '#f1c79c', '#f8e4c0'],
  morning:   ['#f2e2bd', '#f6ecd3', '#eef0d8'],
  afternoon: ['#f0c98c', '#f5ddb0', '#f3e8cc'],
  dusk:      ['#6f5d86', '#d98f62', '#f2c48a'],
};

interface SceneProps {
  mood?: Mood;
  /** Where the warm light comes from (0..1080). */
  light?: { x: number; y: number };
  /** Draw the rolling hills + ground band. */
  landscape?: boolean;
  /** SVG content drawn in the sky, behind the hills (a rising sun or moon). */
  sky?: React.ReactNode;
  /** SVG content (drawn in a 1080×1080 viewBox). */
  children?: React.ReactNode;
  /** HTML layers above the SVG (e.g. Chupchu). */
  overlay?: React.ReactNode;
}

/**
 * Shared backdrop: sky gradient, soft light bloom, layered hills with gentle
 * parallax breathing, paper-grain texture and a warm vignette. No text.
 */
export const Scene: React.FC<SceneProps> = ({ mood = 'afternoon', light = { x: 820, y: 230 }, landscape = true, sky, children, overlay }) => {
  const { p } = useLoop();
  const [top, mid, low] = SKIES[mood];
  const drift = wave(p, 1) * 6;

  return (
    <AbsoluteFill style={{ backgroundColor: low }}>
      <svg width={CLIP_SIZE} height={CLIP_SIZE} viewBox={`0 0 ${CLIP_SIZE} ${CLIP_SIZE}`}>
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={top} />
            <stop offset="0.55" stopColor={mid} />
            <stop offset="1" stopColor={low} />
          </linearGradient>
          <radialGradient id="bloom" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#fff4d6" stopOpacity="0.85" />
            <stop offset="0.4" stopColor={C.amberGlow} stopOpacity="0.28" />
            <stop offset="1" stopColor={C.amberGlow} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hillFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9fb27a" />
            <stop offset="1" stopColor="#7f9a5c" />
          </linearGradient>
          <linearGradient id="hillNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={C.moss} />
            <stop offset="1" stopColor={C.leafDeep} />
          </linearGradient>
          <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={C.soilLight} />
            <stop offset="1" stopColor={C.soilDeep} />
          </linearGradient>
          <radialGradient id="vignette" cx="0.5" cy="0.45" r="0.75">
            <stop offset="0.6" stopColor="#2a1a0c" stopOpacity="0" />
            <stop offset="1" stopColor="#2a1a0c" stopOpacity="0.42" />
          </radialGradient>
          <filter id="soft" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <filter id="softer" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="9" />
          </filter>
          <filter id="shadow" x="-20%" y="-20%" width="140%" height="160%">
            <feDropShadow dx="0" dy="14" stdDeviation="14" floodColor="#2a1708" floodOpacity="0.35" />
          </filter>
          <filter id="grain" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.5" />
            </feComponentTransfer>
          </filter>
        </defs>

        <rect width={CLIP_SIZE} height={CLIP_SIZE} fill="url(#sky)" />
        <circle cx={light.x} cy={light.y} r={420} fill="url(#bloom)" />
        {sky && (
          <>
            {/* the sky layer only shows above the far hill's (soft) ridge, so a sun or moon can rise from behind it */}
            <clipPath id="sky-above-hills">
              <path d={landscape
                ? `M-40 ${650 + drift} C 180 ${570 + drift} 360 ${620 + drift} 560 ${590 + drift} S 920 ${550 + drift} 1120 ${610 + drift} L 1120 -40 L -40 -40 Z`
                : `M -40 -40 H 1120 V 1120 H -40 Z`} />
            </clipPath>
            <g clipPath="url(#sky-above-hills)">{sky}</g>
          </>
        )}

        {landscape && (
          <g>
            <path
              filter="url(#soft)"
              d={`M-40 ${640 + drift} C 180 ${560 + drift} 360 ${610 + drift} 560 ${580 + drift} S 920 ${540 + drift} 1120 ${600 + drift} L 1120 1120 L -40 1120 Z`}
              fill="url(#hillFar)"
              opacity={0.85}
            />
            <path
              d={`M-40 ${720 - drift} C 220 ${660 - drift} 420 ${730 - drift} 640 ${690 - drift} S 960 ${650 - drift} 1120 ${700 - drift} L 1120 1120 L -40 1120 Z`}
              fill="url(#hillNear)"
            />
            <path d="M-40 800 C 260 770 760 790 1120 772 L 1120 1120 L -40 1120 Z" fill="url(#ground)" />
          </g>
        )}

        {children}

        <rect width={CLIP_SIZE} height={CLIP_SIZE} fill="url(#vignette)" />
        <rect width={CLIP_SIZE} height={CLIP_SIZE} filter="url(#grain)" opacity={0.07} style={{ mixBlendMode: 'multiply' }} />
      </svg>
      {overlay}
    </AbsoluteFill>
  );
};
