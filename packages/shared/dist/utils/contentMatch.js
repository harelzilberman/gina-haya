"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CPP_ARTICLE_SLUG = exports.CPP_APPLY_SLUG = exports.GARLIC_SPRAY_SLUG = exports.HORSETAIL_TEA_SLUG = exports.NETTLE_FERMENT_SLUG = exports.COMPOST_TEA_SLUG = exports.GREEN_MANURE_SLUG = exports.COMPOST_PILE_MANUAL_SLUG = exports.TRANSPLANT_MANUAL_SLUG = exports.SOWING_MANUAL_SLUG = void 0;
exports.normalizeForMatch = normalizeForMatch;
exports.tagsInText = tagsInText;
exports.articleToContentItem = articleToContentItem;
exports.manualToContentItem = manualToContentItem;
exports.relatedContentForTask = relatedContentForTask;
exports.searchContent = searchContent;
exports.titleMatchScore = titleMatchScore;
const contentTags_1 = require("../constants/contentTags");
const bdPrepRules_1 = require("../constants/bdPrepRules");
const textWords_1 = require("./textWords");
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
function normalizeForMatch(text) {
    const out = [];
    for (const word of (0, textWords_1.cleanWords)(text)) {
        const chars = [...word];
        if (chars.length > 3 && HEBREW_LETTER.test(chars[0]) && PREFIX_LETTERS.has(chars[0])) {
            out.push(chars.slice(1).join(''));
        }
        else {
            out.push(word);
        }
    }
    return out;
}
const STOPWORDS = new Set(['את', 'של', 'על', 'עם', 'או', 'גם', 'כל', 'לא', 'זה', 'זו', 'הוא', 'היא', 'מה', 'איך', 'אם', 'כי', 'יש', 'אין', 'אל', 'עד',
    'the', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'with', 'on', 'how', 'your', 'my', 'is', 'it', 'at', 'by']
    .flatMap(w => normalizeForMatch(w)));
