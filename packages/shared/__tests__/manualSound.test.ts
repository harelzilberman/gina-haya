/**
 * Soundscape: base names → URLs through the manifest, missing names left out,
 * every version returned, variant picking, and the manuals' sound assignments.
 * Run with: npx tsx packages/shared/__tests__/manualSound.test.ts
 */
import assert from 'assert';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlic from '../data/manuals/garlic-spray.json';
import manifestJson from '../data/manuals/sounds.json';
import { soundUrls, resolveAmbience, resolveStepSound, pickVariant } from '../src/utils/manualSound';
import { AMBIENCE_DEFAULT_VOLUME, type Manual, type SoundManifest } from '../src/types/manual';

const asset = (p: string) => `https://cdn.test/manuals/${p}`;
const manifest: SoundManifest = {
  'birds-morning': [
    { file: 'sound/birds-morning.mp3', seconds: 28.1, hash: 'aaa111' },
    { file: 'sound/birds-morning-2.mp3', seconds: 29.4, hash: 'bbb222' },
    { file: 'sound/birds-morning-4.mp3', seconds: 27.9, hash: 'ccc333' },
  ],
  'music-bed': [{ file: 'sound/music-bed.mp3', seconds: 44, hash: 'ddd444' }],
  chime: [{ file: 'sound/chime.mp3', seconds: 2.4, hash: 'eee555' }],
};

// ── soundUrls: all versions, in order, cache-busted ──────────────────────────
{
  assert.deepEqual(soundUrls(manifest, 'birds-morning', asset), [
    'https://cdn.test/manuals/sound/birds-morning.mp3?v=aaa111',
    'https://cdn.test/manuals/sound/birds-morning-2.mp3?v=bbb222',
    'https://cdn.test/manuals/sound/birds-morning-4.mp3?v=ccc333',
  ]);
  assert.deepEqual(soundUrls(manifest, 'garlic-crush', asset), [], 'missing base name → []');
  assert.deepEqual(soundUrls(manifest, undefined, asset), []);
  assert.deepEqual(soundUrls({ x: 'nonsense' } as unknown as SoundManifest, 'x', asset), [], 'bad manifest entry → []');
}

// ── resolveAmbience ──────────────────────────────────────────────────────────
{
  const a = resolveAmbience({ music: 'music-bed' }, manifest, asset)!;
  assert.equal(a.volume, AMBIENCE_DEFAULT_VOLUME);
  assert.deepEqual(a.musicUrls, ['https://cdn.test/manuals/sound/music-bed.mp3?v=ddd444']);
  assert.equal(resolveAmbience({ music: 'music-bed', volume: 3 }, manifest, asset)!.volume, 1, 'volume clamped');
  assert.equal(resolveAmbience({ music: 'nope' }, manifest, asset), undefined, 'missing music → omitted');
  assert.equal(resolveAmbience(undefined, manifest, asset), undefined);
}

// ── resolveStepSound ─────────────────────────────────────────────────────────
{
  const s = resolveStepSound({ layer: 'birds-morning', oneShot: 'chime' }, manifest, asset)!;
  assert.equal(s.volume, 1);
  assert.equal(s.layerUrls.length, 3, 'every version returned');
  assert.equal(s.oneShotUrl, 'https://cdn.test/manuals/sound/chime.mp3?v=eee555');
  assert.equal(s.layer, 'birds-morning', 'base name kept');

  const missing = resolveStepSound({ layer: 'garlic-crush', oneShot: 'chime', volume: 0.5 }, { ...manifest, chime: [] }, asset)!;
  assert.deepEqual(missing.layerUrls, [], 'missing layer → no URLs, no error');
  assert.equal(missing.oneShotUrl, undefined, 'missing one-shot omitted');
  assert.ok(!('oneShotUrl' in missing));
  assert.equal(missing.volume, 0.5);
  assert.equal(resolveStepSound(undefined, manifest, asset), undefined);
}

// ── pickVariant: random, never the same index twice in a row ─────────────────
{
  assert.equal(pickVariant(1, 0, 0.9), 0);
  assert.equal(pickVariant(0, undefined, 0.5), 0);
  assert.equal(pickVariant(3, undefined, 0), 0);
  assert.equal(pickVariant(3, undefined, 0.999), 2);
  for (let count = 2; count <= 6; count++) {
    for (let last = 0; last < count; last++) {
      const seen = new Set<number>();
      for (let k = 0; k < 200; k++) {
        const i = pickVariant(count, last, k / 200);
        assert.ok(i >= 0 && i < count, 'in range');
        assert.notEqual(i, last, `count ${count}: never repeats ${last}`);
        seen.add(i);
      }
      assert.equal(seen.size, count - 1, 'every other version reachable');
    }
  }
}

// ── The manuals' assignments (base names only) ───────────────────────────────
{
  const expected: Record<string, Record<string, [string, string?]>> = {
    bd500: { gather: ['birds-morning'], water: ['water-pour'], stir: ['water-stir'], timing: ['evening-crickets'], spray: ['water-drops-soil'], done: ['bees-garden', 'chime'] },
    'bed-prep': {
      gather: ['birds-morning'], timing: ['birds-morning'], 'soil-test': ['birds-morning'], weeds: ['birds-morning'],
      loosen: ['soil-dig'], compost: ['compost-fork'], bd500: ['water-drops-soil'], mulch: ['straw-rustle'], done: ['bees-garden', 'chime'],
    },
    'garlic-spray': {
      gather: ['birds-morning'], problem: ['birds-morning'], steep: ['garlic-crush'], strain: ['water-pour'],
      test: ['birds-morning'], spray: ['fine-mist-spray'], plan: ['birds-morning'], done: ['bees-garden', 'chime'],
    },
  };
  for (const raw of [bd500, bedPrep, garlic]) {
    const m = raw as unknown as Manual;
    assert.equal(m.ambience?.music, 'music-bed', `${m.slug}: music bed`);
    const exp = expected[m.slug];
    assert.deepEqual(m.steps.map(s => s.id), Object.keys(exp), `${m.slug}: steps`);
    for (const s of m.steps) {
      const [layer, oneShot] = exp[s.id];
      assert.equal(s.sound?.layer, layer, `${m.slug}/${s.id} layer`);
      assert.equal(s.sound?.oneShot, oneShot, `${m.slug}/${s.id} one-shot`);
      assert.ok(!/\.mp3|\//.test(s.sound!.layer!), 'base names only, never files');
    }
  }
}

// ── The real manifest written by sound:build ─────────────────────────────────
{
  const real = manifestJson as unknown as SoundManifest;
  for (const [base, versions] of Object.entries(real)) {
    assert.ok(Array.isArray(versions) && versions.length > 0, `${base}: at least one version`);
    for (const v of versions) {
      assert.ok(v.file.startsWith('sound/') && v.file.endsWith('.mp3'), `${base}: file path ${v.file}`);
      assert.ok(new RegExp(`^sound/${base}(-\\d+)?\\.mp3$`).test(v.file), `${base}: version file ${v.file}`);
      assert.ok(v.seconds > 0 && /^[0-9a-f]{8,}$/.test(v.hash), `${base}: seconds + hash`);
    }
  }
  // Every sound a manual names either resolves or is simply absent
  const m = garlic as unknown as Manual;
  const r = resolveStepSound(m.steps.find(s => s.id === 'steep')!.sound, real, asset)!;
  assert.equal(r.layerUrls.length, real['garlic-crush']?.length ?? 0);
}

console.log('manualSound: all assertions passed');
