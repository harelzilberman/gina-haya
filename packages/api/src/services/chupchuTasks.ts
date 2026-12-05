import {
  addDaysISO,
  titleMatchScore,
  type ContentItem,
  type PrepDayHours,
  type PrepDayVerdict,
} from '@gina-haya/shared';

// ── Chupchu's view of the user's tasks ───────────────────────────────────────
//
// Always read fresh from garden_tasks (no cache): the pending-task block of the
// prompt, the find_tasks tool, and the task Chupchu is asked about from the
// calendar's task card. Every task type (biodynamic, maintenance, custom) is
// included. The query builder is passed in so tests can run it on rows in
// memory (supabase-js shape: from().select().eq()…, awaitable).

/** The minimal supabase-js surface used here. */
export interface TaskDb {
  from(table: 'garden_tasks'): any;
}

export interface ChupchuTask {
  id: string;
  title: string;
  date: string;
  type: string;
  category: string | null;
  status: string;
  priority?: string | null;
  source: string | null;
  description: string | null;
  updated_at?: string | null;
}

const TASK_COLUMNS = 'id, title, date, type, category, status, priority, source_action, notes, updated_at';

function toChupchuTask(r: any): ChupchuTask {
  return {
    id: r.id,
    title: r.title,
    date: r.date,
    type: r.type,
    category: r.category ?? null,
    status: r.status,
    priority: r.priority ?? null,
    source: r.source_action ?? null,
    description: r.notes ?? null,
    updated_at: r.updated_at ?? null,
  };
}

// ── The prompt's pending-task block ──────────────────────────────────────────

/** Days before / after the garden's today that the prompt lists. */
export const PROMPT_TASK_DAYS_BACK = 7;
export const PROMPT_TASK_DAYS_AHEAD = 60;
export const PROMPT_TASK_LIMIT = 60;

export interface PromptTasks {
  from: string;
  to: string;
  tasks: ChupchuTask[];
  /** More pending tasks in the range than PROMPT_TASK_LIMIT. */
  truncated: boolean;
  /** Pending tasks dated before `from` (overdue), capped at 100. */
  olderPendingCount: number;
}

/**
 * Pending tasks of every type from today−7 to today+60, ordered by date. The
 * old query (status=pending, oldest first, limit 15, no date bounds) let
 * long-overdue tasks fill the 15 rows, so a new task a few days ahead never
 * reached the prompt.
 */
export async function fetchPendingTasksForPrompt(db: TaskDb, userId: string, today: string): Promise<PromptTasks> {
  const from = addDaysISO(today, -PROMPT_TASK_DAYS_BACK);
  const to = addDaysISO(today, PROMPT_TASK_DAYS_AHEAD);
  const [inRange, older] = await Promise.all([
    db.from('garden_tasks')
      .select(TASK_COLUMNS)
      .eq('user_id', userId)
      .eq('status', 'pending')
      .gte('date', from)
      .lte('date', to)
      .order('date', { ascending: true })
      .limit(PROMPT_TASK_LIMIT + 1),
    db.from('garden_tasks')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'pending')
      .lt('date', from)
      .limit(100),
  ]);
  if (inRange.error) throw inRange.error;
  const rows = (inRange.data ?? []) as any[];
  return {
    from,
    to,
    tasks: rows.slice(0, PROMPT_TASK_LIMIT).map(toChupchuTask),
    truncated: rows.length > PROMPT_TASK_LIMIT,
    olderPendingCount: older.error ? 0 : (older.data ?? []).length,
  };
}

// ── find_tasks tool ──────────────────────────────────────────────────────────

export const FIND_TASKS_MAX = 200;
/** A title search with no explicit range looks this far back / ahead. */
export const FIND_TASKS_SEARCH_DAYS_BACK = 365;
export const FIND_TASKS_SEARCH_DAYS_AHEAD = 400;
/** Below this a title is not a match (½ of the query words, or a strong prefix). */
const TITLE_MATCH_MIN = 0.5;

export interface FindTasksInput {
  id?: string;
  /** Title words (any language; Hebrew normalized). */
  query?: string;
  from?: string;
  to?: string;
  status?: 'pending' | 'done' | 'skipped' | 'all';
  type?: 'biodynamic' | 'maintenance' | 'custom' | 'all';
  limit?: number;
}

