import { Router, type IRouter } from 'express';
import {
  articleToContentItem,
  manualToContentItem,
  relatedContentForTask,
  searchContent,
  type ArticleSource,
  type ContentItem,
  type ScoredContentItem,
} from '@gina-haya/shared';
import articlesData from '../../../shared/data/articles.json';
import { db } from '../db/client';
import { verifyToken, optionalAuth } from '../middleware/auth';
import { listManualsFor } from '../services/manuals';

// ── Related content + search over manuals and articles ───────────────────────
// The scoring lives in shared (utils/contentMatch.ts) so web and mobile rank
// the same way. Visibility: manual drafts (needsReview) only for ADMIN_EMAIL
// (listManualsFor); articles marked comingSoon or without text in the
// requested language are left out.

export const contentRouter: IRouter = Router();

type ArticleRow = ArticleSource & { comingSoon?: boolean; htmlContent?: string | null; htmlContentEn?: string | null };
const ARTICLES = articlesData as ArticleRow[];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_QUERY = 200;

function getLang(raw: unknown): 'he' | 'en' {
  return raw === 'en' ? 'en' : 'he';
}

function visibleArticles(lang: 'he' | 'en'): ContentItem[] {
  return ARTICLES
    .filter(a => !a.comingSoon && !!(lang === 'en' ? a.htmlContentEn : a.htmlContent))
    .map(articleToContentItem);
}

function visibleManuals(email: string | null | undefined): ContentItem[] {
  return listManualsFor(email).map(m => manualToContentItem(m, m.posterUrl));
}

function toResponse(items: ScoredContentItem[]) {
  return items.map(({ score: _score, ...item }) => item);
}

// GET /api/content/related?taskId=&lang= — up to 3 manuals / articles for one of the caller's tasks
contentRouter.get('/related', verifyToken, async (req, res) => {
  const taskId = typeof req.query.taskId === 'string' ? req.query.taskId : '';
  if (!UUID.test(taskId)) return res.status(400).json({ error: 'invalid_task_id' });
  const lang = getLang(req.query.lang);
  try {
    const { data: task, error } = await db
      .from('garden_tasks')
      .select('id, title, notes, category, type, source_action')
      .eq('id', taskId)
      .eq('user_id', req.user!.id)
      .maybeSingle();
    if (error) return res.status(500).json({ error: 'internal_error' });
    if (!task) return res.status(404).json({ error: 'task_not_found' });
    const items = relatedContentForTask(task, visibleArticles(lang), visibleManuals(req.user!.email));
    res.json({ items: toResponse(items) });
  } catch (err: any) {
    console.error('[GET /api/content/related]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// GET /api/content/search?q=&lang= — manuals + articles, same scoring (no sign-in needed)
contentRouter.get('/search', optionalAuth, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.slice(0, MAX_QUERY) : '';
  const lang = getLang(req.query.lang);
  const items = searchContent(q, [...visibleManuals(req.user?.email), ...visibleArticles(lang)]);
  res.json({ items: toResponse(items) });
});
