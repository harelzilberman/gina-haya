import { api } from './client';

export interface GardenTask {
  id: string;
  user_id: string;
  plan_id: string | null;
  date: string;
  title: string;
  type: 'biodynamic' | 'maintenance' | 'custom';
  status: 'pending' | 'done' | 'skipped';
  notes: string | null;
  source_action: string | null;
  /** e.g. 'bd_prep', 'watering', 'pest_control' (garden_tasks.category). */
  category?: string | null;
  /** When / why the task was skipped (migration 048): 'user' | 'auto_overdue'. */
  skipped_at?: string | null;
  skip_reason?: string | null;
  created_at: string;
  updated_at: string;
}

export const tasksApi = {
  getWeek: (token: string) =>
    api.get<GardenTask[]>('/api/tasks/week', token),

  getRange: (from: string, to: string, token: string) =>
    api.get<GardenTask[]>(`/api/tasks/range?from=${from}&to=${to}`, token),

  updateStatus: (id: string, status: 'pending' | 'done' | 'skipped', token: string, notes?: string) =>
    api.patch<GardenTask>(`/api/tasks/${id}`, { status, notes }, token),

  update: (id: string, updates: { status?: 'pending' | 'done' | 'skipped'; notes?: string | null; date?: string; title?: string }, token: string) =>
    api.patch<GardenTask>(`/api/tasks/${id}`, updates, token),

  reschedule: (id: string, date: string, token: string) =>
    api.patch<GardenTask>(`/api/tasks/${id}`, { date }, token),

  create: (date: string, title: string, token: string, notes?: string, source_action?: string) =>
    api.post<GardenTask>('/api/tasks', { date, title, notes, source_action }, token),

  delete: (id: string, token: string) =>
    api.del<{ ok: boolean }>(`/api/tasks/${id}`, token),

  /** Pending custom / maintenance tasks before today + recent auto-skipped biodynamic tasks. */
  overdue: (token: string) =>
    api.get<{ today: string; overdue: GardenTask[]; autoSkipped: GardenTask[] }>('/api/tasks/overdue', token),

  /** Set one status on many of the user's tasks (owner-checked on the server). */
  bulkStatus: (taskIds: string[], status: GardenTask['status'], token: string) =>
    api.post<{ ok: true; updated: Array<Pick<GardenTask, 'id' | 'status' | 'date' | 'title' | 'type'>>; notFound: string[] }>(
      '/api/tasks/bulk-status', { taskIds, status }, token,
    ),
};
