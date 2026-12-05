import {
  AMBIENCE_DEFAULT_VOLUME,
  STEP_SOUND_DEFAULT_VOLUME,
  type ManualAmbience,
  type ManualStepSound,
  type ResolvedAmbience,
  type ResolvedStepSound,
  type SoundManifest,
} from '../types/manual';

// ── Soundscape: base names → public URLs ─────────────────────────────────────

/** Turns a storage path into a public URL (the API passes its manualAssetUrl). */
export type AssetUrl = (storagePath: string) => string;

const clamp01 = (v: number | undefined, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;

/** Every version of a base name as a cache-busted URL ([] when the name is not in the manifest). */
export function soundUrls(manifest: SoundManifest, base: string | undefined, assetUrl: AssetUrl): string[] {
  if (!base) return [];
  const versions = manifest[base];
  if (!Array.isArray(versions)) return [];
  return versions
    .filter(v => v && typeof v.file === 'string' && v.file)
    .map(v => `${assetUrl(v.file)}?v=${encodeURIComponent(v.hash)}`);
}

/** The manual's music bed, or undefined when it has none or none of its files exist. */
export function resolveAmbience(
  ambience: ManualAmbience | undefined, manifest: SoundManifest, assetUrl: AssetUrl,
): ResolvedAmbience | undefined {
  if (!ambience?.music) return undefined;
  const musicUrls = soundUrls(manifest, ambience.music, assetUrl);
  if (!musicUrls.length) return undefined;
  return { ...ambience, volume: clamp01(ambience.volume, AMBIENCE_DEFAULT_VOLUME), musicUrls };
}

/** A step's sound: missing base names give an empty list / no one-shot, never an error. */
export function resolveStepSound(
  sound: ManualStepSound | undefined, manifest: SoundManifest, assetUrl: AssetUrl,
): ResolvedStepSound | undefined {
  if (!sound) return undefined;
  const oneShotUrl = sound.oneShot ? soundUrls(manifest, sound.oneShot, assetUrl)[0] : undefined;
  return {
    ...sound,
    volume: clamp01(sound.volume, STEP_SOUND_DEFAULT_VOLUME),
    layerUrls: soundUrls(manifest, sound.layer, assetUrl),
    ...(oneShotUrl ? { oneShotUrl } : {}),
  };
}

/**
 * Picks a version index for a sound that just started: random, but never the
 * index used last time (when there is more than one). rnd in [0, 1).
 */
export function pickVariant(count: number, last: number | undefined, rnd: number = Math.random()): number {
  if (count <= 1) return 0;
  if (last === undefined || last < 0 || last >= count) return Math.min(count - 1, Math.floor(rnd * count));
  const i = Math.min(count - 2, Math.floor(rnd * (count - 1)));
  return i >= last ? i + 1 : i;
}
