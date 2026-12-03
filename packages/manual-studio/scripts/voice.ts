// pnpm --filter @gina-haya/manual-studio voice [slug ...]
// Chupchu's voice line for every step (he + en) via ElevenLabs → mp3 →
// "manuals" bucket at voice/<lang>/<slug>/<stepId>-<hash>.mp3, and the path is
// written back into the manual JSON. The hash covers text + voice + model +
// settings, so unchanged lines are skipped. Missing keys → warning, no-op:
// the player works without voice.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { OUT_DIR, ensureBucket, readManuals, supabaseOrNull, uploadFile, warn, writeManual } from './lib';

const MODEL_ID = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';
// Warm, slow, melodic: steadier delivery, a little expressiveness, slightly slower.
const VOICE_SETTINGS = {
  stability: 0.6,
  similarity_boost: 0.8,
  style: 0.3,
  use_speaker_boost: true,
  speed: 0.9,
};
const LANGS = ['he', 'en'] as const;

/** What the TTS reads: the line without decorative symbols (✦ etc.). */
function speakable(text: string): string {
  return text.replace(/[✦★☆✨🌱🌙]/gu, '').replace(/\s+/g, ' ').trim();
}

function lineHash(text: string, voiceId: string): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ text, voiceId, MODEL_ID, VOICE_SETTINGS }))
    .digest('hex')
    .slice(0, 10);
}

async function tts(text: string, apiKey: string, voiceId: string): Promise<Buffer> {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text, model_id: MODEL_ID, voice_settings: VOICE_SETTINGS }),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

async function main() {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) {
    warn('ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID not set — skipping voice generation. The manual player works without voice.');
    return;
  }
  const sb = supabaseOrNull();
  if (!sb) {
    warn('Cannot upload voice lines without Supabase credentials — skipping.');
    return;
  }
  await ensureBucket(sb);

  const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
  let generated = 0;
  let skipped = 0;

  for (const manual of readManuals()) {
    const { slug } = manual.data;
    if (wanted.length && !wanted.includes(slug)) continue;
    let changed = false;

    for (const step of manual.data.steps) {
      for (const lang of LANGS) {
        const text = speakable(step.chupchuLine[lang] ?? '');
        if (!text) continue;
        const hash = lineHash(text, voiceId);
        const storagePath = `voice/${lang}/${slug}/${step.id}-${hash}.mp3`;
        if (step.voice?.[lang] === storagePath) { skipped++; continue; }

        const local = path.join(OUT_DIR, storagePath);
        if (!fs.existsSync(local)) {
          fs.mkdirSync(path.dirname(local), { recursive: true });
          fs.writeFileSync(local, await tts(text, apiKey, voiceId));
          generated++;
          console.log(`♪ ${lang} ${slug}/${step.id}`);
        }
        await uploadFile(sb, storagePath, local, 'audio/mpeg');
        step.voice = { ...(step.voice ?? {}), [lang]: storagePath };
        changed = true;
      }
    }
    if (changed) {
      writeManual(manual);
      console.log(`✎ ${path.basename(manual.file)} updated`);
    }
  }
  console.log(`Voice: ${generated} generated, ${skipped} unchanged.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
