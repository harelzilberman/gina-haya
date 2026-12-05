import {
  articleToContentItem,
  manualToContentItem,
  type ArticleSource,
  type ContentItem,
  cropMatchTerms,
} from '@gina-haya/shared';
import { CROPS } from './crops';
import articlesData from '../../../shared/data/articles.json';
import { listManualsFor } from './manuals';

// What a viewer may see of the content (manuals + articles), as ContentItems
// for the shared scorer (utils/contentMatch.ts). Used by /api/content and by
// Chupchu's task context. Manual drafts (needsReview) only for ADMIN_EMAIL;
// articles marked comingSoon or without text in the language are left out.

type ArticleRow = ArticleSource & { comingSoon?: boolean; htmlContent?: string | null; htmlContentEn?: string | null };
const ARTICLES = articlesData as ArticleRow[];

/**
 * Article HTML without the parts about a guided manual the viewer may not open
 * (elements marked data-manual="<slug>"; the web reveals them the same way).
 * A marked element must not nest another element of its own tag.
 */
export function withoutHiddenManualParts(html: string, canSee: (slug: string) => boolean): string {
  return html.replace(
    /<(\w+)\b[^>]*\bdata-manual="([^"]+)"[^>]*>[\s\S]*?<\/\1>/g,
    (part: string, _tag: string, slug: string) => (canSee(slug) ? part : ''),
  );
}

export function visibleArticles(lang: 'he' | 'en'): ContentItem[] {
  return ARTICLES
    .filter(a => !a.comingSoon && !!(lang === 'en' ? a.htmlContentEn : a.htmlContent))
    .map(articleToContentItem);
}

export function visibleManuals(email: string | null | undefined): ContentItem[] {
  const cropTerms = cropMatchTerms(CROPS);
  return listManualsFor(email).map(m => manualToContentItem(m, m.posterUrl, cropTerms));
}
