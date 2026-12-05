import {
  CONTENT_TAGS,
  CONTENT_TAG_SLUGS,
  PREP_CONTENT_TAG,
  TASK_CATEGORY_TAG,
  isContentTag,
  type ContentTag,
} from '../constants/contentTags';
import { normalizePrepCode } from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';
import type { CropTerm } from './crops';
import { cleanWords } from './textWords';

// ── Matching tasks and search queries to manuals and articles ────────────────
//
// One scorer for both GET /api/content/related (a calendar task) and
// GET /api/content/search (free text), so the web and the mobile app get the
// same ranking. Visibility (manual drafts → admin only, articles marked
// comingSoon) is the caller's job: pass only what the viewer may see.

// ── Hebrew-aware normalization ───────────────────────────────────────────────

const PREFIX_LETTERS = new Set(['ו', 'ה', 'ב', 'ל', 'מ', 'ש', 'כ']);
const HEBREW_LETTER = /[א-ת]/;

/**
 * Text → match tokens. Lowercases; strips niqqud / cantillation; drops
 * geresh, gershayim and apostrophes inside words (צ'ופצ'ו → צופצו); turns other
 * punctuation into spaces; maps final letters to their base form (ך→כ ם→מ ן→נ
 * ף→פ ץ→צ); and drops ONE leading prefix letter (ו ה ב ל מ ש כ) from Hebrew
 * words longer than 3 letters (הקומפוסט → קומפוסט, ולגזום → לגזומ).
 */
export function normalizeForMatch(text: string | null | undefined): string[] {
  const out: string[] = [];
  for (const word of cleanWords(text)) {
    const chars = [...word];
    if (chars.length > 3 && HEBREW_LETTER.test(chars[0]) && PREFIX_LETTERS.has(chars[0])) {
      out.push(chars.slice(1).join(''));
    } else {
      out.push(word);
    }
  }
  return out;
}

const STOPWORDS = new Set(
  ['את', 'של', 'על', 'עם', 'או', 'גם', 'כל', 'לא', 'זה', 'זו', 'הוא', 'היא', 'מה', 'איך', 'אם', 'כי', 'יש', 'אין', 'אל', 'עד',
    'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with', 'on', 'how', 'your', 'my', 'is', 'it', 'at', 'by']
    .flatMap(w => normalizeForMatch(w)),
);

/** Tokens worth scoring on (no stopwords, no single characters). */
function contentTokens(text: string | null | undefined): string[] {
  return normalizeForMatch(text).filter(t => t.length > 1 && !STOPWORDS.has(t));
}

/** Does `phrase` (already tokenized) appear as consecutive tokens in `tokens`? */
function hasPhrase(tokens: string[], phrase: string[]): boolean {
  if (phrase.length === 0 || phrase.length > tokens.length) return false;
  outer: for (let i = 0; i + phrase.length <= tokens.length; i++) {
    for (let j = 0; j < phrase.length; j++) {
      if (tokens[i + j] !== phrase[j]) continue outer;
    }
    return true;
  }
  return false;
}

const TAG_KEYWORD_TOKENS: Record<ContentTag, string[][]> = Object.fromEntries(
  CONTENT_TAG_SLUGS.map(tag => [
    tag,
    [...CONTENT_TAGS[tag].keywords, CONTENT_TAGS[tag].he, CONTENT_TAGS[tag].en]
      .map(k => normalizeForMatch(k))
      .filter(k => k.length > 0),
  ]),
) as Record<ContentTag, string[][]>;

/** Tags whose keywords appear in the tokens. */
export function tagsInText(tokens: string[]): ContentTag[] {
  return CONTENT_TAG_SLUGS.filter(tag => TAG_KEYWORD_TOKENS[tag].some(k => hasPhrase(tokens, k)));
}

// ── Content items ────────────────────────────────────────────────────────────

export type ContentItemType = 'manual' | 'article';

export interface ContentItem {
  type: ContentItemType;
  slug: string;
  title: LocalizedText;
  summary: LocalizedText;
  tags: ContentTag[];
  /** App path: /manuals/<slug> or /articles/<slug>. */
  url: string;
  /** Manual poster / article hero image, or null. */
  image: string | null;
  /** Extra match words chosen by the editor (articles.json "keywords"); not shown. */
  keywords?: string[];
  /** Set on the sowing guide only: crop names (data/crops.json) that bring a task to it. */
  sowingTerms?: CropTerm[];
}

