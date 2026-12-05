// pnpm --filter @gina-haya/manual-studio upload [clipId ...]
// Uploads out/<id>.mp4 + out/<id>.jpg to the public "manuals" bucket under
// clips/ (creates the bucket if missing). Uses SUPABASE_SERVICE_ROLE_KEY.
// Records each file's content hash in packages/shared/data/manuals/clips.json:
// the API serves the clips as ?v=<hash>, so a re-render is never served stale.
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { OUT_DIR, STUDIO_DIR, ensureBucket, supabaseOrNull, uploadFile, warn } from './lib';

const MANIFEST_FILE = path.resolve(STUDIO_DIR, '../shared/data/manuals/clips.json');
const shortHash = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 10);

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

  const manifest: Record<string, string> = fs.existsSync(MANIFEST_FILE)
    ? JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'))
    : {};
  for (const f of files) {
    const file = path.join(OUT_DIR, f);
    await uploadFile(sb, `clips/${f}`, file, TYPES[path.extname(f)]);
    manifest[f] = shortHash(file);
    // written after every file, so a failed run still records what did go up
    const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(MANIFEST_FILE, `${JSON.stringify(sorted, null, 2)}
`);
    console.log(`↑ clips/${f}`);
  }
  console.log(`Uploaded ${files.length} file(s). Commit packages/shared/data/manuals/clips.json so the API serves the new hashes.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
