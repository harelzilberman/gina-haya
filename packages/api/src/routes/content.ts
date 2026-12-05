import { Router, type IRouter } from 'express';
import {
  relatedContentForTask,
  searchContent,
  type ScoredContentItem,
} from '@gina-haya/shared';
import { db } from '../db/client';
import { verifyToken, optionalAuth } from '../middleware/auth';
import { visibleArticles, visibleManuals } from '../services/content';

// ── Related content + search over manuals and articles ───────────────────────
// The scoring lives in shared (utils/contentMatch.ts) so web and mobile rank
// the same way; visibility rules live in services/content.ts.

export const contentRouter: IRouter = Router();

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_QUERY = 200;

function getLang(raw: unknown): 'he' | 'en' {
  return raw === 'en' ? 'en' : 'he';
}

function toResponse(items: ScoredContentItem[]) {
  // keywords are match hints only, not part of the response
  return items.map(({ score: _score, keywords: _keywords, ...item }) => item);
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