/** The manual that sowing and crop tasks lead to. */
export const SOWING_MANUAL_SLUG = 'sowing-calendar';
/** The manual that planting-out tasks lead to. */
export const TRANSPLANT_MANUAL_SLUG = 'transplanting';
/** The manual that pile-building and compost-prep (502–507) tasks lead to. */
export const COMPOST_PILE_MANUAL_SLUG = 'compost-pile';

/** Green manure / cover crop tasks: this guide first, the article of the same slug after it. */
export const GREEN_MANURE_SLUG = 'green-manure';

/** Compost-tea tasks: this guide first, the article of the same slug after it. */
export const COMPOST_TEA_SLUG = 'compost-tea';

/** Nettle / comfrey liquid-fertilizer tasks lead to this guide. */
export const NETTLE_FERMENT_SLUG = 'nettle-ferment';

/** Horsetail tea (BD 508): tasks about it, or about a fungal disease, lead to this guide. */
export const HORSETAIL_TEA_SLUG = 'horsetail-tea';
/** Powdery mildew stays with the garlic spray unless the task names horsetail / 508. */
export const GARLIC_SPRAY_SLUG = 'garlic-spray';

/** CPP (cow pat pit, barrel compost): this guide first, the CPP article after it. */
export const CPP_APPLY_SLUG = 'cpp-apply';
export const CPP_ARTICLE_SLUG = 'cpp';

export interface ScoredContentItem extends ContentItem {
  score: number;
}

/** An entry of data/articles.json (the fields used here). */
export interface ArticleSource {
  id: string;
  titleHe: string;
  titleEn: string;
  metaDescriptionHe?: string | null;
  metaDescriptionEn?: string | null;
  images?: { hero?: string | null } | null;
  tags?: string[];
  /** Extra words a task or search should find this article by (he + en). */
  keywords?: string[];
}

export function articleToContentItem(a: ArticleSource): ContentItem {
  return {
    type: 'article',
    slug: a.id,
    title: { he: a.titleHe, en: a.titleEn },
    summary: { he: a.metaDescriptionHe ?? '', en: a.metaDescriptionEn ?? '' },
    tags: (a.tags ?? []).filter(isContentTag),
    url: `/articles/${a.id}`,
    image: a.images?.hero ?? null,
    ...(a.keywords?.length ? { keywords: a.keywords } : {}),
  };
}

export function manualToContentItem(
  m: { slug: string; title: LocalizedText; summary: LocalizedText; tags?: string[]; keywords?: string[] },
  posterUrl: string | null,
  /** The crop list's names; used only on the sowing guide. */
  cropTerms?: CropTerm[],
): ContentItem {
  return {
    ...(m.slug === SOWING_MANUAL_SLUG && cropTerms?.length ? { sowingTerms: cropTerms } : {}),
    type: 'manual',
    slug: m.slug,
    title: m.title,
    summary: m.summary,
    tags: (m.tags ?? []).filter(isContentTag),
    ...(m.keywords?.length ? { keywords: m.keywords } : {}),
    url: `/manuals/${m.slug}`,
    image: posterUrl,
  };
}

// ── Scoring ──────────────────────────────────────────────────────────────────

