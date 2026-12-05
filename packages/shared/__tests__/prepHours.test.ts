/**
 * BD 500 application hours from sunrise / sunset, checked for Gan Hashomron
 * (32.47 N, 34.98 E, Asia/Jerusalem) in winter and summer.
 * Run with: npx tsx packages/shared/__tests__/prepHours.test.ts
 */
import assert from 'assert';
import { prepDayHours, describePrepDayHours, describePrepStirHint, type PrepDayHours } from '../src/utils/prepHours';

const GAN_HASHOMRON = { lat: 32.47, lon: 34.98, tz: 'Asia/Jerusalem' };

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
/** Within `tol` minutes of the expected "HH:MM". */
function near(actual: string, expected: string, tol: number, label: string) {
  const d = Math.abs(toMin(actual) - toMin(expected));
  assert.ok(d <= tol, `${label}: ${actual} is not within ${tol} min of ${expected}`);
}

/** The window shape is the same every day: rounding to 5 min may shift an edge by up to 5. */
function checkShape(h: PrepDayHours, label: string) {
  assert.ok(h.afternoon, `${label}: BD 500 has an afternoon window`);
  assert.equal(h.afternoon.end, h.sunset, `${label}: afternoon ends at sunset`);
  near(h.afternoon.start, h.sunset, 150 + 5, `${label}: afternoon start`);
  assert.ok(Math.abs(toMin(h.sunset) - toMin(h.afternoon.start) - 150) <= 5, `${label}: afternoon is 2.5 h`);
  assert.equal(h.afternoon.stirFrom, h.afternoon.start, `${label}: stir from the window start`);
  assert.ok(Math.abs(toMin(h.sunset) - toMin(h.afternoon.stirBy) - 90) <= 5, `${label}: stir by 1.5 h before sunset`);
  assert.equal(h.morning.start, h.sunrise, `${label}: morning starts at sunrise`);
  assert.ok(Math.abs(toMin(h.morning.end) - toMin(h.sunrise) - 120) <= 5, `${label}: morning is 2 h`);
  for (const t of [h.sunrise, h.sunset, h.afternoon.start, h.morning.end]) {
    assert.equal(toMin(t) % 5, 0, `${label}: ${t} rounded to 5 min`);
  }
}

// ── Winter solstice (IST, UTC+2): sunrise ≈ 06:35, sunset ≈ 16:40 ───────────
const winter = prepDayHours('BD500', '2026-12-21', GAN_HASHOMRON.lat, GAN_HASHOMRON.lon, GAN_HASHOMRON.tz)!;
assert.ok(winter, 'winter hours');
near(winter.sunrise, '06:35', 10, 'winter sunrise');
near(winter.sunset, '16:40', 10, 'winter sunset');
near(winter.afternoon!.start, '14:10', 10, 'winter afternoon start');
checkShape(winter, 'winter');

// ── Summer solstice (IDT, UTC+3): sunrise ≈ 05:35, sunset ≈ 19:50 ───────────
const summer = prepDayHours('BD500', '2026-06-21', GAN_HASHOMRON.lat, GAN_HASHOMRON.lon, GAN_HASHOMRON.tz)!;
assert.ok(summer, 'summer hours');
near(summer.sunrise, '05:35', 10, 'summer sunrise');
near(summer.sunset, '19:50', 10, 'summer sunset');
near(summer.afternoon!.start, '17:20', 10, 'summer afternoon start');
checkShape(summer, 'summer');

// ── Text ────────────────────────────────────────────────────────────────────
const line = describePrepDayHours(winter);
assert.equal(
  line.he,
  `אחר הצהריים ${winter.afternoon!.start}–${winter.sunset} (מומלץ) · בוקר ${winter.sunrise}–${winter.morning.end} (אפשרי גם)`,
);
assert.ok(describePrepStirHint(winter).he.includes(`התחילו לערבב בשעה ${winter.afternoon!.start}`));

// ── No rule / no sunset ─────────────────────────────────────────────────────
assert.equal(
  prepDayHours('CPP', '2026-12-21', GAN_HASHOMRON.lat, GAN_HASHOMRON.lon, GAN_HASHOMRON.tz)!.afternoon!.start,
  winter.afternoon!.start,
  'CPP uses the BD 500 afternoon window',
);
assert.equal(prepDayHours('BD500', '2026-06-21', 78.2, 15.6, 'Arctic/Longyearbyen'), null, 'midnight sun → null');

console.log('winter:', line.he);
console.log('summer:', describePrepDayHours(summer).he);
console.log('prepHours: all assertions passed');
