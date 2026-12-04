import { api } from './client';
import type { ContentItem } from '@gina-haya/shared';

/** Manuals + articles for a task, and free-text search over both (scoring: shared/utils/contentMatch.ts). */
export const contentApi = {
  related: (taskId: string, token: string, lang: 'he' | 'en') =>
    api.get<{ items: ContentItem[] }>(`/api/content/related?taskId=${encodeURIComponent(taskId)}&lang=${lang}`, token),

  search: (q: string, lang: 'he' | 'en', token?: string) =>
    api.get<{ items: ContentItem[] }>(`/api/content/search?q=${encodeURIComponent(q)}&lang=${lang}`, token),
};
