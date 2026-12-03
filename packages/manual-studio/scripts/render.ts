// pnpm --filter @gina-haya/manual-studio render [clipId ...]
// Renders every clip (or the given ids) to out/<id>.mp4 (H.264, CRF 26,
// preset veryfast, no audio) plus out/<id>.jpg — the poster, frame 0.
import fs from 'fs';
import path from 'path';
import { bundle } from '@remotion/bundler';
import { getCompositions, renderMedia, renderStill } from '@remotion/renderer';
import { OUT_DIR, STUDIO_DIR } from './lib';

async function main() {
  const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
  fs.mkdirSync(OUT_DIR, { recursive: true });

  console.log('Bundling…');
  const serveUrl = await bundle({ entryPoint: path.join(STUDIO_DIR, 'src/index.ts') });
  const all = await getCompositions(serveUrl);
  const unknown = wanted.filter(id => !all.some(c => c.id === id));
  if (unknown.length) {
    console.error(`Unknown clip id(s): ${unknown.join(', ')}\nAvailable: ${all.map(c => c.id).join(', ')}`);
    process.exit(1);
  }
  const comps = wanted.length ? all.filter(c => wanted.includes(c.id)) : all;

  for (const composition of comps) {
    const mp4 = path.join(OUT_DIR, `${composition.id}.mp4`);
    const jpg = path.join(OUT_DIR, `${composition.id}.jpg`);
    const started = Date.now();
    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      crf: 26,
      x264Preset: 'veryfast',
      pixelFormat: 'yuv420p',
      muted: true,
      outputLocation: mp4,
      onProgress: ({ progress }) => process.stdout.write(`\r${composition.id}: ${Math.round(progress * 100)}%   `),
    });
    await renderStill({ composition, serveUrl, frame: 0, output: jpg, imageFormat: 'jpeg', jpegQuality: 85 });
    const kb = Math.round(fs.statSync(mp4).size / 1024);
    console.log(`\r${composition.id}: ${path.relative(STUDIO_DIR, mp4)} (${kb} KB) + poster · ${((Date.now() - started) / 1000).toFixed(1)}s`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