const SCORE = {
  /** The manual the task was created from (source_action "manual:<slug>"). */
  sourceManual: 1000,
  /** The task's prep (bd_prep / biodynamic task naming 500 / 501 / CPP). */
  prepTag: 100,
  /** garden_tasks.category mapped to a tag. */
  categoryTag: 40,
  /** The sowing guide, for a title with a sowing word or a crop name (see sowingIntent). */
  sowingGuide: 60,
  /** The transplanting guide, for a title with a planting-out word (see transplantIntent). */
  transplantGuide: 60,
  /** A pest / care guide or article, for a planting or seedling title about that topic. */
  careTopic: 60,
  /** …and a little more when that topic is the item's first tag (the garlic spray for pests). */
  careMainTopic: 4,
  /** The transplanting guide yields on a planting or seedling title that is about something else. */
  transplantUnasked: -30,
  /** The compost-pile guide, for a title about building a pile or its preps (see compostPileIntent). */
  compostPileGuide: 60,
  /** The green-manure guide and its article, for a title naming green manure (see greenManureIntent). */
  greenManureGuide: 60,
  /** The compost-tea guide and its article, for a title naming compost tea (see compostTeaIntent). */
  compostTeaGuide: 60,
  /** The nettle-ferment guide, for a title naming its brew (see nettleFermentIntent). */
  nettleFermentGuide: 60,
  /** The horsetail-tea guide, for a title naming it or a fungal disease (see horsetailIntent). */
  horsetailGuide: 60,
  /** The garlic spray (guide and article), for powdery mildew with no horsetail / 508. */
  garlicMildew: 60,
  /** The CPP guide and the CPP article, for a title naming CPP (see cppIntent). */
  cppGuide: 60,
  /**
   * The CPP guide yields on a task that never mentions CPP: a general compost or
   * soil task keeps its own guide (more than one title word, "קומפוסט").
   */
  cppUnasked: -4,
  /** The horsetail guide loses a tie on a task that is not about it (a general pest task). */
  horsetailTieBreak: -1,
  /** A tag whose keywords appear in the text. */
  keywordTag: 12,
  titleToken: 3,
  /** A word from the item's own keywords (on top of a title / summary hit). */
  itemKeyword: 4,
  summaryToken: 1,
  /** Prefix match while typing (search only). */
  titlePrefix: 2,
  /** Tie-break: a guided manual before an article. */
  manualBonus: 0.5,
} as const;

/** Below this a task match is noise (e.g. one shared summary word). */
const MIN_RELATED_SCORE = 4;
/** Search is explicit, so one title word (or a half-typed one) is enough. */
const MIN_SEARCH_SCORE = 2;

interface ItemIndex {
  item: ContentItem;
  title: Set<string>;
  titleList: string[];
  summary: Set<string>;
  keywords: Set<string>;
}

function indexItem(item: ContentItem): ItemIndex {
  const titleList = [...contentTokens(item.title.he), ...contentTokens(item.title.en)];
  return {
    item,
    title: new Set(titleList),
    titleList,
    summary: new Set([...contentTokens(item.summary.he), ...contentTokens(item.summary.en)]),
    keywords: new Set((item.keywords ?? []).flatMap(k => contentTokens(k))),
  };
}

function textScore(ix: ItemIndex, tokens: string[], textTags: ContentTag[], prefixLast: boolean): number {
  let score = 0;
  for (const tag of textTags) if (ix.item.tags.includes(tag)) score += SCORE.keywordTag;
  const seen = new Set<string>();
  tokens.forEach((t, i) => {
    if (seen.has(t)) return;
    seen.add(t);
    if (ix.title.has(t)) score += SCORE.titleToken;
    else if (prefixLast && i === tokens.length - 1 && t.length >= 2 && ix.titleList.some(w => w.startsWith(t))) score += SCORE.titlePrefix;
    if (ix.summary.has(t)) score += SCORE.summaryToken;
    if (ix.keywords.has(t)) score += SCORE.itemKeyword;
  });
  return score;
}

/**
 * A guided manual and the article of the same slug cover one topic (bd500,
 * garlic-spray): the manual scores at least as much as its article, so with
 * the manual bonus it lands right above it.
 */
function pairManualsWithArticles(scored: Array<{ ix: ItemIndex; score: number }>): Array<{ ix: ItemIndex; score: number }> {
  const articleScore = new Map<string, number>();
  for (const s of scored) if (s.ix.item.type === 'article') articleScore.set(s.ix.item.slug, s.score);
  return scored.map(s => {
    const twin = s.ix.item.type === 'manual' ? articleScore.get(s.ix.item.slug) : undefined;
    return twin != null && twin > s.score ? { ...s, score: twin } : s;
  });
}

function rank(scored: Array<{ ix: ItemIndex; score: number }>, max: number, minScore: number): ScoredContentItem[] {
  return pairManualsWithArticles(scored)
    .filter(s => s.score >= minScore)
    .map(s => ({ ...s.ix.item, score: s.score + (s.ix.item.type === 'manual' ? SCORE.manualBonus : 0) }))
    .sort((a, b) => b.score - a.score || a.title.he.localeCompare(b.title.he))
    .slice(0, max);
}

// ── Sowing tasks ─────────────────────────────────────────────────────────────
//
// A task goes to the sowing guide when its TITLE
//   a) has a sowing word (זריעה, לזרוע, זרעים …), or
//   b) names a crop and is not about something else: no other topic tag, task
//      category or care / harvest word. An everyday-word crop name (שום, בצל)
//      also needs a planting word (לשתול שום).

