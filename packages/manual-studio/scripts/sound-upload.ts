// pnpm --filter @gina-haya/manual-studio sound:upload [name ...]
// Uploads out/sound/*.mp3 (from sound:build) to the public "manuals" bucket
// under sound/, overwriting, with a one-year cache. Clients load every file as
// ?v=<hash> from the manifest, so a re-upload under the same name is never
// served stale. Uses SUPABASE_SERVICE_ROLE_KEY.
import fs from 'fs';
import path from 'path';
import { OUT_DIR, ensureBucket, supabaseOrNull, uploadFile, warn } from './lib';

const SOUND_OUT = path.join(OUT_DIR, 'sound');
const YEAR = String(60 * 60 * 24 * 365);

async function main() {
  const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
  const base = (f: string) => path.basename(f, '.mp3').replace(/-\d+$/, '');
  const files = fs.existsSync(SOUND_OUT)
    ? fs.readdirSync(SOUND_OUT).filter(f => f.endsWith('.mp3') && (!wanted.length || wanted.includes(base(f))))
    : [];
  if (!files.length) {
    warn('No .mp3 files in out/sound/. Run "sound:build" first.');
    return;
  }

  const sb = supabaseOrNull();
  if (!sb) process.exit(1);
  await ensureBucket(sb);

  for (const f of files.sort()) {
    await uploadFile(sb, `sound/${f}`, path.join(SOUND_OUT, f), 'audio/mpeg', YEAR);
    console.log(`↑ sound/${f}`);
  }
  console.log(`Uploaded ${files.length} file(s). Commit packages/shared/data/manuals/sounds.json so the API serves the new hashes.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
