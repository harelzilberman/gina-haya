import { api } from './client';
import type {
  ManualListItem,
  ResolvedManual,
  ManualTimingResponse,
  ManualScheduleConflict,
  ManualScheduleResult,
  ManualScheduleSaved,
  ManualDayResponse,
  ManualHoursResponse,
  ManualMorningResponse,
} from '@gina-haya/shared';

export const manualsApi = {
  list: (token?: string) => api.get<ManualListItem[]>('/api/manuals', token),

  get: (slug: string, token?: string) =>
    api.get<ResolvedManual>(`/api/manuals/${encodeURIComponent(slug)}`, token),

  /** forCalendar: the addToCalendar widget's activity and offset (task templates). */
  timing: (slug: string, token: string, gardenId?: string | null, forCalendar = false, crop?: string) => {
    const q = new URLSearchParams();
    if (gardenId) q.set('gardenId', gardenId);
    if (forCalendar) q.set('for', 'calendar');
    if (crop) q.set('crop', crop);
    const qs = q.toString();
    return api.get<ManualTimingResponse>(`/api/manuals/${encodeURIComponent(slug)}/timing${qs ? `?${qs}` : ''}`, token);
  },

  /** Is `date` a good day for the manual's prep / activity, why, and the hours. */
  day: (slug: string, date: string, token: string, gardenId?: string | null, crop?: string) =>
    api.get<ManualDayResponse>(
      `/api/manuals/${encodeURIComponent(slug)}/day?date=${encodeURIComponent(date)}${gardenId ? `&gardenId=${encodeURIComponent(gardenId)}` : ''}${crop ? `&crop=${encodeURIComponent(crop)}` : ''}`,
      token,
    ),

  /** Spraying hours on `date` for a treatment plan (morning + late afternoon). */
  hours: (slug: string, date: string, token: string, gardenId?: string | null) =>
    api.get<ManualHoursResponse>(
      `/api/manuals/${encodeURIComponent(slug)}/hours?date=${encodeURIComponent(date)}${gardenId ? `&gardenId=${encodeURIComponent(gardenId)}` : ''}`,
      token,
    ),

  /** Today's and tomorrow's morning window (a timingCheck with no day rule). */
  morning: (slug: string, token: string, gardenId?: string | null) =>
    api.get<ManualMorningResponse>(
      `/api/manuals/${encodeURIComponent(slug)}/morning${gardenId ? `?gardenId=${encodeURIComponent(gardenId)}` : ''}`,
      token,
    ),

  /** One task on the day a running timer ends (endsAt: ISO instant). */
  reminder: (slug: string, body: { gardenId?: string | null; endsAt: string; lang: 'he' | 'en' }, token: string) =>
    api.post<ManualScheduleSaved>(`/api/manuals/${encodeURIComponent(slug)}/reminder`, body, token),

  /** The "is it ready?" task of a ferment started on startDate (the server picks the day). */
  fermentCheck: (slug: string, body: { gardenId?: string | null; startDate: string; lang: 'he' | 'en' }, token: string) =>
    api.post<ManualScheduleSaved>(`/api/manuals/${encodeURIComponent(slug)}/ferment-check`, body, token),

  /** 201 saved / 200 { saved: false } on a not-good day / 409 on a cooldown conflict. force skips only the day check. */
  schedule: (
    slug: string,
    body: { gardenId?: string | null; date: string; lang: 'he' | 'en'; force?: boolean; crop?: string; season?: string },
    token: string,
  ) => api.post<ManualScheduleResult>(`/api/manuals/${encodeURIComponent(slug)}/schedule`, body, token),
};

/** The 409 body of a blocked schedule call (thrown by api.post as err.errorData). */
export function asScheduleConflict(err: unknown): ManualScheduleConflict | null {
  const data = (err as { errorData?: unknown })?.errorData as ManualScheduleConflict | undefined;
  return data && data.error === 'prep_cooldown' ? data : null;
}