export interface FindTasksResult {
  from: string | null;
  to: string | null;
  count: number;
  truncated: boolean;
  tasks: ChupchuTask[];
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The user's tasks, fresh from the DB. By id → that task. Otherwise every
 * type and the requested status (default all) in [from, to] (default
 * today−7 … today+60; a title query without a range searches a year back and
 * ahead), ordered by date. With a query, only titles that match (shared
 * normalization), best match first.
 */
export async function findTasks(db: TaskDb, userId: string, input: FindTasksInput, today: string): Promise<FindTasksResult> {
  if (input.id) {
    const { data, error } = await db.from('garden_tasks')
      .select(TASK_COLUMNS)
      .eq('user_id', userId)
      .eq('id', String(input.id))
      .limit(1);
    if (error) throw error;
    const tasks = ((data ?? []) as any[]).map(toChupchuTask);
    return { from: null, to: null, count: tasks.length, truncated: false, tasks };
  }

  const query = input.query?.trim() || '';
  const from = input.from && ISO_DATE.test(input.from) ? input.from
    : addDaysISO(today, query ? -FIND_TASKS_SEARCH_DAYS_BACK : -PROMPT_TASK_DAYS_BACK);
  const to = input.to && ISO_DATE.test(input.to) ? input.to
    : addDaysISO(today, query ? FIND_TASKS_SEARCH_DAYS_AHEAD : PROMPT_TASK_DAYS_AHEAD);
  const limit = Math.min(Math.max(1, Number(input.limit) || FIND_TASKS_MAX), FIND_TASKS_MAX);

  let q = db.from('garden_tasks')
    .select(TASK_COLUMNS)
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to);
  if (input.status && input.status !== 'all') q = q.eq('status', input.status);
  if (input.type && input.type !== 'all') q = q.eq('type', input.type);
  // A title search reads the whole range (matching happens here); a plain
  // listing stops at the limit and says so.
  const fetchLimit = query ? 2000 : limit + 1;
  const { data, error } = await q.order('date', { ascending: true }).limit(fetchLimit);
  if (error) throw error;
  let tasks = ((data ?? []) as any[]).map(toChupchuTask);

