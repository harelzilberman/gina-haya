"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.soundUrls = soundUrls;
exports.resolveAmbience = resolveAmbience;
exports.resolveStepSound = resolveStepSound;
exports.pickVariant = pickVariant;
const manual_1 = require("../types/manual");
const clamp01 = (v, fallback) => typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
/** Every version of a base name as a cache-busted URL ([] when the name is not in the manifest). */
function soundUrls(manifest, base, assetUrl) {
    if (!base)
        return [];
    const versions = manifest[base];
    if (!Array.isArray(versions))
        return [];
    return versions
        .filter(v => v && typeof v.file === 'string' && v.file)
        .map(v => `${assetUrl(v.file)}?v=${encodeURIComponent(v.hash)}`);
}
/** The manual's music bed, or undefined when it has none or none of its files exist. */
function resolveAmbience(ambience, manifest, assetUrl) {
    if (!ambience?.music)
        return undefined;
    const musicUrls = soundUrls(manifest, ambience.music, assetUrl);
    if (!musicUrls.length)
        return undefined;
    return { ...ambience, volume: clamp01(ambience.volume, manual_1.AMBIENCE_DEFAULT_VOLUME), musicUrls };
}
/** A step's sound: missing base names give an empty list / no one-shot, never an error. */
function resolveStepSound(sound, manifest, assetUrl) {
    if (!sound)
        return undefined;
    const oneShotUrl = sound.oneShot ? soundUrls(manifest, sound.oneShot, assetUrl)[0] : undefined;
    return {
        ...sound,
        volume: clamp01(sound.volume, manual_1.STEP_SOUND_DEFAULT_VOLUME),
        layerUrls: soundUrls(manifest, sound.layer, assetUrl),
        ...(oneShotUrl ? { oneShotUrl } : {}),
    };
}
/**
 * Picks a version index for a sound that just started: random, but never the
 * index used last time (when there is more than one). rnd in [0, 1).
 */
function pickVariant(count, last, rnd = Math.random()) {
    if (count <= 1)
        return 0;
    if (last === undefined || last < 0 || last >= count)
        return Math.min(count - 1, Math.floor(rnd * count));
    const i = Math.min(count - 2, Math.floor(rnd * (count - 1)));
    return i >= last ? i + 1 : i;
}
//# sourceMappingURL=manualSound.js.map