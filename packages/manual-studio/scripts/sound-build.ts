// pnpm --filter @gina-haya/manual-studio sound:build [name ...]
//
// Turns the kept takes in sound/source/ into loop-ready mp3s in out/sound/,
// writes the manifest packages/shared/data/manuals/sounds.json (read by the
// API) and sound/provenance.json. Works from PowerShell, cmd or bash: ffmpeg is
// run directly (no shell), from PATH or from $FFMPEG (the program or its folder).
//
// - Versions: <name>.mp3, <name>-2.mp3, <name>-3.mp3 … (gaps allowed); <name>
//   must be a "name" in sound/sounds.json. Other files are warned about and
//   skipped. A byte-identical copy of another take is skipped too.
// - Music beds (music-bed*): trim silence, 3 s equal-power loop crossfade,
//   −24 LUFS (gain + −2 dBFS limiter), stereo, 96 kbps.
// - Step layers (the rest): trim silence, 12 kHz high-cut, short fades at the
//   cut points, 1.5 s loop crossfade, −26 LUFS, mono, 96 kbps.
// - chime.mp3: three soft synthesized notes (the timer's C–E–G chime).
// Never writes inside sound/source/ or sound/candidates/.
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { STUDIO_DIR, OUT_DIR, warn } from './lib';

const SOUND_DIR = path.join(STUDIO_DIR, 'sound');
const SOURCE_DIR = path.join(SOUND_DIR, 'source');
const LIST_FILE = path.join(SOUND_DIR, 'sounds.json');
const PROVENANCE_FILE = path.join(SOUND_DIR, 'provenance.json');
const OUT_SOUND = path.join(OUT_DIR, 'sound');
const MANIFEST_FILE = path.resolve(STUDIO_DIR, '../shared/data/manuals/sounds.json');
/** $FFMPEG may name the program or the folder it is in; otherwise ffmpeg from PATH. */
function tool(name: 'ffmpeg' | 'ffprobe'): string {
  const env = process.env[name.toUpperCase()] || process.env.FFMPEG;
  if (!env) return name;
  const isDir = (() => { try { return fs.statSync(env).isDirectory(); } catch { return false; } })();
  if (isDir) return path.join(env, name);
  return name === 'ffmpeg' || process.env.FFPROBE ? env : path.join(path.dirname(env), name);
}
const FFMPEG = tool('ffmpeg');
const FFPROBE = tool('ffprobe');

const AUDIO_EXT = new Set(['.mp3', '.wav', '.flac', '.ogg', '.m4a']);
const ORIGIN = 'generated locally (ComfyUI, Stable Audio 3 Medium)';
const WORKFLOW = 'audio_stable_audio_3_medium';
const LICENSE = 'own generation, no third-party content';

interface Profile { kind: 'music' | 'layer'; lufs: number; crossfade: number; channels: 1 | 2; highCut?: number; edgeFade?: number }
const MUSIC: Profile = { kind: 'music', lufs: -24, crossfade: 3, channels: 2 };
const LAYER: Profile = { kind: 'layer', lufs: -26, crossfade: 1.5, channels: 1, highCut: 12000, edgeFade: 0.06 };
const profileFor = (base: string) => (base.startsWith('music-bed') ? MUSIC : LAYER);

const SILENCE = 'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-50dB';
const MP3 = ['-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '44100', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact'];

interface SoundDef { name: string; prompt: string; category?: string; seconds?: number }
interface Take { file: string; base: string; version: number; full: string }
interface Built { base: string; version: number; file: string; seconds: number; hash: string; lufs: number }
interface Skipped { file: string; reason: string }

// ── ffmpeg helpers ───────────────────────────────────────────────────────────

function run(bin: string, args: string[]): string {
  const r = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true });
  if (r.error) throw new Error(`${bin}: ${r.error.message}`);
  if (r.status !== 0) throw new Error(`${bin} ${args.join(' ')}\n${(r.stderr || '').slice(-2000)}`);
  return `${r.stdout ?? ''}${r.stderr ?? ''}`;
}
const ffmpeg = (args: string[]) => run(FFMPEG, ['-hide_banner', '-nostdin', '-y', ...args]);

function duration(file: string): number {
  const out = run(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]);
  const d = parseFloat(out.trim());
  if (!Number.isFinite(d)) throw new Error(`cannot read the duration of ${file}`);
  return d;
}