const SOWING_WORDS = ['זריעה', 'זריעת', 'זריעות', 'לזרוע', 'זרעים', 'זרעי', 'sow', 'sowing', 'seeds'].flatMap(w => cleanWords(w));
const PLANTING_WORDS = [...SOWING_WORDS, ...['לשתול', 'שתילה', 'שתילת', 'plant', 'planting'].flatMap(w => cleanWords(w))];
/** Care and harvest: a crop name next to these is not a sowing task. */
const CARE_WORDS = ['קטיף', 'לקטוף', 'קציר', 'לקצור', 'השקיית', 'לטפל', 'טיפול', 'harvest', 'water'].flatMap(w => cleanWords(w));

/** The act of planting out: only this leads to the transplanting guide… */
const TRANSPLANT_WORDS = ['שתילה', 'שתילת', 'לשתול', 'transplant', 'transplanting'].flatMap(w => cleanWords(w));
const TRANSPLANT_PHRASES = ['העברה לגינה', 'להעביר לגינה', 'plant out', 'planting out'].map(p => cleanWords(p));
/** …a seedling on its own (buying, thinning, caring for it) is not that act… */
const SEEDLING_WORDS = ['שתיל', 'שתילים', 'שתילי', 'seedling', 'seedlings'].flatMap(w => cleanWords(w));
/** …nor is a title that is also about pests, disease or care: that topic's guide wins. */
const CARE_TOPICS: Array<{ tag: ContentTag | null; words: string[]; phrases?: string[][] }> = [
  {
    tag: 'pests',
    words: ['כנימות', 'כנימה', 'מזיקים', 'מזיק', 'הדברה', 'להדביר', 'חרקים', 'שבלולים', 'חלזונות', 'חילזונות', 'זחלים', 'אקריות',
      'תריפסים', 'ריסוס', 'לרסס', 'מחלה', 'מחלות', 'קימחון', 'טחב', 'פטריה', 'פטרייה',
      'aphid', 'aphids', 'pest', 'pests', 'snails', 'caterpillars', 'spray', 'spraying', 'disease', 'diseases', 'mildew', 'fungus']
      .flatMap(w => cleanWords(w)),
    phrases: ['זבוב לבן'].map(p => cleanWords(p)),
  },
  { tag: 'fertilizer', words: ['דישון', 'לדשן', 'דשן', 'fertilize', 'fertilizing', 'fertilizer', 'feed', 'feeding'].flatMap(w => cleanWords(w)) },
  { tag: 'watering', words: ['השקיה', 'השקיית', 'השקאה', 'להשקות', 'water', 'watering', 'irrigation'].flatMap(w => cleanWords(w)) },
  // care in general: no topic of its own, but not planting either
  { tag: null, words: ['טיפול', 'לטפל', 'care'].flatMap(w => cleanWords(w)) },
];
/** …and unless the title also names the act of sowing (then the sowing guide). */
const SOWING_ACTION_WORDS = ['זריעה', 'זריעת', 'זריעות', 'לזרוע', 'sow', 'sowing'].flatMap(w => cleanWords(w));

/** A word as written, and without one or two Hebrew prefix letters (ולעגבניות → עגבניות). */
function wordForms(word: string): string[] {
  const forms = [word];
  let rest = word;
  for (let i = 0; i < 2 && rest.length > 3 && PREFIX_LETTERS.has(rest[0]); i++) {
    rest = rest.slice(1);
    forms.push(rest);
  }
  return forms;
}

const hasWord = (words: string[], list: string[]) => words.some(w => wordForms(w).some(f => list.includes(f)));

/** Index of `phrase` in `words` (a Hebrew prefix may precede its first word), or -1. */
function findTerm(words: string[], phrase: string[]): number {
  for (let i = 0; i + phrase.length <= words.length; i++) {
    if (phrase.every((p, j) => (j === 0 ? wordForms(words[i]).includes(p) : words[i + j] === p))) return i;
  }
  return -1;
}

/**
 * 'transplant': the title is about planting out itself. 'other': it mentions
 * planting or seedlings but is about something else (careTags: its pest /
 * care topics). null: neither, or it names the act of sowing.
 */
