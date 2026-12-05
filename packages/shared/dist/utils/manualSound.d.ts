import { type ManualAmbience, type ManualStepSound, type ResolvedAmbience, type ResolvedStepSound, type SoundManifest } from '../types/manual';
/** Turns a storage path into a public URL (the API passes its manualAssetUrl). */
export type AssetUrl = (storagePath: string) => string;
/** Every version of a base name as a cache-busted URL ([] when the name is not in the manifest). */
export declare function soundUrls(manifest: SoundManifest, base: string | undefined, assetUrl: AssetUrl): string[];
/** The manual's music bed, or undefined when it has none or none of its files exist. */
export declare function resolveAmbience(ambience: ManualAmbience | undefined, manifest: SoundManifest, assetUrl: AssetUrl): ResolvedAmbience | undefined;
/** A step's sound: missing base names give an empty list / no one-shot, never an error. */
export declare function resolveStepSound(sound: ManualStepSound | undefined, manifest: SoundManifest, assetUrl: AssetUrl): ResolvedStepSound | undefined;
/**
 * Picks a version index for a sound that just started: random, but never the
 * index used last time (when there is more than one). rnd in [0, 1).
 */
export declare function pickVariant(count: number, last: number | undefined, rnd?: number): number;
//# sourceMappingURL=manualSound.d.ts.map