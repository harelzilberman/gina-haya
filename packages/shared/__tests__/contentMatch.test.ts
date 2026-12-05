/**
 * Hebrew normalization and related-content ranking, on the real articles.json
 * and manuals data.
 * Run with: npx tsx packages/shared/__tests__/contentMatch.test.ts
 */
import assert from 'assert';
import articlesData from '../data/articles.json';
import manualsIndex from '../data/manuals/index.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlicSpray from '../data/manuals/garlic-spray.json';
import bd501 from '../data/manuals/bd501.json';
import {
  normalizeForMatch,
  tagsInText,
  articleToContentItem,
  manualToContentItem,
  relatedContentForTask,
  searchContent,
  titleMatchScore,
  type ArticleSource,
} from '../src/utils/contentMatch';
import { CONTENT_TAG_SLUGS, isContentTag } from '../src/constants/contentTags';

// ── normalizeForMatch ───────────────────────────────────────────────────────
assert.deepEqual(normalizeForMatch('זְרִיעָה'), ['זריעה'], 'niqqud stripped');
assert.deepEqual(normalizeForMatch('גָּדוֹלִים'), ['גדולימ'], 'niqqud stripped, final mem');
assert.deepEqual(normalizeForMatch('שלום'), ['לומ'], 'the rule is mechanical: a leading ש on a 4+ letter word goes');
assert.deepEqual(normalizeForMatch('אךםןףץ'), ['אכמנפצ'], 'all five final letters');
assert.deepEqual(normalizeForMatch('הקומפוסט'), ['קומפוסט'], 'leading ה dropped');
assert.deepEqual(normalizeForMatch('ולגזום'), ['לגזומ'], 'only ONE prefix letter');
assert.deepEqual(normalizeForMatch('בית'), ['בית'], '3 letters: no prefix strip');
assert.deepEqual(normalizeForMatch('שמש'), ['שמש'], '3 letters: no prefix strip');
assert.deepEqual(normalizeForMatch("צ'ופצ'ו"), ['צופצו'], 'geresh dropped inside a word');
assert.deepEqual(normalizeForMatch('פרפרט 500, היום!'), ['פרפרט', '500', 'יומ'], 'punctuation → spaces');
assert.deepEqual(normalizeForMatch('Horn MANURE'), ['horn', 'manure'], 'English lowercased');
assert.deepEqual(normalizeForMatch('Make'), ['make'], 'English words keep their first letter');
assert.deepEqual(normalizeForMatch('/manuals/bd500'), ['manuals', 'bd500']);
assert.deepEqual(normalizeForMatch(''), []);
assert.deepEqual(normalizeForMatch(null), []);
assert.deepEqual(tagsInText(normalizeForMatch('להפוך את ערימת הקומפוסט')), ['compost']);
assert.deepEqual(tagsInText(normalizeForMatch('יישום פרפרט 500')), ['bd500']);

// ── Data: every article and manual is tagged with known tags ────────────────
const rawArticles = articlesData as Array<ArticleSource & { comingSoon?: boolean }>;
for (const a of rawArticles) {
  assert.ok(Array.isArray(a.tags) && a.tags.length > 0, `article ${a.id} has tags`);
  for (const t of a.tags!) assert.ok(isContentTag(t), `article ${a.id}: unknown tag ${t}`);
}
for (const m of manualsIndex) {
  assert.ok(m.tags.length > 0 && m.tags.every(isContentTag), `manual ${m.slug} tags`);
}
assert.deepEqual(bd500.tags, manualsIndex.find(m => m.slug === 'bd500')!.tags, 'bd500.json and index.json agree');
assert.deepEqual(bedPrep.tags, manualsIndex.find(m => m.slug === 'bed-prep')!.tags, 'bed-prep.json and index.json agree');
assert.deepEqual(garlicSpray.tags, manualsIndex.find(m => m.slug === 'garlic-spray')!.tags, 'garlic-spray.json and index.json agree');
assert.deepEqual(bd501.tags, manualsIndex.find(m => m.slug === 'bd501')!.tags, 'bd501.json and index.json agree');
assert.ok(CONTENT_TAG_SLUGS.length >= 11);

const articles = rawArticles.filter(a => !a.comingSoon).map(articleToContentItem);
const manuals = [
  manualToContentItem({ ...bd500, tags: bd500.tags }, 'https://example/poster.jpg'),
  manualToContentItem({ ...bedPrep, tags: bedPrep.tags }, 'https://example/bed.jpg'),
  manualToContentItem({ ...garlicSpray, tags: garlicSpray.tags }, 'https://example/garlic.jpg'),
  manualToContentItem({ ...bd501, tags: bd501.tags }, 'https://example/bd501.jpg'),
];