/** Tokens worth scoring on (no stopwords, no single characters). */
function contentTokens(text) {
    return normalizeForMatch(text).filter(t => t.length > 1 && !STOPWORDS.has(t));
}
/** Does `phrase` (already tokenized) appear as consecutive tokens in `tokens`? */
function hasPhrase(tokens, phrase) {
    if (phrase.length === 0 || phrase.length > tokens.length)
        return false;
    outer: for (let i = 0; i + phrase.length <= tokens.length; i++) {
        for (let j = 0; j < phrase.length; j++) {
            if (tokens[i + j] !== phrase[j])
                continue outer;
        }
        return true;
    }
    return false;
}
const TAG_KEYWORD_TOKENS = Object.fromEntries(contentTags_1.CONTENT_TAG_SLUGS.map(tag => [
    tag,
    [...contentTags_1.CONTENT_TAGS[tag].keywords, contentTags_1.CONTENT_TAGS[tag].he, contentTags_1.CONTENT_TAGS[tag].en]
        .map(k => normalizeForMatch(k))
        .filter(k => k.length > 0),
]));
/** Tags whose keywords appear in the tokens. */
function tagsInText(tokens) {
    return contentTags_1.CONTENT_TAG_SLUGS.filter(tag => TAG_KEYWORD_TOKENS[tag].some(k => hasPhrase(tokens, k)));
}
/** The manual that sowing and crop tasks lead to. */
exports.SOWING_MANUAL_SLUG = 'sowing-calendar';
/** The manual that planting-out tasks lead to. */
exports.TRANSPLANT_MANUAL_SLUG = 'transplanting';
/** The manual that pile-building and compost-prep (502–507) tasks lead to. */
exports.COMPOST_PILE_MANUAL_SLUG = 'compost-pile';
/** Green manure / cover crop tasks: this guide first, the article of the same slug after it. */
exports.GREEN_MANURE_SLUG = 'green-manure';
/** Compost-tea tasks: this guide first, the article of the same slug after it. */
exports.COMPOST_TEA_SLUG = 'compost-tea';
/** Nettle / comfrey liquid-fertilizer tasks lead to this guide. */
exports.NETTLE_FERMENT_SLUG = 'nettle-ferment';
/** Horsetail tea (BD 508): tasks about it, or about a fungal disease, lead to this guide. */
exports.HORSETAIL_TEA_SLUG = 'horsetail-tea';
/** Powdery mildew stays with the garlic spray unless the task names horsetail / 508. */
exports.GARLIC_SPRAY_SLUG = 'garlic-spray';
/** CPP (cow pat pit, barrel compost): this guide first, the CPP article after it. */
exports.CPP_APPLY_SLUG = 'cpp-apply';
exports.CPP_ARTICLE_SLUG = 'cpp';
function articleToContentItem(a) {
    return {
        type: 'article',
        slug: a.id,
        title: { he: a.titleHe, en: a.titleEn },
        summary: { he: a.metaDescriptionHe ?? '', en: a.metaDescriptionEn ?? '' },
        tags: (a.tags ?? []).filter(contentTags_1.isContentTag),
        url: `/articles/${a.id}`,
        image: a.images?.hero ?? null,
        ...(a.keywords?.length ? { keywords: a.keywords } : {}),
    };
}
function manualToContentItem(m, posterUrl, 
/** The crop list's names; used only on the sowing guide. */
cropTerms) {
    return {
        ...(m.slug === exports.SOWING_MANUAL_SLUG && cropTerms?.length ? { sowingTerms: cropTerms } : {}),
        type: 'manual',
        slug: m.slug,
        title: m.title,
        summary: m.summary,
        tags: (m.tags ?? []).filter(contentTags_1.isContentTag),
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
};
/** Below this a task match is noise (e.g. one shared summary word). */
const MIN_RELATED_SCORE = 4;
/** Search is explicit, so one title word (or a half-typed one) is enough. */
const MIN_SEARCH_SCORE = 2;
function indexItem(item) {
    const titleList = [...contentTokens(item.title.he), ...contentTokens(item.title.en)];
    return {
        item,
        title: new Set(titleList),
        titleList,
        summary: new Set([...contentTokens(item.summary.he), ...contentTokens(item.summary.en)]),
        keywords: new Set((item.keywords ?? []).flatMap(k => contentTokens(k))),
    };
}
function textScore(ix, tokens, textTags, prefixLast) {
    let score = 0;
    for (const tag of textTags)
        if (ix.item.tags.includes(tag))
            score += SCORE.keywordTag;
    const seen = new Set();
    tokens.forEach((t, i) => {
        if (seen.has(t))
            return;
        seen.add(t);
        if (ix.title.has(t))
            score += SCORE.titleToken;
        else if (prefixLast && i === tokens.length - 1 && t.length >= 2 && ix.titleList.some(w => w.startsWith(t)))
            score += SCORE.titlePrefix;
        if (ix.summary.has(t))
            score += SCORE.summaryToken;
        if (ix.keywords.has(t))
            score += SCORE.itemKeyword;
    });
    return score;
}
/**
 * A guided manual and the article of the same slug cover one topic (bd500,
 * garlic-spray): the manual scores at least as much as its article, so with
 * the manual bonus it lands right above it.
 */
function pairManualsWithArticles(scored) {
    const articleScore = new Map();
    for (const s of scored)
        if (s.ix.item.type === 'article')
            articleScore.set(s.ix.item.slug, s.score);
    return scored.map(s => {
        const twin = s.ix.item.type === 'manual' ? articleScore.get(s.ix.item.slug) : undefined;
        return twin != null && twin > s.score ? { ...s, score: twin } : s;
    });
}
function rank(scored, max, minScore) {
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
const SOWING_WORDS = ['זריעה', 'זריעת', 'זריעות', 'לזרוע', 'זרעים', 'זרעי', 'sow', 'sowing', 'seeds'].flatMap(w => (0, textWords_1.cleanWords)(w));
const PLANTING_WORDS = [...SOWING_WORDS, ...['לשתול', 'שתילה', 'שתילת', 'plant', 'planting'].flatMap(w => (0, textWords_1.cleanWords)(w))];
/** Care and harvest: a crop name next to these is not a sowing task. */
const CARE_WORDS = ['קטיף', 'לקטוף', 'קציר', 'לקצור', 'השקיית', 'לטפל', 'טיפול', 'harvest', 'water'].flatMap(w => (0, textWords_1.cleanWords)(w));
/** The act of planting out: only this leads to the transplanting guide… */
const TRANSPLANT_WORDS = ['שתילה', 'שתילת', 'לשתול', 'transplant', 'transplanting'].flatMap(w => (0, textWords_1.cleanWords)(w));
const TRANSPLANT_PHRASES = ['העברה לגינה', 'להעביר לגינה', 'plant out', 'planting out'].map(p => (0, textWords_1.cleanWords)(p));
/** …a seedling on its own (buying, thinning, caring for it) is not that act… */
const SEEDLING_WORDS = ['שתיל', 'שתילים', 'שתילי', 'seedling', 'seedlings'].flatMap(w => (0, textWords_1.cleanWords)(w));
/** …nor is a title that is also about pests, disease or care: that topic's guide wins. */
const CARE_TOPICS = [
    {
        tag: 'pests',
        words: ['כנימות', 'כנימה', 'מזיקים', 'מזיק', 'הדברה', 'להדביר', 'חרקים', 'שבלולים', 'חלזונות', 'חילזונות', 'זחלים', 'אקריות',
            'תריפסים', 'ריסוס', 'לרסס', 'מחלה', 'מחלות', 'קימחון', 'טחב', 'פטריה', 'פטרייה',
            'aphid', 'aphids', 'pest', 'pests', 'snails', 'caterpillars', 'spray', 'spraying', 'disease', 'diseases', 'mildew', 'fungus']
            .flatMap(w => (0, textWords_1.cleanWords)(w)),
        phrases: ['זבוב לבן'].map(p => (0, textWords_1.cleanWords)(p)),
    },
    { tag: 'fertilizer', words: ['דישון', 'לדשן', 'דשן', 'fertilize', 'fertilizing', 'fertilizer', 'feed', 'feeding'].flatMap(w => (0, textWords_1.cleanWords)(w)) },
    { tag: 'watering', words: ['השקיה', 'השקיית', 'השקאה', 'להשקות', 'water', 'watering', 'irrigation'].flatMap(w => (0, textWords_1.cleanWords)(w)) },
    // care in general: no topic of its own, but not planting either
    { tag: null, words: ['טיפול', 'לטפל', 'care'].flatMap(w => (0, textWords_1.cleanWords)(w)) },
];
/** …and unless the title also names the act of sowing (then the sowing guide). */
const SOWING_ACTION_WORDS = ['זריעה', 'זריעת', 'זריעות', 'לזרוע', 'sow', 'sowing'].flatMap(w => (0, textWords_1.cleanWords)(w));
/** A word as written, and without one or two Hebrew prefix letters (ולעגבניות → עגבניות). */
function wordForms(word) {
    const forms = [word];
    let rest = word;
    for (let i = 0; i < 2 && rest.length > 3 && PREFIX_LETTERS.has(rest[0]); i++) {
        rest = rest.slice(1);
        forms.push(rest);
    }
    return forms;
}
const hasWord = (words, list) => words.some(w => wordForms(w).some(f => list.includes(f)));
/** Index of `phrase` in `words` (a Hebrew prefix may precede its first word), or -1. */
function findTerm(words, phrase) {
    for (let i = 0; i + phrase.length <= words.length; i++) {
        if (phrase.every((p, j) => (j === 0 ? wordForms(words[i]).includes(p) : words[i + j] === p)))
            return i;
    }
    return -1;
}
/**
 * 'transplant': the title is about planting out itself. 'other': it mentions
 * planting or seedlings but is about something else (careTags: its pest /
 * care topics). null: neither, or it names the act of sowing.
 */
function transplantIntent(title) {
    const words = (0, textWords_1.cleanWords)(title);
    if (hasWord(words, SOWING_ACTION_WORDS))
        return null;
    const planting = hasWord(words, TRANSPLANT_WORDS) || TRANSPLANT_PHRASES.some(p => findTerm(words, p) >= 0);
    if (!planting && !hasWord(words, SEEDLING_WORDS))
        return null;
    const care = CARE_TOPICS.filter(c => hasWord(words, c.words) || c.phrases?.some(p => findTerm(words, p) >= 0));
    return {
        kind: planting && care.length === 0 ? 'transplant' : 'other',
        careTags: care.flatMap(c => (c.tag ? [c.tag] : [])),
    };
}
function sowingIntent(task, terms, isPrepTask) {
    const words = (0, textWords_1.cleanWords)(task.title);
    if (hasWord(words, SOWING_WORDS))
        return true;
    if (isPrepTask || hasWord(words, CARE_WORDS))
        return false;
    const category = task.category ?? '';
    if (category === 'harvesting' || (contentTags_1.TASK_CATEGORY_TAG[category] ?? 'sowing') !== 'sowing')
        return false;
    const planting = hasWord(words, PLANTING_WORDS);
    let rest = words;
    let named = false;
    for (const { term, needsPlantingWord } of terms) {
        const phrase = (0, textWords_1.cleanWords)(term);
        const at = phrase.length ? findTerm(rest, phrase) : -1;
        if (at < 0 || (needsPlantingWord && !planting))
            continue;
        named = true;
        // A two-word name is not a topic of its own ("תפוח אדמה" is not about soil)
        if (phrase.length > 1)
            rest = [...rest.slice(0, at), ...rest.slice(at + phrase.length)];
    }
    if (!named)
        return false;
    return tagsInText(normalizeForMatch(rest.join(' '))).every(t => t === 'sowing' || t === 'transplanting' || t === 'calendar');
}
// ── Compost-pile tasks ───────────────────────────────────────────────────────
/** Building a pile, or one of the compost preps: these lead to the compost-pile guide. */
const COMPOST_PILE_PHRASES = [
    'ערימת קומפוסט', 'לבנות קומפוסט', 'בניית קומפוסט', 'לבנות ערימת קומפוסט', 'פרפרטי קומפוסט', 'פרפרטים לקומפוסט',
    '502', '503', '504', '505', '506', '507', 'compost pile', 'compost heap', 'build compost', 'compost preps',
].map(p => normalizeForMatch(p));
function compostPileIntent(title) {
    const tokens = normalizeForMatch(title);
    return COMPOST_PILE_PHRASES.some(p => hasPhrase(tokens, p));
}
// ── Green-manure tasks ───────────────────────────────────────────────────────
const GREEN_MANURE_PHRASES = [
    'זבל ירוק', 'דשן ירוק', 'גידול כיסוי', 'גידולי כיסוי', 'גידול הכיסוי', 'green manure', 'cover crop', 'cover crops',
].map(p => normalizeForMatch(p));
const VETCH_WORDS = ['בקיה', 'באקיה', 'vetch'].flatMap(w => (0, textWords_1.cleanWords)(w));
function greenManureIntent(title) {
    const tokens = normalizeForMatch(title);
    return GREEN_MANURE_PHRASES.some(p => hasPhrase(tokens, p)) || hasWord((0, textWords_1.cleanWords)(title), VETCH_WORDS);
}
// ── Compost-tea tasks ────────────────────────────────────────────────────────
const COMPOST_TEA_PHRASES = [
    'תה קומפוסט', 'תשרית קומפוסט', 'compost tea',
    // "תה" is too short to lose its prefix in normalizeForMatch, so spell these out
    'בתה קומפוסט', 'לתה קומפוסט', 'ותה קומפוסט', 'מתה קומפוסט',
].map(p => normalizeForMatch(p));
function compostTeaIntent(title) {
    const tokens = normalizeForMatch(title);
    return COMPOST_TEA_PHRASES.some(p => hasPhrase(tokens, p));
}
// ── Nettle / comfrey ferment tasks ───────────────────────────────────────────
/** The plants themselves. */
const NETTLE_WORDS = ['סרפד', 'סרפדים', 'קומפרי', 'nettle', 'nettles', 'comfrey'].flatMap(w => (0, textWords_1.cleanWords)(w));
/** General words for the brew: they lead here only when no other material is named. */
const BREW_PHRASES = ['תשרית', 'דשן נוזלי', 'liquid fertilizer'].map(p => (0, textWords_1.cleanWords)(p));
const OTHER_BREW_WORDS = [
    'קומפוסט', 'ורמיקומפוסט', 'תולעים', 'אצות', 'שתן', 'שום', 'זנב', 'נים', 'cpp',
    'compost', 'vermicompost', 'seaweed', 'urine', 'garlic', 'horsetail', 'neem', 'שבטבט', '508', 'equisetum',
].flatMap(w => (0, textWords_1.cleanWords)(w));
/** Nettle is also a compost prep (504): those tasks are not about the fertilizer. */
const PREP_WORDS = ['פרפרט', 'פרפרטים', 'פרפרטי', '504', 'prep', 'preps', 'preparation'].flatMap(w => (0, textWords_1.cleanWords)(w));
function nettleFermentIntent(title) {
    const words = (0, textWords_1.cleanWords)(title);
    if (compostPileIntent(title) || hasWord(words, PREP_WORDS))
        return false;
    if (hasWord(words, NETTLE_WORDS))
        return true;
    return BREW_PHRASES.some(p => findTerm(words, p) >= 0) && !hasWord(words, OTHER_BREW_WORDS);
}
// ── Horsetail tea (BD 508) and fungal diseases ───────────────────────────────
/** The plant and the prep themselves. */
const HORSETAIL_NAMES = ['שבטבט', '508', 'bd508', 'horsetail', 'equisetum'].flatMap(w => (0, textWords_1.cleanWords)(w));
const FUNGUS_PHRASES = [
    'טחב', 'מחלה פטרייתית', 'מחלות פטרייתיות', 'מחלה פטריתית', 'מחלות פטריתיות',
    'fungal disease', 'fungal diseases', 'downy mildew',
].map(p => (0, textWords_1.cleanWords)(p));
const MILDEW_PHRASES = ['קימחון', 'powdery mildew'].map(p => (0, textWords_1.cleanWords)(p));
const GARLIC_SPRAY_PHRASES = ['תרסיס שום', 'ריסוס שום', 'garlic spray'].map(p => (0, textWords_1.cleanWords)(p));
/** Like findTerm, but every word of the phrase may carry a Hebrew prefix (המחלה הפטרייתית). */
function hasPrefixedPhrase(words, phrases) {
    return phrases.some(phrase => words.some((_, i) => phrase.every((p, j) => i + j < words.length && wordForms(words[i + j]).includes(p))));
}
/**
 * Where a task or query about horsetail / fungus leads: 'horsetail' when it
 * names horsetail or 508, or (in the title) a fungal disease that is neither
 * powdery mildew nor part of a garlic-spray task; 'garlic' for powdery mildew
 * without horsetail / 508; null otherwise.
 */
function horsetailIntent(title, notes = '') {
    const titleWords = (0, textWords_1.cleanWords)(title);
    // a manual link in the notes is not a mention
    const words = [...titleWords, ...(0, textWords_1.cleanWords)(notes.replace(/\/manuals\/[\w-]+/g, ' '))];
    if (hasWord(words, HORSETAIL_NAMES))
        return 'horsetail';
    if (hasPrefixedPhrase(words, MILDEW_PHRASES))
        return 'garlic';
    if (hasPrefixedPhrase(titleWords, GARLIC_SPRAY_PHRASES))
        return null;
    return hasPrefixedPhrase(titleWords, FUNGUS_PHRASES) ? 'horsetail' : null;
}
/** The boost (or tie-break) horsetailIntent gives one item; nothing when the viewer can't see the guide. */
function horsetailScore(item, intent, visible) {
    if (!visible)
        return 0;
    if (intent === 'garlic' && item.slug === exports.GARLIC_SPRAY_SLUG)
        return SCORE.garlicMildew;
    if (item.type !== 'manual' || item.slug !== exports.HORSETAIL_TEA_SLUG)
        return 0;
    if (intent === 'horsetail')
        return SCORE.horsetailGuide;
    return SCORE.horsetailTieBreak;
}
const hasHorsetailGuide = (items) => items.some(i => i.type === 'manual' && i.slug === exports.HORSETAIL_TEA_SLUG);
// ── CPP (cow pat pit) tasks ──────────────────────────────────────────────────
const CPP_PHRASES = ['cpp', 'בור פרה', 'קומפוסט חבית', 'cow pat', 'barrel compost'].map(p => (0, textWords_1.cleanWords)(p));
function cppIntent(title) {
    return hasPrefixedPhrase((0, textWords_1.cleanWords)(title), CPP_PHRASES);
}
/** The boost cppIntent gives the guide and the article; nothing when the viewer can't see the guide. */
function cppScore(item, intent) {
    if (!intent)
        return 0;
    const guide = item.type === 'manual' && item.slug === exports.CPP_APPLY_SLUG;
    const article = item.type === 'article' && item.slug === exports.CPP_ARTICLE_SLUG;
    return guide || article ? SCORE.cppGuide : 0;
}
/** True when nothing about the task points at CPP: not its words, its prep or the manual it came from. */
function cppUnasked(item, mentioned) {
    return !mentioned && item.type === 'manual' && item.slug === exports.CPP_APPLY_SLUG;
}
const hasCppGuide = (items) => items.some(i => i.type === 'manual' && i.slug === exports.CPP_APPLY_SLUG);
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
function relatedContentForTask(task, articles, manuals, max = 3) {
    const tokens = contentTokens(`${task.title} ${task.notes ?? ''}`);
    const textTags = tagsInText(normalizeForMatch(`${task.title} ${task.notes ?? ''}`));
    const source = task.source_action ?? '';
    const sourceManual = source.startsWith('manual:') ? source.slice('manual:'.length) : null;
    const isPrepTask = task.category === 'bd_prep' || task.type === 'biodynamic' || /^prep\d+/.test(source);
    const prep = isPrepTask ? (0, bdPrepRules_1.normalizePrepCode)(`${task.title} ${source}`) : null;
    const prepTag = prep ? contentTags_1.PREP_CONTENT_TAG[prep] : null;
    const categoryTag = task.category ? contentTags_1.TASK_CATEGORY_TAG[task.category] ?? null : null;
    const isTransplantGuide = (item) => item.type === 'manual' && item.slug === exports.TRANSPLANT_MANUAL_SLUG;
    const planting = manuals.some(isTransplantGuide) ? transplantIntent(task.title) : null;
    const toTransplant = planting?.kind === 'transplant';
    const careTags = planting?.careTags ?? [];
    const toCompostPile = compostPileIntent(task.title);
    const toGreenManure = manuals.some(m => m.slug === exports.GREEN_MANURE_SLUG) && greenManureIntent(task.title);
    const toCompostTea = manuals.some(m => m.slug === exports.COMPOST_TEA_SLUG) && compostTeaIntent(task.title);
    const toNettleFerment = nettleFermentIntent(task.title);
    const fungus = horsetailIntent(task.title, task.notes ?? '');
    const horsetailVisible = hasHorsetailGuide(manuals);
    const toCpp = hasCppGuide(manuals) && cppIntent(task.title);
    const mentionsCpp = toCpp || textTags.includes('cpp') || prepTag === 'cpp' || sourceManual === exports.CPP_APPLY_SLUG;
    const scored = [...manuals, ...articles].map(item => {
        const ix = indexItem(item);
        // on a care title about seedlings, the planting words don't pull toward sowing guides
        let score = textScore(ix, tokens, careTags.length ? textTags.filter(t => t !== 'sowing' && t !== 'transplanting') : textTags, false);
        if (toNettleFerment && item.type === 'manual' && item.slug === exports.NETTLE_FERMENT_SLUG)
            score += SCORE.nettleFermentGuide;
        if (toCompostPile && item.type === 'manual' && item.slug === exports.COMPOST_PILE_MANUAL_SLUG)
            score += SCORE.compostPileGuide;
        if (sourceManual && item.type === 'manual' && item.slug === sourceManual)
            score += SCORE.sourceManual;
        if (prepTag && item.tags.includes(prepTag))
            score += SCORE.prepTag;
        if (categoryTag && item.tags.includes(categoryTag))
            score += SCORE.categoryTag;
        // the guide and its article share the slug, so both get the boost
        if (toGreenManure && item.slug === exports.GREEN_MANURE_SLUG)
            score += SCORE.greenManureGuide;
        if (toCompostTea && item.slug === exports.COMPOST_TEA_SLUG)
            score += SCORE.compostTeaGuide;
        if (item.sowingTerms && !toTransplant && !toGreenManure && sowingIntent(task, item.sowingTerms, isPrepTask))
            score += SCORE.sowingGuide;
        if (toTransplant && isTransplantGuide(item))
            score += SCORE.transplantGuide;
        if (planting?.kind === 'other' && isTransplantGuide(item))
            score += SCORE.transplantUnasked;
        if (item.tags.some(t => careTags.includes(t)))
            score += SCORE.careTopic;
        if (item.tags[0] && careTags.includes(item.tags[0]))
            score += SCORE.careMainTopic;
        score += horsetailScore(item, fungus, horsetailVisible);
        score += cppScore(item, toCpp);
        if (cppUnasked(item, mentionsCpp))
            score += SCORE.cppUnasked;
        return { ix, score };
    });
    return rank(scored, max, MIN_RELATED_SCORE);
}
/** Free-text search over manuals + articles, same scoring (the last word may be half-typed). */
function searchContent(query, items, max = 12) {
    const tokens = contentTokens(query);
    if (tokens.length === 0)
        return [];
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
function titleMatchScore(query, title) {
    const q = [...new Set(contentTokens(query))];
    if (q.length === 0)
        return 0;
    const t = contentTokens(title);
    if (t.length === 0)
        return 0;
    let hits = 0;
    for (const word of q) {
        if (t.includes(word))
            hits += 1;
        else if (word.length >= 2 && t.some(w => w.startsWith(word) || (w.length >= 3 && word.startsWith(w))))
            hits += 0.75;
    }
    return hits / q.length;
}
//# sourceMappingURL=contentMatch.js.map