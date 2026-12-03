import { api } from './client';
import type {
  ManualListItem,
  ResolvedManual,
  ManualTimingResponse,
  ManualScheduleConflict,
  LocalizedText,
} from '@gina-haya/shared';

export interface ScheduleResult {
  ok: true;
  task: { id: string; date: string; title: string };
  warning: LocalizedText | null;
}

export const manualsApi = {
  list: (token?: string) => api.get<ManualListItem[]>('/api/manuals', token),

  get: (slug: string, token?: string) =>
    api.get<ResolvedManual>(`/api/manuals/${encodeURIComponent(slug)}`, token),

  timing: (slug: string, token: string, gardenId?: string | null) =>
    api.get<ManualTimingResponse>(
      `/api/manuals/${encodeURIComponent(slug)}/timing${gardenId ? `?gardenId=${encodeURIComponent(gardenId)}` : ''}`,
      token,
    ),

  schedule: (slug: string, body: { gardenId?: string | null; date: string; lang: 'he' | 'en' }, token: string) =>
    api.post<ScheduleResult>(`/api/manuals/${encodeURIComponent(slug)}/schedule`, body, token),
};

/** The 409 body of a blocked schedule call (thrown by api.post as err.errorData). */
export function asScheduleConflict(err: unknown): ManualScheduleConflict | null {
  const data = (err as { errorData?: unknown })?.errorData as ManualScheduleConflict | undefined;
  return data && data.error === 'prep_cooldown' ? data : null;
}
