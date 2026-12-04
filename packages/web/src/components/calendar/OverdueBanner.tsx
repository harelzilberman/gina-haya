import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tasksApi, type GardenTask } from '../../api/tasks';
import { EN_HEADING } from '../../styles/fonts';
import { GOLD, PARCH, FRANK, EARTH, formatLocalDate } from './taskStyles';
import { TaskDialog } from './TaskDetails';

// ── Old tasks banner (calendar page) ─────────────────────────────────────────
//
// 1. Pending custom / maintenance tasks dated before today: a calm banner with
//    "mark all done", "skip all" and "show" (a list with per-task done / skip).
//    Bulk actions get an 8-second undo toast. Dismissible for the day.
// 2. Biodynamic tasks the server auto-skipped (more than 7 days overdue): told
//    once, with "show". Data: GET /api/tasks/overdue; actions: POST
//    /api/tasks/bulk-status (owner-checked), so the mobile app can do the same.

const DISMISS_KEY = 'gh.overdueBanner.dismissedOn';
const AUTO_SKIP_SEEN_KEY = 'gh.autoSkip.seenUntil';
const UNDO_MS = 8000;

function storageGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode / quota */ }
}

type Undo = { ids: string[]; message: string; previous: GardenTask['status'] };

export function OverdueBanner({ token, todayISO, sheet, onChanged }: {
  token: string;
  todayISO: string;
  /** Show lists as a bottom sheet (mobile widths). */
  sheet: boolean;
  /** Tasks changed: the page reloads its tasks. */
  onChanged: () => void;
}) {
  const { t, i18n } = useTranslation('tasks');
  const isHe = i18n.language === 'he';
  const locale = isHe ? 'he-IL' : 'en-US';

  const [overdue, setOverdue] = useState<GardenTask[]>([]);
  const [autoSkipped, setAutoSkipped] = useState<GardenTask[]>([]);
  const [dismissedToday, setDismissedToday] = useState(() => storageGet(DISMISS_KEY) === todayISO);
  const [seenUntil, setSeenUntil] = useState(() => storageGet(AUTO_SKIP_SEEN_KEY) ?? '');
  const [list, setList] = useState<'overdue' | 'autoSkipped' | null>(null);
  const [busy, setBusy] = useState(false);
  const [undo, setUndo] = useState<Undo | null>(null);
  const undoTimer = useRef<number | null>(null);

  const load = useCallback(() => {
    if (!token) return;
    tasksApi.overdue(token)
      .then(r => { setOverdue(r.overdue); setAutoSkipped(r.autoSkipped); })
      .catch(() => { /* the banner is optional */ });
  }, [token]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setDismissedToday(storageGet(DISMISS_KEY) === todayISO); }, [todayISO]);
  useEffect(() => () => { if (undoTimer.current) window.clearTimeout(undoTimer.current); }, []);

  const showUndo = (u: Undo) => {
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    setUndo(u);
    undoTimer.current = window.setTimeout(() => setUndo(null), UNDO_MS);
  };

  const setStatus = async (ids: string[], status: GardenTask['status'], undoMessage?: string, previous: GardenTask['status'] = 'pending') => {
    if (ids.length === 0) return;
    setBusy(true);
    try {
      await tasksApi.bulkStatus(ids, status, token);
      if (undoMessage) showUndo({ ids, message: undoMessage, previous });
      load();
      onChanged();
    } catch {
      /* leave the list as it is; the user can retry */
    } finally {
      setBusy(false);
    }
  };

  const runUndo = async () => {
    if (!undo) return;
    const u = undo;
    setUndo(null);
    if (undoTimer.current) window.clearTimeout(undoTimer.current);
    await setStatus(u.ids, u.previous);
  };

  const newestAutoSkip = autoSkipped.reduce((max, x) => (x.skipped_at && x.skipped_at > max ? x.skipped_at : max), '');
  const showAutoSkipNotice = autoSkipped.length > 0 && newestAutoSkip > seenUntil;
  const markAutoSkipSeen = () => { storageSet(AUTO_SKIP_SEEN_KEY, newestAutoSkip); setSeenUntil(newestAutoSkip); };
  const dismissForToday = () => { storageSet(DISMISS_KEY, todayISO); setDismissedToday(true); };

  const ids = overdue.map(x => x.id);
  const count = overdue.length;

  return (
    <>
      {showAutoSkipNotice && (
        <div role="status" style={bannerStyle}>
          <span style={{ flex: 1, minWidth: 0 }}>
            {isHe
              ? `דילגנו אוטומטית על ${autoSkipped.length} משימות ביודינמיות שעבר זמנן.`
              : `We automatically skipped ${autoSkipped.length} biodynamic tasks whose time has passed.`}
          </span>
          <button style={linkBtn} onClick={() => setList('autoSkipped')}>{isHe ? 'הצגה' : 'Show'}</button>
          <button style={closeBtn} onClick={markAutoSkipSeen} aria-label={isHe ? 'הבנתי' : 'Got it'}>✕</button>
        </div>
      )}

      {count > 0 && !dismissedToday && (
        <div role="region" aria-label={isHe ? 'משימות ישנות' : 'Old tasks'} style={bannerStyle}>
          <span style={{ flex: '1 1 200px', minWidth: 0 }}>
            🗓️ {isHe ? `יש לכם ${count} משימות ישנות שלא סומנו` : `You have ${count} old tasks that weren't marked`}
          </span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              style={primaryBtn}
              disabled={busy}
              onClick={() => setStatus(ids, 'done', isHe ? `${count} משימות סומנו כבוצעו` : `${count} tasks marked done`)}
            >
              {isHe ? 'סמנו הכל כבוצע' : 'Mark all done'}
            </button>
            <button
              style={ghostBtn}
              disabled={busy}
              onClick={() => setStatus(ids, 'skipped', isHe ? `דילגתם על ${count} משימות` : `${count} tasks skipped`)}
            >
              {isHe ? 'דלגו על הכל' : 'Skip all'}
            </button>
            <button style={linkBtn} onClick={() => setList('overdue')}>{isHe ? 'הצגה' : 'Show'}</button>
            <button style={closeBtn} onClick={dismissForToday} aria-label={isHe ? 'הסתרה להיום' : 'Hide for today'} title={isHe ? 'הסתרה להיום' : 'Hide for today'}>✕</button>
          </div>
        </div>
      )}

      {list && (
        <TaskDialog labelledBy="overdue-list-heading" sheet={sheet} onClose={() => setList(null)}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h3 id="overdue-list-heading" style={{ fontFamily: FRANK, fontSize: '17px', color: GOLD, margin: 0 }}>
              {list === 'overdue'
                ? (isHe ? 'משימות ישנות שלא סומנו' : "Old tasks that weren't marked")
                : (isHe ? 'משימות ביודינמיות שדילגנו עליהן' : 'Biodynamic tasks we skipped')}
            </h3>
            <button style={closeBtn} onClick={() => setList(null)} aria-label={isHe ? 'סגירה' : 'Close'}>✕</button>
          </div>
          {(list === 'overdue' ? overdue : autoSkipped).length === 0 ? (
            <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}99` }}>{isHe ? 'אין משימות כאן.' : 'Nothing here.'}</p>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {(list === 'overdue' ? overdue : autoSkipped).map(task => (
                <li key={task.id} style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 10px', borderRadius: '8px',
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: EN_HEADING, fontSize: '14px', color: PARCH, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{task.title}</div>
                    <div style={{ fontFamily: EN_HEADING, fontSize: '11px', color: `${PARCH}99` }}>
                      {formatLocalDate(task.date, locale, { weekday: 'short', day: 'numeric', month: 'short' })}
                      {task.status === 'skipped' && ` · ${t('modal.statuses.skipped')}`}
                    </div>
                  </div>
                  <button
                    style={smallBtn}
                    disabled={busy}
                    onClick={() => setStatus([task.id], 'done', isHe ? 'סומן כבוצע' : 'Marked done', task.status)}
                  >
                    ✓ {t('modal.statuses.done')}
                  </button>
                  {task.status !== 'skipped' && (
                    <button
                      style={smallBtn}
                      disabled={busy}
                      onClick={() => setStatus([task.id], 'skipped', isHe ? 'דילגתם על המשימה' : 'Task skipped')}
                    >
                      {isHe ? 'דלגו' : 'Skip'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TaskDialog>
      )}

      {undo && (
        <div role="status" aria-live="polite" style={{
          position: 'fixed', insetInline: 0, bottom: '24px', margin: '0 auto', zIndex: 400,
          width: 'fit-content', maxWidth: 'calc(100% - 32px)',
          display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 14px', borderRadius: '10px',
          background: '#1b2b22', border: '1px solid rgba(0,229,195,0.3)', boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
          fontFamily: EN_HEADING, fontSize: '13px', color: PARCH,
        }}>
          <span>{undo.message}</span>
          <button style={{ ...linkBtn, color: GOLD, fontWeight: 700 }} onClick={runUndo}>{isHe ? 'ביטול' : 'Undo'}</button>
        </div>
      )}
    </>
  );
}

const bannerStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap',
  margin: '0 0 10px', padding: '10px 12px', borderRadius: '10px',
  background: 'rgba(0,229,195,0.06)', border: '1px solid rgba(0,229,195,0.2)',
  fontFamily: EN_HEADING, fontSize: '13px', color: PARCH, lineHeight: 1.5,
};
const primaryBtn: React.CSSProperties = {
  padding: '6px 12px', borderRadius: '6px', border: 'none', background: GOLD, color: EARTH,
  fontFamily: EN_HEADING, fontSize: '12px', fontWeight: 700, cursor: 'pointer',
};
const ghostBtn: React.CSSProperties = {
  padding: '6px 12px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.18)', background: 'transparent',
  color: PARCH, fontFamily: EN_HEADING, fontSize: '12px', cursor: 'pointer',
};
const smallBtn: React.CSSProperties = { ...ghostBtn, padding: '4px 9px', fontSize: '11px', flexShrink: 0 };
const linkBtn: React.CSSProperties = {
  background: 'none', border: 'none', padding: '4px 2px', cursor: 'pointer', color: PARCH,
  fontFamily: EN_HEADING, fontSize: '12px', textDecoration: 'underline', textUnderlineOffset: '3px',
};
const closeBtn: React.CSSProperties = {
  background: 'none', border: 'none', color: `${PARCH}99`, cursor: 'pointer', fontSize: '14px', minWidth: '32px', minHeight: '32px',
};
