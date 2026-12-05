import { type ContentTag } from '../constants/contentTags';
import type { LocalizedText } from '../types/manual';
import type { CropTerm } from './crops';
/**
 * Text → match tokens. Lowercases; strips niqqud / cantillation; drops
 * geresh, gershayim and apostrophes inside words (צ'ופצ'ו → צופצו); turns other
 * punctuation into spaces; maps final letters to their base form (ך→כ ם→מ ן→נ
 * ף→פ ץ→צ); and drops ONE leading prefix letter (ו ה ב ל מ ש כ) from Hebrew
 * words longer than 3 letters (הקומפוסט → קומפוסט, ולגזום → לגזומ).
 */
export declare function normalizeForMatch(text: string | null | undefined): string[];
/** Tags whose keywords appear in the tokens. */
export declare function tagsInText(tokens: string[]): ContentTag[];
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
export declare const SOWING_MANUAL_SLUG = "sowing-calendar";
/** The manual that planting-out tasks lead to. */
export declare const TRANSPLANT_MANUAL_SLUG = "transplanting";
/** The manual that pile-building and compost-prep (502–507) tasks lead to. */
export declare const COMPOST_PILE_MANUAL_SLUG = "compost-pile";
/** Green manure / cover crop tasks: this guide first, the article of the same slug after it. */
export declare const GREEN_MANURE_SLUG = "green-manure";
/** Compost-tea tasks: this guide first, the article of the same slug after it. */
export declare const COMPOST_TEA_SLUG = "compost-tea";
/** Nettle / comfrey liquid-fertilizer tasks lead to this guide. */
export declare const NETTLE_FERMENT_SLUG = "nettle-ferment";
/** Horsetail tea (BD 508): tasks about it, or about a fungal disease, lead to this guide. */
export declare const HORSETAIL_TEA_SLUG = "horsetail-tea";
/** Powdery mildew stays with the garlic spray unless the task names horsetail / 508. */
export declare const GARLIC_SPRAY_SLUG = "garlic-spray";
/** CPP (cow pat pit, barrel compost): this guide first, the CPP article after it. */
export declare const CPP_APPLY_SLUG = "cpp-apply";
export declare const CPP_ARTICLE_SLUG = "cpp";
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
    images?: {
        hero?: string | null;
    } | null;
    tags?: string[];
    /** Extra words a task or search should find this article by (he + en). */
    keywords?: string[];
}
export declare function articleToContentItem(a: ArticleSource): ContentItem;
export declare function manualToContentItem(m: {
    slug: string;
    title: LocalizedText;
    summary: LocalizedText;
    tags?: string[];
    keywords?: string[];
}, posterUrl: string | null, 
/** The crop list's names; used only on the sowing guide. */
cropTerms?: CropTerm[]): ContentItem;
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
export declare function relatedContentForTask(task: TaskForMatching, articles: ContentItem[], manuals: ContentItem[], max?: number): ScoredContentItem[];
/** Free-text search over manuals + articles, same scoring (the last word may be half-typed). */
export declare function searchContent(query: string, items: ContentItem[], max?: number): ScoredContentItem[];
/**
 * How well `query` matches a task `title`, 0..1 (0 = no match), with the same
 * Hebrew normalization. 1 = every query word is in the title; a query word
 * that is the start of a title word (≥ 2 letters) counts as a hit too, so
 * "השקיה עציצ" finds "השקיה של העציצים בבית". Stopwords are ignored.
 */
export declare function titleMatchScore(query: string, title: string): number;
//# sourceMappingURL=contentMatch.d.ts.map