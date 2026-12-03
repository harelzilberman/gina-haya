// pnpm --filter @gina-haya/manual-studio upload [clipId ...]
// Uploads out/<id>.mp4 + out/<id>.jpg to the public "manuals" bucket under
// clips/ (creates the bucket if missing). Uses SUPABASE_SERVICE_ROLE_KEY.
import fs from 'fs';
import path from 'path';
import { OUT_DIR, ensureBucket, supabaseOrNull, uploadFile, warn } from './lib';

const TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.jpg': 'image/jpeg' };

async function main() {
  const wanted = process.argv.slice(2).filter(a => !a.startsWith('-'));
  if (!fs.existsSync(OUT_DIR)) {
    warn('Nothing to upload: out/ does not exist. Run "render" first.');
    return;
  }
  const files = fs.readdirSync(OUT_DIR).filter(f => {
    const ext = path.extname(f);
    return ext in TYPES && (!wanted.length || wanted.includes(path.basename(f, ext)));
  });
  if (!files.length) {
    warn('No .mp4 / .jpg files to upload in out/.');
    return;
  }

  const sb = supabaseOrNull();
  if (!sb) process.exit(1);
  await ensureBucket(sb);

  for (const f of files) {
    await uploadFile(sb, `clips/${f}`, path.join(OUT_DIR, f), TYPES[path.extname(f)]);
    console.log(`↑ clips/${f}`);
  }
  console.log(`Uploaded ${files.length} file(s).`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