// ── relatedContentForTask ───────────────────────────────────────────────────

// A BD 500 task created from the manual → the bd500 manual first
{
  const r = relatedContentForTask({
    title: 'יישום פרפרט 500',
    notes: 'מומלץ אחר הצהריים 14:10–16:40\n/manuals/bd500',
    category: 'bd_prep',
    type: 'biodynamic',
    source_action: 'manual:bd500',
  }, articles, manuals);
  assert.equal(r[0].type, 'manual');
  assert.equal(r[0].slug, 'bd500');
  assert.ok(r.some(x => x.type === 'article' && x.slug === 'bd500'), 'the BD 500 article follows');
  assert.ok(r.length <= 3);
}

// A calendar prep task (no manual source) → still BD 500 content first
{
  const r = relatedContentForTask({ title: 'פרפרט 500', category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }, articles, manuals);
  assert.equal(r[0].slug, 'bd500');
}

// A 501 task → the 501 manual, then its article; not the 500 manual
{
  const r = relatedContentForTask({ title: 'ריסוס 501 בבוקר', type: 'biodynamic', source_action: 'prep501' }, articles, manuals);
  assert.deepEqual(r.slice(0, 2).map(x => `${x.type}:${x.slug}`), ['manual:bd501', 'article:bd501']);
  assert.ok(!r.some(x => x.type === 'manual' && x.slug === 'bd500'), 'no BD 500 manual for a 501 task');
}

// A compost task → a compost article
{
  const r = relatedContentForTask({ title: 'להפוך את ערימת הקומפוסט', type: 'custom', category: 'general' }, articles, manuals);
  assert.ok(r.length > 0);
  assert.equal(r[0].type, 'article');
  assert.ok(r[0].tags.includes('compost'), `compost first, got ${r[0].slug}`);
  assert.equal(r[0].slug, 'compost-pile', 'the title match wins');
}

// Category alone (Chupchu's create_tasks) → a tagged article
{
  const r = relatedContentForTask({ title: 'לטפל בעגבניות', category: 'pest_control' }, articles, manuals);
  assert.ok(r.length > 0 && r[0].tags.includes('pests'));
}

// Nothing in common → nothing
{
  const r = relatedContentForTask({ title: 'לקנות כפפות חדשות', type: 'custom' }, articles, manuals);
  assert.deepEqual(r, []);
}

// Soil / bed tasks → the bed-prep manual first
{
  assert.deepEqual(tagsInText(normalizeForMatch('הכנת ערוגה')), ['soil']);
  for (const title of ['הכנת ערוגה', 'ערוגה חדשה', 'קומפוסט לערוגה', 'להכין ערוגה חדשה לעגבניות', 'Prepare a new garden bed']) {
    const r = relatedContentForTask({ title, type: 'custom', category: 'general' }, articles, manuals);
    assert.equal(r[0]?.slug, 'bed-prep', `${title} → bed-prep first, got ${r.map(x => x.slug).join(', ')}`);
    assert.equal(r[0].type, 'manual');
  }
  // The task the manual books ("bed ready for planting") links back to it
  const own = relatedContentForTask({ title: 'הערוגה מוכנה לשתילה', type: 'maintenance', category: 'planting', source_action: 'manual:bed-prep' }, articles, manuals);
  assert.equal(own[0].slug, 'bed-prep');
  // A BD 500 task still goes to the BD 500 manual, not the bed manual
  const bd = relatedContentForTask({ title: 'פרפרט 500', category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }, articles, manuals);
  assert.equal(bd[0].slug, 'bd500');
  assert.equal(bd[0].type, 'manual');
}