function transplantIntent(title: string): { kind: 'transplant' | 'other'; careTags: ContentTag[] } | null {
  const words = cleanWords(title);
  if (hasWord(words, SOWING_ACTION_WORDS)) return null;
  const planting = hasWord(words, TRANSPLANT_WORDS) || TRANSPLANT_PHRASES.some(p => findTerm(words, p) >= 0);
  if (!planting && !hasWord(words, SEEDLING_WORDS)) return null;
  const care = CARE_TOPICS.filter(c => hasWord(words, c.words) || c.phrases?.some(p => findTerm(words, p) >= 0));
  return {
    kind: planting && care.length === 0 ? 'transplant' : 'other',
    careTags: care.flatMap(c => (c.tag ? [c.tag] : [])),
  };
}

function sowingIntent(task: TaskForMatching, terms: CropTerm[], isPrepTask: boolean): boolean {
  const words = cleanWords(task.title);
  if (hasWord(words, SOWING_WORDS)) return true;
  if (isPrepTask || hasWord(words, CARE_WORDS)) return false;
  const category = task.category ?? '';
  if (category === 'harvesting' || (TASK_CATEGORY_TAG[category] ?? 'sowing') !== 'sowing') return false;

  const planting = hasWord(words, PLANTING_WORDS);
  let rest = words;
  let named = false;
  for (const { term, needsPlantingWord } of terms) {
    const phrase = cleanWords(term);
    const at = phrase.length ? findTerm(rest, phrase) : -1;
    if (at < 0 || (needsPlantingWord && !planting)) continue;
    named = true;
    // A two-word name is not a topic of its own ("תפוח אדמה" is not about soil)
    if (phrase.length > 1) rest = [...rest.slice(0, at), ...rest.slice(at + phrase.length)];
  }
  if (!named) return false;
  return tagsInText(normalizeForMatch(rest.join(' '))).every(t => t === 'sowing' || t === 'transplanting' || t === 'calendar');
}

// ── Compost-pile tasks ───────────────────────────────────────────────────────

/** Building a pile, or one of the compost preps: these lead to the compost-pile guide. */
const COMPOST_PILE_PHRASES = [
  'ערימת קומפוסט', 'לבנות קומפוסט', 'בניית קומפוסט', 'לבנות ערימת קומפוסט', 'פרפרטי קומפוסט', 'פרפרטים לקומפוסט',
  '502', '503', '504', '505', '506', '507', 'compost pile', 'compost heap', 'build compost', 'compost preps',
].map(p => normalizeForMatch(p));

function compostPileIntent(title: string): boolean {
  const tokens = normalizeForMatch(title);
  return COMPOST_PILE_PHRASES.some(p => hasPhrase(tokens, p));
}

// ── Green-manure tasks ───────────────────────────────────────────────────────

const GREEN_MANURE_PHRASES = [
  'זבל ירוק', 'דשן ירוק', 'גידול כיסוי', 'גידולי כיסוי', 'גידול הכיסוי', 'green manure', 'cover crop', 'cover crops',
].map(p => normalizeForMatch(p));
const VETCH_WORDS = ['בקיה', 'באקיה', 'vetch'].flatMap(w => cleanWords(w));

function greenManureIntent(title: string): boolean {
  const tokens = normalizeForMatch(title);
  return GREEN_MANURE_PHRASES.some(p => hasPhrase(tokens, p)) || hasWord(cleanWords(title), VETCH_WORDS);
}

// ── Compost-tea tasks ────────────────────────────────────────────────────────

const COMPOST_TEA_PHRASES = [
  'תה קומפוסט', 'תשרית קומפוסט', 'compost tea',
  // "תה" is too short to lose its prefix in normalizeForMatch, so spell these out
  'בתה קומפוסט', 'לתה קומפוסט', 'ותה קומפוסט', 'מתה קומפוסט',
].map(p => normalizeForMatch(p));

function compostTeaIntent(title: string): boolean {
  const tokens = normalizeForMatch(title);
  return COMPOST_TEA_PHRASES.some(p => hasPhrase(tokens, p));
}

// ── Nettle / comfrey ferment tasks ───────────────────────────────────────────

