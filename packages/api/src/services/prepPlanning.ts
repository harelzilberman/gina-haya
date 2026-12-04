import {
  filterPlannablePrepTasks,
  describePrepConflict,
  earliestAllowedPrepDate,
  prepCodeOfTask,
  type BlockedPrepTask,
  type LocalizedText,
} from '@gina-haya/shared';
import { getPrepHistory } from './manuals';

// The PLANNING spacing check for tasks created or moved outside the manual
// (Chupchu's task inserts, rescheduling a task): done + pending prep tasks and
// logged applications count, skipped never; the task being moved is left out.

export interface PrepPlanningResult<T> {
  keep: T[];
  blocked: Array<BlockedPrepTask<T> & { reason: LocalizedText; earliestAllowedDate: string | null }>;
}

export async function checkPrepPlanning<T extends { date: string; title?: string | null; source_action?: string | null }>(
  userId: string,
  gardenId: string | null,
  candidates: T[],
  opts: { excludeTaskId?: string | null } = {},
): Promise<PrepPlanningResult<T>> {
  const preps = candidates.filter(c => prepCodeOfTask(c));
  if (preps.length === 0) return { keep: candidates, blocked: [] };
  const around = [...preps].sort((a, b) => a.date.localeCompare(b.date))[0].date;
  const history = await getPrepHistory(gardenId, userId, around, 'planning', opts);
  const { keep, blocked } = filterPlannablePrepTasks(candidates, history);
  return {
    keep,
    blocked: blocked.map(b => {
      const prep = prepCodeOfTask(b.task)!;
      return {
        ...b,
        reason: describePrepConflict(prep, b.conflict),
        earliestAllowedDate: earliestAllowedPrepDate(prep, b.task.date, history),
      };
    }),
  };
}