  if (query) {
    const dist = (d: string) => Math.abs(Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`));
    tasks = tasks
      .map(t => ({ t, s: titleMatchScore(query, t.title) }))
      .filter(x => x.s >= TITLE_MATCH_MIN)
      .sort((a, b) => b.s - a.s || dist(a.t.date) - dist(b.t.date))
      .map(x => x.t);
  }
  const truncated = tasks.length > limit;
  tasks = tasks.slice(0, limit);
  return { from, to, count: tasks.length, truncated, tasks };
}

// ── "Ask Chupchu about this task" ────────────────────────────────────────────

/** What the web sends with the message (only the id is trusted; the rest is re-read). */
export interface ChatTaskContextInput {
  id: string;
  relatedSlugs?: Array<{ type: 'manual' | 'article'; slug: string }>;
}

export interface TaskTurnContext {
  task: ChupchuTask;
  lang: 'he' | 'en';
  /** The task date's calendar day (variant for the garden), if any. */
  day?: {
    dayType?: string;
    moonPhase?: string;
    direction?: string;
    node?: boolean;
    plantingScore?: number;
  } | null;
  /** For prep tasks: the day check (moon / node / cooldown) and the hours. */
  prep?: { label: string; verdict: PrepDayVerdict; hours: PrepDayHours | null } | null;
  related: ContentItem[];
  /** Absolute site base for links (WEB_BASE_URL). */
  baseUrl: string;
}

/**
 * The system section for one chat turn about a calendar task: the task itself,
 * its day in the calendar, prep timing and the guides to link. Chupchu answers
 * from this directly, without searching for the task.
 */
export function buildTaskTurnSection(c: TaskTurnContext): string {
  const he = c.lang === 'he';
  const t = c.task;
  const lines: string[] = [];
  lines.push(he
    ? '## המשימה שהמשתמש שואל עליה (נשלחה מכרטיס המשימה בלוח)'
    : '## The task the user is asking about (sent from the calendar task card)');
  lines.push(he
    ? 'המשימה קיימת ביומן של המשתמש — אל תחפש אותה ואל תאמר שאינך רואה אותה. ענה עליה ישירות: מה לעשות ואיך, מה התזמון הכי טוב בתאריך הזה לפי הלוח, וקישורים למדריכים/מאמרים שלמטה (כקישורי markdown).'
    : "This task exists in the user's calendar — don't look for it or say you can't see it. Answer about it directly: what to do and how, the best timing on that date by the calendar, and link the guides/articles below (as markdown links).");
  lines.push(`- id: ${t.id}`);
  lines.push(`- ${he ? 'כותרת' : 'title'}: ${t.title}`);
  lines.push(`- ${he ? 'תאריך' : 'date'}: ${t.date}`);
  lines.push(`- ${he ? 'סוג' : 'type'}: ${t.type}${t.category ? ` | ${he ? 'קטגוריה' : 'category'}: ${t.category}` : ''}`);
  lines.push(`- ${he ? 'סטטוס' : 'status'}: ${t.status}`);
  if (t.source) lines.push(`- ${he ? 'מקור' : 'source'}: ${t.source}`);
  if (t.description) lines.push(`- ${he ? 'תיאור' : 'description'}: ${t.description.replace(/\s*\n\s*/g, ' / ')}`);

  if (c.day) {
    const d = c.day;
    const parts = [
      d.dayType && (he ? `יום ${d.dayType}` : `${d.dayType} day`),
      d.moonPhase,
      d.direction,
      d.node ? (he ? 'יום צומת' : 'node day') : null,
      d.plantingScore != null ? (he ? `ציון שתילה ${d.plantingScore}` : `planting score ${d.plantingScore}`) : null,
    ].filter(Boolean);
    if (parts.length) lines.push(`- ${he ? 'בלוח הביודינמי באותו יום' : 'In the biodynamic calendar that day'}: ${parts.join(', ')}`);
  }

  if (c.prep) {
    const v = c.prep.verdict;
    lines.push(he
      ? `- ${c.prep.label} בתאריך הזה: ${v.good ? 'יום מתאים ✓' : 'יום פחות מתאים'} — ${v.reasons.map(r => r.he).join(' ')}`
      : `- ${c.prep.label} on this date: ${v.good ? 'a good day ✓' : 'not an ideal day'} — ${v.reasons.map(r => r.en).join(' ')}`);
    const h = c.prep.hours;
    if (h && !h.afternoon) {
      lines.push(he
        ? `- שעות: בוקר ${h.morning.start}–${h.morning.end} (מומלץ; להתחיל לערבב ב-${h.morning.stirFrom ?? h.morning.start}).`
        : `- Hours: morning ${h.morning.start}–${h.morning.end} (recommended; start stirring at ${h.morning.stirFrom ?? h.morning.start}).`);
    } else if (h?.afternoon) {
      lines.push(he
        ? `- שעות: אחר הצהריים ${h.afternoon.start}–${h.afternoon.end} (מומלץ; להתחיל לערבב ב-${h.afternoon.stirFrom}, לכל המאוחר ${h.afternoon.stirBy}), בוקר ${h.morning.start}–${h.morning.end} (אפשרי גם).`
        : `- Hours: afternoon ${h.afternoon.start}–${h.afternoon.end} (recommended; start stirring at ${h.afternoon.stirFrom}, by ${h.afternoon.stirBy} at the latest), morning ${h.morning.start}–${h.morning.end} (also possible).`);
    }
  }

  if (c.related.length) {
    lines.push(he ? '- מדריכים ומאמרים מתאימים (לקשר אליהם):' : '- Matching guides and articles (link to them):');
    for (const item of c.related) {
      const kind = item.type === 'manual' ? (he ? 'מדריך מודרך' : 'guided manual') : (he ? 'מאמר' : 'article');
      lines.push(`  - [${item.title[c.lang]}](${c.baseUrl}${item.url}) — ${kind}`);
    }
  } else {
    lines.push(he
      ? '- אין מדריך או מאמר שמתאים בדיוק — ענה מהידע שלך.'
      : '- No guide or article matches exactly — answer from your knowledge.');
  }
  return lines.join('\n');
}