/** The plants themselves. */
const NETTLE_WORDS = ['סרפד', 'סרפדים', 'קומפרי', 'nettle', 'nettles', 'comfrey'].flatMap(w => cleanWords(w));
/** General words for the brew: they lead here only when no other material is named. */
const BREW_PHRASES = ['תשרית', 'דשן נוזלי', 'liquid fertilizer'].map(p => cleanWords(p));
const OTHER_BREW_WORDS = [
  'קומפוסט', 'ורמיקומפוסט', 'תולעים', 'אצות', 'שתן', 'שום', 'זנב', 'נים', 'cpp',
  'compost', 'vermicompost', 'seaweed', 'urine', 'garlic', 'horsetail', 'neem', 'שבטבט', '508', 'equisetum',
].flatMap(w => cleanWords(w));
/** Nettle is also a compost prep (504): those tasks are not about the fertilizer. */
const PREP_WORDS = ['פרפרט', 'פרפרטים', 'פרפרטי', '504', 'prep', 'preps', 'preparation'].flatMap(w => cleanWords(w));

function nettleFermentIntent(title: string): boolean {
  const words = cleanWords(title);
  if (compostPileIntent(title) || hasWord(words, PREP_WORDS)) return false;
  if (hasWord(words, NETTLE_WORDS)) return true;
  return BREW_PHRASES.some(p => findTerm(words, p) >= 0) && !hasWord(words, OTHER_BREW_WORDS);
}

// ── Horsetail tea (BD 508) and fungal diseases ───────────────────────────────

/** The plant and the prep themselves. */
const HORSETAIL_NAMES = ['שבטבט', '508', 'bd508', 'horsetail', 'equisetum'].flatMap(w => cleanWords(w));
const FUNGUS_PHRASES = [
  'טחב', 'מחלה פטרייתית', 'מחלות פטרייתיות', 'מחלה פטריתית', 'מחלות פטריתיות',
  'fungal disease', 'fungal diseases', 'downy mildew',
].map(p => cleanWords(p));
const MILDEW_PHRASES = ['קימחון', 'powdery mildew'].map(p => cleanWords(p));
const GARLIC_SPRAY_PHRASES = ['תרסיס שום', 'ריסוס שום', 'garlic spray'].map(p => cleanWords(p));

/** Like findTerm, but every word of the phrase may carry a Hebrew prefix (המחלה הפטרייתית). */
function hasPrefixedPhrase(words: string[], phrases: string[][]): boolean {
  return phrases.some(phrase => words.some((_, i) =>
    phrase.every((p, j) => i + j < words.length && wordForms(words[i + j]).includes(p))));
}

/**
 * Where a task or query about horsetail / fungus leads: 'horsetail' when it
 * names horsetail or 508, or (in the title) a fungal disease that is neither
 * powdery mildew nor part of a garlic-spray task; 'garlic' for powdery mildew
 * without horsetail / 508; null otherwise.
 */
function horsetailIntent(title: string, notes = ''): 'horsetail' | 'garlic' | null {
  const titleWords = cleanWords(title);
  // a manual link in the notes is not a mention
  const words = [...titleWords, ...cleanWords(notes.replace(/\/manuals\/[\w-]+/g, ' '))];
  if (hasWord(words, HORSETAIL_NAMES)) return 'horsetail';
  if (hasPrefixedPhrase(words, MILDEW_PHRASES)) return 'garlic';
  if (hasPrefixedPhrase(titleWords, GARLIC_SPRAY_PHRASES)) return null;
  return hasPrefixedPhrase(titleWords, FUNGUS_PHRASES) ? 'horsetail' : null;
}

/** The boost (or tie-break) horsetailIntent gives one item; nothing when the viewer can't see the guide. */
function horsetailScore(item: ContentItem, intent: ReturnType<typeof horsetailIntent>, visible: boolean): number {
  if (!visible) return 0;
  if (intent === 'garlic' && item.slug === GARLIC_SPRAY_SLUG) return SCORE.garlicMildew;
  if (item.type !== 'manual' || item.slug !== HORSETAIL_TEA_SLUG) return 0;
  if (intent === 'horsetail') return SCORE.horsetailGuide;
  return SCORE.horsetailTieBreak;
}

const hasHorsetailGuide = (items: ContentItem[]) => items.some(i => i.type === 'manual' && i.slug === HORSETAIL_TEA_SLUG);

// ── CPP (cow pat pit) tasks ──────────────────────────────────────────────────

const CPP_PHRASES = ['cpp', 'בור פרה', 'קומפוסט חבית', 'cow pat', 'barrel compost'].map(p => cleanWords(p));