// Garlic / pest tasks → the garlic-spray manual first, its article right after
{
  for (const title of ['שום', 'תרסיס שום', 'כנימות', 'פייחת', 'טל דבש', 'קימחון', 'אקריות', 'זחלים', 'כנימות על הלימון', 'להכין תרסיס שום לוורדים', 'Garlic spray for aphids']) {
    const r = relatedContentForTask({ title, type: 'custom', category: 'general' }, articles, manuals);
    const top = r.slice(0, 2).map(x => `${x.type}:${x.slug}`);
    assert.deepEqual(top, ['manual:garlic-spray', 'article:garlic-spray'], `${title} → manual then article, got ${r.map(x => `${x.type}:${x.slug}:${x.score}`).join(', ')}`);
  }
  // Category alone (Chupchu's create_tasks): a pest task finds the manual
  const cat = relatedContentForTask({ title: 'לטפל בעגבניות', category: 'pest_control' }, articles, manuals);
  assert.equal(cat[0].slug, 'garlic-spray');
  assert.equal(cat[0].type, 'manual');
  // The plan's own tasks link back to the manual
  const own = relatedContentForTask({ title: 'ריסוס שום (בוקר)', type: 'maintenance', category: 'pest_control', source_action: 'manual:garlic-spray' }, articles, manuals);
  assert.equal(own[0].slug, 'garlic-spray');
  assert.equal(own[0].type, 'manual');
  // Search: the manual right above its article
  const s = searchContent('תרסיס שום', [...manuals, ...articles]);
  assert.deepEqual(s.slice(0, 2).map(x => `${x.type}:${x.slug}`), ['manual:garlic-spray', 'article:garlic-spray']);
  // Other pest tasks keep their own articles; bed / BD 500 tasks keep their manuals
  assert.equal(relatedContentForTask({ title: 'לתלות מלכודות צהובות', type: 'custom' }, articles, manuals)[0].slug, 'yellow-traps');
  assert.equal(relatedContentForTask({ title: 'הכנת ערוגה', type: 'custom' }, articles, manuals)[0].slug, 'bed-prep');
}

// Garlic / aphid / sooty-mold tasks → the garlic-spray article ranks above other articles
{
  const garlic = articles.find(a => a.slug === 'garlic-spray');
  assert.ok(garlic, 'garlic-spray is a visible article');
  assert.deepEqual(garlic!.tags, ['pests']);
  assert.ok(garlic!.keywords?.includes('פייחת'), 'article keywords reach the content item');
  for (const word of ['פייחת', 'טל דבש', 'תרסיס שום']) {
    assert.ok(tagsInText(normalizeForMatch(word)).includes('pests'), `${word} → pests tag`);
  }
  for (const title of ['שום', 'תרסיס שום', 'להכין תרסיס שום לוורדים', 'כנימות על הלימון', 'פייחת על העץ', 'לנקות טל דבש מהעלים', 'Garlic spray for aphids']) {
    const r = relatedContentForTask({ title, type: 'custom', category: 'general' }, articles, []);
    assert.equal(r[0]?.slug, 'garlic-spray', `${title} → garlic-spray first, got ${r.map(x => `${x.slug}:${x.score}`).join(', ')}`);
  }
  // Other pest tasks keep their own articles
  const traps = relatedContentForTask({ title: 'לתלות מלכודות צהובות', type: 'custom' }, articles, manuals);
  assert.equal(traps[0].slug, 'yellow-traps');
  const neem = relatedContentForTask({ title: 'ריסוס שמן נים', type: 'custom' }, articles, manuals);
  assert.equal(neem[0].slug, 'neem-oil');
  // Search finds it by a keyword that is not in its title
  assert.equal(searchContent('פייחת', articles)[0]?.slug, 'garlic-spray');
}

// ── searchContent ───────────────────────────────────────────────────────────
{
  const r = searchContent('קומפוסט', [...manuals, ...articles]);
  assert.ok(r.length >= 3 && r.every(x => x.tags.includes('compost') || x.title.he.includes('קומפוסט')));
  const half = searchContent('ורמי', [...manuals, ...articles]);
  assert.equal(half[0]?.slug, 'vermicompost', 'a half-typed word matches a title prefix');
  const manual = searchContent('איך מיישמים 500', [...manuals, ...articles]);
  assert.equal(manual[0].type, 'manual', 'the guided manual first on a tie');
  assert.deepEqual(searchContent('   ', articles), []);
}

// ── titleMatchScore (find_tasks title lookup) ───────────────────────────────
assert.equal(titleMatchScore('השקיה של העציצים בבית', 'השקיה של העציצים בבית'), 1);
assert.equal(titleMatchScore('עציצים', 'השקיה של העציצים בבית'), 1, 'prefix ה dropped on both sides');
assert.ok(titleMatchScore('עציצ', 'השקיה של העציצים בבית') > 0.5, 'half-typed word');
assert.ok(titleMatchScore('השקיית עציצים', 'השקיה של העציצים בבית') >= 0.5);
assert.equal(titleMatchScore('קטיף זיתים', 'השקיה של העציצים בבית'), 0);
assert.equal(titleMatchScore('של את', 'השקיה של העציצים'), 0, 'stopwords only → no match');

console.log('contentMatch: all assertions passed');
