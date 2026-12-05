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

export function visibleArticles(lang: 'he' | 'en'): ContentItem[] {
  return ARTICLES
    .filter(a => !a.comingSoon && !!(lang === 'en' ? a.htmlContentEn : a.htmlContent))
    .map(articleToContentItem);
}

export function visibleManuals(email: string | null | undefined): ContentItem[] {
  const cropTerms = cropMatchTerms(CROPS);
  return listManualsFor(email).map(m => manualToContentItem(m, m.posterUrl, cropTerms));
}