function cppIntent(title: string): boolean {
  return hasPrefixedPhrase(cleanWords(title), CPP_PHRASES);
}

/** The boost cppIntent gives the guide and the article; nothing when the viewer can't see the guide. */
function cppScore(item: ContentItem, intent: boolean): number {
  if (!intent) return 0;
  const guide = item.type === 'manual' && item.slug === CPP_APPLY_SLUG;
  const article = item.type === 'article' && item.slug === CPP_ARTICLE_SLUG;
  return guide || article ? SCORE.cppGuide : 0;
}

/** True when nothing about the task points at CPP: not its words, its prep or the manual it came from. */
function cppUnasked(item: ContentItem, mentioned: boolean): boolean {
  return !mentioned && item.type === 'manual' && item.slug === CPP_APPLY_SLUG;
}

const hasCppGuide = (items: ContentItem[]) => items.some(i => i.type === 'manual' && i.slug === CPP_APPLY_SLUG);

/** The task fields the matcher reads (a garden_tasks row fits). */
export interface TaskForMatching {
  title: string;
  notes?: string | null;
  category?: string | null;
  type?: string | null;
  source_action?: string | null;
}

/**
 * Up to `max` manuals / articles for a calendar task, best first:
 *   a) source_action "manual:<slug>" → that manual first;
 *   b) the task's prep (bd_prep / biodynamic + 500 / 501 / CPP in the title)
 *      and its category, matched to tags;
 *   c) keywords in title + notes vs. tag keywords, titles and summaries;
 *   d) a sowing word or crop name in the title → the sowing guide (sowingIntent);
 *   e) a title about planting out itself (שתילת, לשתול, העברה לגינה) with no
 *      sowing action → the transplanting guide instead, when the viewer can see
 *      it. With a pest, disease or care word too (כנימות, ריסוס, השקיה …) the
 *      guides and articles of that topic win (transplantIntent);
 *   f) a pile-building phrase or a compost prep (502–507) in the title → the
 *      compost-pile guide (compostPileIntent);
 *   g) green manure, a cover crop or vetch in the title → the green-manure guide
 *      and then its article, instead of the sowing guide (when the viewer can
 *      see the guide);
 *   h) compost tea (תה קומפוסט, תשרית קומפוסט) in the title → the compost-tea
 *      guide and then its article (when the viewer can see the guide);
 *   i) nettle or comfrey, or תשרית / a liquid fertilizer naming no other
 *      material, in the title → the nettle-ferment guide (nettleFermentIntent);
 *   j) horsetail / 508, or a fungal disease in the title → the horsetail-tea
 *      guide; powdery mildew without horsetail / 508 → the garlic spray first
 *      (horsetailIntent);
 *   k) CPP, cow pat pit or barrel compost in the title → the cpp-apply guide and
 *      then the CPP article (when the viewer can see the guide). A task that
 *      never mentions CPP ranks that guide below its equals.
 */