/** Integrated loudness (LUFS) as EBU R128 measures it. */
function measureLufs(file: string): number {
  const out = ffmpeg(['-i', file, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-']);
  const m = [...out.matchAll(/I:\s+(-?[\d.]+|-inf)\s+LUFS/g)].pop();
  return m && m[1] !== '-inf' ? parseFloat(m[1]) : -Infinity;
}

const shortHash = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;

// ── Processing ───────────────────────────────────────────────────────────────

function processTake(take: Take, tmp: string): Built {
  const prof = profileFor(take.base);
  const stem = path.basename(take.file, path.extname(take.file));
  const trimmed = path.join(tmp, `${stem}.trim.wav`);
  const looped = path.join(tmp, `${stem}.loop.wav`);
  const out = path.join(OUT_SOUND, `${stem}.mp3`);

  // 1. Trim silence at both ends (+ high-cut and short fades at the cuts for layers)
  const pre = [SILENCE, 'areverse', SILENCE, 'areverse'];
  if (prof.highCut) pre.push(`lowpass=f=${prof.highCut}`);
  if (prof.edgeFade) pre.push(`afade=t=in:d=${prof.edgeFade}`, 'areverse', `afade=t=in:d=${prof.edgeFade}`, 'areverse');
  ffmpeg(['-i', take.full, '-af', pre.join(','), '-ac', String(prof.channels), '-ar', '44100', '-c:a', 'pcm_s16le', trimmed]);

  // 2. Seamless loop: the tail fades out over the head fading in (equal power),
  //    so the end of the file runs straight into its start.
  const L = duration(trimmed);
  const X = Math.min(prof.crossfade, L / 4);
  if (L < 2) throw new Error(`only ${L.toFixed(2)} s left after trimming silence`);
  const graph = [
    `[0:a]asplit=3[a][b][c]`,
    `[a]atrim=0:${X},asetpts=PTS-STARTPTS,afade=t=in:d=${X}:curve=qsin[h]`,
    `[b]atrim=start=${L - X},asetpts=PTS-STARTPTS,afade=t=out:d=${X}:curve=qsin[t]`,
    `[c]atrim=start=${X}:end=${L - X},asetpts=PTS-STARTPTS[m]`,
    `[h][t]amix=inputs=2:normalize=0:duration=longest[x]`,
    `[x][m]concat=n=2:v=0:a=1[out]`,
  ].join(';');
  ffmpeg(['-i', trimmed, '-filter_complex', graph, '-map', '[out]', '-c:a', 'pcm_s16le', looped]);

  // 3. Loudness: gain to the target, a −2 dBFS peak limiter, then one
  //    correction pass if the limiter pulled it more than 0.3 dB short.
  const encode = (gainDb: number) => ffmpeg(['-i', looped, '-af',
    `volume=${gainDb.toFixed(2)}dB,alimiter=limit=0.79:level=disabled:attack=5:release=80,aresample=44100`,
    '-ac', String(prof.channels), ...MP3, out]);
  let gain = prof.lufs - measureLufs(looped);
  encode(gain);
  const err = prof.lufs - measureLufs(out);
  if (Math.abs(err) > 0.3) { gain += err; encode(gain); }

  return { base: take.base, version: take.version, file: `sound/${stem}.mp3`, seconds: r2(L - X), hash: shortHash(out), lufs: measureLufs(out) };
}

/** The completion chime: C5–E5–G5, soft attack, long exponential decay. */
function buildChime(): Built {
  const out = path.join(OUT_SOUND, 'chime.mp3');
  const note = (f: number, at: number) =>
    `(gte(t,${at})*min(1,(t-${at})/0.03)*exp(-2.6*(t-${at}))*(sin(2*PI*${f}*(t-${at}))+0.25*sin(4*PI*${f}*(t-${at}))))`;
  const expr = `0.16*(${note(523.25, 0)}+${note(659.25, 0.28)}+${note(783.99, 0.56)})`;
  ffmpeg(['-f', 'lavfi', '-i', `aevalsrc='${expr}':s=44100:d=2.6`, '-af', 'afade=t=out:st=2.2:d=0.4', '-ac', '1', ...MP3, out]);
  return { base: 'chime', version: 1, file: 'sound/chime.mp3', seconds: r2(duration(out)), hash: shortHash(out), lufs: measureLufs(out) };
}

// ── Source files ─────────────────────────────────────────────────────────────

function collectTakes(names: Set<string>, skipped: Skipped[]): Take[] {
  if (!fs.existsSync(SOURCE_DIR)) return [];
  const takes: Take[] = [];
  for (const file of fs.readdirSync(SOURCE_DIR).sort()) {
    const full = path.join(SOURCE_DIR, file);
    if (!fs.statSync(full).isFile()) continue;
    const ext = path.extname(file).toLowerCase();
    if (!AUDIO_EXT.has(ext)) continue;
    const stem = path.basename(file, path.extname(file));
    const numbered = /^(.+)-(\d+)$/.exec(stem);
    if (names.has(stem)) takes.push({ file, base: stem, version: 1, full });
    else if (numbered && names.has(numbered[1])) takes.push({ file, base: numbered[1], version: parseInt(numbered[2], 10), full });
    else {
      warn(`${file}: its base name is not in sound/sounds.json — not processed`);
      skipped.push({ file, reason: 'base name not in sounds.json' });
    }
  }
  return takes.sort((a, b) => a.base.localeCompare(b.base) || a.version - b.version);
}

const sourceHash = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main() {
  const only = process.argv.slice(2).filter(a => !a.startsWith('-'));
  try { run(FFMPEG, ['-version']); } catch {
    console.error(`ffmpeg not found (looked for "${FFMPEG}"). Install it on PATH or set FFMPEG to its full path.`);
    process.exit(1);
  }

  const list = JSON.parse(fs.readFileSync(LIST_FILE, 'utf8')) as { sounds: SoundDef[] };
  const defs = new Map(list.sounds.map(s => [s.name, s]));
  const skipped: Skipped[] = [];
  const takes = collectTakes(new Set(defs.keys()), skipped);

  // Byte-identical copies of another take would only repeat it: skip them
  const firstByHash = new Map<string, Take>();
  const dupOf = new Map<string, string>();
  for (const t of takes) {
    const h = sourceHash(t.full);
    const first = firstByHash.get(h);
    if (first) {
      dupOf.set(t.file, first.file);
      warn(`${t.file}: identical to ${first.file} — skipped`);
      skipped.push({ file: t.file, reason: `identical copy of ${first.file}` });
    } else firstByHash.set(h, t);
  }

  // Provenance for every take in source/ whose base name is known
  const provenance = takes.map(t => {
    const def = defs.get(t.base)!;
    return {
      file: t.file,
      base: t.base,
      version: t.version,
      origin: ORIGIN,
      workflow: WORKFLOW,
      prompt: def.prompt,
      date: fs.statSync(t.full).mtime.toISOString(),
      license: LICENSE,
      ...(dupOf.has(t.file) ? { duplicateOf: dupOf.get(t.file), used: false } : { used: true }),
    };
  });
  fs.writeFileSync(PROVENANCE_FILE, `${JSON.stringify({
    _note: 'Written by "pnpm sound:build" from sound/sounds.json and the files in sound/source/. Do not edit by hand.',
    files: provenance,
  }, null, 2)}\n`);

  fs.mkdirSync(OUT_SOUND, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gh-sound-'));
  const built: Built[] = [];
  const todo = takes.filter(t => !dupOf.has(t.file));
  try {
    // Keep what a partial run (names given) does not rebuild
    const previous: Record<string, Array<{ file: string; seconds: number; hash: string }>> =
      only.length && fs.existsSync(MANIFEST_FILE) ? JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8')) : {};
    for (const t of todo) {
      if (only.length && !only.includes(t.base)) continue;
      process.stdout.write(`… ${t.file}\r`);
      try {
        built.push(processTake(t, tmp));
      } catch (err: any) {
        warn(`${t.file}: ${String(err?.message ?? err).split('\n')[0]} — skipped`);
        skipped.push({ file: t.file, reason: String(err?.message ?? err).split('\n')[0] });
      }
    }
    if (!only.length || only.includes('chime')) built.push(buildChime());

    const manifest: Record<string, Array<{ file: string; seconds: number; hash: string }>> = {};
    for (const [base, versions] of Object.entries(previous)) {
      if (!built.some(b => b.base === base)) manifest[base] = versions;
    }
    for (const b of built) (manifest[b.base] ??= []).push({ file: b.file, seconds: b.seconds, hash: b.hash });
    const sorted = Object.fromEntries(Object.keys(manifest).sort().map(k => [k, manifest[k]]));
    fs.writeFileSync(MANIFEST_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  // Report
  console.log('\nbase name             ver  seconds   LUFS  file');
  for (const b of built) {
    console.log(`${b.base.padEnd(21)} ${String(b.version).padStart(3)}  ${b.seconds.toFixed(2).padStart(7)}  ${b.lufs.toFixed(1).padStart(5)}  ${b.file}`);
  }
  if (skipped.length) {
    console.log('\nskipped:');
    for (const s of skipped) console.log(`  ${s.file}: ${s.reason}`);
  }
  const missing = [...defs.keys()].filter(n => !takes.some(t => t.base === n));
  if (missing.length) console.log(`\nno takes in sound/source/ yet: ${missing.join(', ')}`);
  console.log(`\nWrote ${built.length} file(s) to out/sound/, ${path.relative(process.cwd(), MANIFEST_FILE)} and sound/provenance.json.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
