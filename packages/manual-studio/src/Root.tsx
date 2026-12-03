import React from 'react';
import { Composition, Folder } from 'remotion';
import { CLIPS } from './clips';
import { CLIP_FPS, CLIP_FRAMES, CLIP_SIZE } from './kit/loop';

export const RemotionRoot: React.FC = () => (
  <Folder name="manuals">
    {Object.entries(CLIPS).map(([id, Clip]) => (
      <Composition
        key={id}
        id={id}
        component={Clip}
        durationInFrames={CLIP_FRAMES}
        fps={CLIP_FPS}
        width={CLIP_SIZE}
        height={CLIP_SIZE}
      />
    ))}
  </Folder>
);