export function relatedContentForTask(
  task: TaskForMatching,
  articles: ContentItem[],
  manuals: ContentItem[],
  max = 3,
): ScoredContentItem[] {
  const tokens = contentTokens(`${task.title} ${task.notes ?? ''}`);
  const textTags = tagsInText(normalizeForMatch(`${task.title} ${task.notes ?? ''}`));

  const source = task.source_action ?? '';
  const sourceManual = source.startsWith('manual:') ? source.slice('manual:'.length) : null;

  const isPrepTask = task.category === 'bd_prep' || task.type === 'biodynamic' || /^prep\d+/.test(source);
  const prep = isPrepTask ? normalizePrepCode(`${task.title} ${source}`) : null;
  const prepTag = prep ? PREP_CONTENT_TAG[prep] : null;
  const categoryTag = task.category ? TASK_CATEGORY_TAG[task.category] ?? null : null;

  const isTransplantGuide = (item: ContentItem) => item.type === 'manual' && item.slug === TRANSPLANT_MANUAL_SLUG;
  const planting = manuals.some(isTransplantGuide) ? transplantIntent(task.title) : null;
  const toTransplant = planting?.kind === 'transplant';
  const careTags = planting?.careTags ?? [];

  const toCompostPile = compostPileIntent(task.title);

  const toGreenManure = manuals.some(m => m.slug === GREEN_MANURE_SLUG) && greenManureIntent(task.title);

  const toCompostTea = manuals.some(m => m.slug === COMPOST_TEA_SLUG) && compostTeaIntent(task.title);

  const toNettleFerment = nettleFermentIntent(task.title);

  const fungus = horsetailIntent(task.title, task.notes ?? '');
  const horsetailVisible = hasHorsetailGuide(manuals);

  const toCpp = hasCppGuide(manuals) && cppIntent(task.title);
  const mentionsCpp = toCpp || textTags.includes('cpp') || prepTag === 'cpp' || sourceManual === CPP_APPLY_SLUG;

  const scored = [...manuals, ...articles].map(item => {
    const ix = indexItem(item);
    // on a care title about seedlings, the planting words don't pull toward sowing guides
    let score = textScore(ix, tokens, careTags.length ? textTags.filter(t => t !== 'sowing' && t !== 'transplanting') : textTags, false);
    if (toNettleFerment && item.type === 'manual' && item.slug === NETTLE_FERMENT_SLUG) score += SCORE.nettleFermentGuide;
    if (toCompostPile && item.type === 'manual' && item.slug === COMPOST_PILE_MANUAL_SLUG) score += SCORE.compostPileGuide;
    if (sourceManual && item.type === 'manual' && item.slug === sourceManual) score += SCORE.sourceManual;
    if (prepTag && item.tags.includes(prepTag)) score += SCORE.prepTag;
    if (categoryTag && item.tags.includes(categoryTag)) score += SCORE.categoryTag;
    // the guide and its article share the slug, so both get the boost
    if (toGreenManure && item.slug === GREEN_MANURE_SLUG) score += SCORE.greenManureGuide;
    if (toCompostTea && item.slug === COMPOST_TEA_SLUG) score += SCORE.compostTeaGuide;
    if (item.sowingTerms && !toTransplant && !toGreenManure && sowingIntent(task, item.sowingTerms, isPrepTask)) score += SCORE.sowingGuide;
    if (toTransplant && isTransplantGuide(item)) score += SCORE.transplantGuide;
    if (planting?.kind === 'other' && isTransplantGuide(item)) score += SCORE.transplantUnasked;
    if (item.tags.some(t => careTags.includes(t))) score += SCORE.careTopic;
    if (item.tags[0] && careTags.includes(item.tags[0])) score += SCORE.careMainTopic;
    score += horsetailScore(item, fungus, horsetailVisible);
    score += cppScore(item, toCpp);
    if (cppUnasked(item, mentionsCpp)) score += SCORE.cppUnasked;
    return { ix, score };
  });
  return rank(scored, max, MIN_RELATED_SCORE);
}

/** Free-text search over manuals + articles, same scoring (the last word may be half-typed). */
export function searchContent(query: string, items: ContentItem[], max = 12): ScoredContentItem[] {
  const tokens = contentTokens(query);
  if (tokens.length === 0) return [];
  const textTags = tagsInText(normalizeForMatch(query));
  // Search keeps the same order for powdery mildew: the garlic spray before horsetail tea
  const fungus = horsetailIntent(query);
  const horsetailVisible = hasHorsetailGuide(items);
  const scored = items.map(item => {
    const ix = indexItem(item);
    const text = textScore(ix, tokens, textTags, true);
    // the intent only re-orders items the words already found
    return { ix, score: text > 0 ? text + horsetailScore(item, fungus, horsetailVisible) : 0 };
  });
  return rank(scored, max, MIN_SEARCH_SCORE);
}

// ── Task title lookup ────────────────────────────────────────────────────────

/**
 * How well `query` matches a task `title`, 0..1 (0 = no match), with the same
 * Hebrew normalization. 1 = every query word is in the title; a query word
 * that is the start of a title word (≥ 2 letters) counts as a hit too, so
 * "השקיה עציצ" finds "השקיה של העציצים בבית". Stopwords are ignored.
 */
export function titleMatchScore(query: string, title: string): number {
  const q = [...new Set(contentTokens(query))];
  if (q.length === 0) return 0;
  const t = contentTokens(title);
  if (t.length === 0) return 0;
  let hits = 0;
  for (const word of q) {
    if (t.includes(word)) hits += 1;
    else if (word.length >= 2 && t.some(w => w.startsWith(word) || (w.length >= 3 && word.startsWith(w)))) hits += 0.75;
  }
  return hits / q.length;
}
