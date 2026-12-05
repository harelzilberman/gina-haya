import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  normalizePrepCode,
  prepDayHours,
  describePrepStirHint,
  type BiodynamicDay,
  type ContentItem,
  type PrepCode,
} from '@gina-haya/shared';
import type { GardenTask } from '../../api/tasks';
import { contentApi } from '../../api/content';
import { useChupChuPanelStore } from '../../stores/chupChuPanelStore';
import { EN_HEADING } from '../../styles/fonts';
import {
  EARTH, GOLD, PARCH, FRANK, NIGHT_CARD, DAY_TYPE_STYLES, SOURCE_STYLES, getTaskSource, formatLocalDate,
} from './taskStyles';

// ── Task card on the calendar page ───────────────────────────────────────────
//
// Tapping a task opens it in VIEW mode: details, the day's biodynamic info,
// prep hours, and manuals / articles that help do it (GET /api/content/related),
// with a search over all content (GET /api/content/search). "Edit" switches
// the same card to the edit form; Save / Cancel return to view mode.

const CHUPCHU_AVATAR = '/chupchu_head.jpg';
const SEARCH_DEBOUNCE_MS = 300;

type Lang = 'he' | 'en';

export type TaskFormValues = { date: string; title: string; notes?: string; status?: GardenTask['status'] };

// ── Dialog shell: centred modal, bottom sheet on narrow screens ──────────────

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function TaskDialog({
  labelledBy, onClose, sheet, children,
}: {
  labelledBy: string;
  onClose: () => void;
  /** Bottom sheet (mobile widths) instead of a centred modal. */
  sheet: boolean;
  children: React.ReactNode;
}) {
  const { i18n } = useTranslation();
  const isHe = i18n.language === 'he';
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus in on open, back to the opener on close; Esc closes; Tab stays inside.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>('[autofocus], [data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const items = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => el.offsetParent !== null);
      if (items.length === 0) { e.preventDefault(); return; }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === firstEl || !panelRef.current.contains(active))) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && (active === lastEl || !panelRef.current.contains(active))) { e.preventDefault(); firstEl.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, []);

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        display: 'flex', alignItems: sheet ? 'flex-end' : 'center', justifyContent: 'center',
        background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)',
      }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        dir={isHe ? 'rtl' : 'ltr'}
        style={{
          background: NIGHT_CARD, border: '1px solid rgba(0,229,195,0.2)',
          borderRadius: sheet ? '16px 16px 0 0' : '12px',
          padding: sheet ? '12px 18px calc(18px + env(safe-area-inset-bottom))' : '22px 24px',
          width: '100%', maxWidth: sheet ? '100%' : '480px',
          maxHeight: sheet ? '88vh' : 'min(86vh, 760px)', overflowY: 'auto',
          margin: sheet ? 0 : '0 16px', boxSizing: 'border-box', outline: 'none',
          boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
        }}
      >
        {sheet && <div aria-hidden style={{ width: 40, height: 4, borderRadius: 99, background: 'rgba(255,255,255,0.18)', margin: '0 auto 12px' }} />}
        {children}
      </div>
    </div>
  );
}

// ── Edit form (also the "new task" form) ─────────────────────────────────────

export function TaskEditForm({
  initialDate, task, onSave, onCancel, onDelete, headingId,
}: {
  initialDate: string;
  task: GardenTask | null;
  onSave: (values: TaskFormValues) => void;
  onCancel: () => void;
  onDelete?: () => void;
  headingId: string;
}) {
  const { t, i18n } = useTranslation('tasks');
  const isHe = i18n.language === 'he';

  const [title, setTitle]   = useState(task?.title ?? '');
  const [date,  setDate]    = useState(task?.date ?? initialDate);
  const [notes, setNotes]   = useState(task?.notes ?? '');
  const [status, setStatus] = useState<GardenTask['status']>(task?.status ?? 'pending');

  const save = () => { if (title.trim()) onSave({ date, title: title.trim(), notes: notes || undefined, status }); };

  const inputStyle: React.CSSProperties = {
    width: '100%', boxSizing: 'border-box',
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(0,229,195,0.2)',
    borderRadius: '6px', padding: '8px 10px',
    fontFamily: EN_HEADING, fontSize: '14px', color: PARCH,
    outline: 'none', direction: isHe ? 'rtl' : 'ltr',
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
        <h3 id={headingId} style={{ fontFamily: FRANK, fontSize: '18px', color: GOLD, margin: 0 }}>
          {task ? t('modal.editTask') : t('modal.newTask')}
        </h3>
        <button onClick={onCancel} aria-label={t('modal.cancel')} style={closeBtnStyle}>✕</button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <input
          type="text"
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder={t('modal.titlePlaceholder')}
          aria-label={t('modal.titlePlaceholder')}
          style={inputStyle}
          data-autofocus
          onKeyDown={e => { if (e.key === 'Enter') save(); }}
        />
        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
          aria-label={isHe ? 'תאריך' : 'Date'}
          style={{ ...inputStyle, direction: 'ltr', textAlign: 'left' }}
        />
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder={t('modal.notesPlaceholder')}
          aria-label={t('modal.notesPlaceholder')}
          rows={3}
          style={{ ...inputStyle, resize: 'vertical', minHeight: '70px' }}
        />
        {task && (
          <div style={{ display: 'flex', gap: '6px' }}>
            {(['pending', 'done', 'skipped'] as const).map(s => (
              <button
                key={s}
                onClick={() => setStatus(s)}
                aria-pressed={status === s}
                style={{
                  flex: 1, padding: '6px', borderRadius: '6px', cursor: 'pointer',
                  border: `1px solid ${status === s ? GOLD : 'rgba(255,255,255,0.1)'}`,
                  background: status === s ? 'rgba(0,229,195,0.12)' : 'transparent',
                  color: status === s ? GOLD : `${PARCH}99`,
                  fontFamily: EN_HEADING, fontSize: '11px',
                }}
              >
                {t(`modal.statuses.${s}`)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '20px', justifyContent: 'space-between', alignItems: 'center' }}>
        {task && onDelete ? <DeleteButton onDelete={onDelete} /> : <span />}
        <div style={{ display: 'flex', gap: '8px', marginInlineStart: 'auto' }}>
          <button onClick={onCancel} style={ghostBtnStyle}>{t('modal.cancel')}</button>
          <button
            onClick={save}
            disabled={!title.trim()}
            style={{
              padding: '8px 18px', borderRadius: '6px', border: 'none',
              background: title.trim() ? GOLD : 'rgba(0,229,195,0.3)',
              color: EARTH, cursor: title.trim() ? 'pointer' : 'not-allowed',
              fontFamily: FRANK, fontSize: '14px', fontWeight: 700,
            }}
          >
            {t('modal.save')}
          </button>
        </div>
      </div>
    </>
  );
}

// ── Delete with an inline confirm step ───────────────────────────────────────

function DeleteButton({ onDelete }: { onDelete: () => void }) {
  const { t, i18n } = useTranslation('tasks');
  const isHe = i18n.language === 'he';
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (confirming) confirmRef.current?.focus(); }, [confirming]);

  if (!confirming) {
    return (
      <button onClick={() => setConfirming(true)} style={dangerBtnStyle}>
        🗑 {t('modal.delete')}
      </button>
    );
  }
  return (
    <div role="group" aria-label={isHe ? 'אישור מחיקה' : 'Confirm delete'} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontFamily: EN_HEADING, fontSize: '12px', color: '#e88' }}>{isHe ? 'למחוק את המשימה?' : 'Delete this task?'}</span>
      <button ref={confirmRef} onClick={onDelete} style={{ ...dangerBtnStyle, background: 'rgba(220,80,80,0.18)' }}>
        {isHe ? 'כן, למחוק' : 'Yes, delete'}
      </button>
      <button onClick={() => setConfirming(false)} style={ghostBtnStyle}>{isHe ? 'לא' : 'No'}</button>
    </div>
  );
}

// ── View mode ────────────────────────────────────────────────────────────────

/** The prep a task is about (bd_prep / biodynamic tasks only), or null. */
function taskPrep(task: GardenTask): PrepCode | null {
  const src = task.source_action ?? '';
  const isPrep = task.category === 'bd_prep' || task.type === 'biodynamic' || /^prep\d+/.test(src) || src.startsWith('manual:');
  return isPrep ? normalizePrepCode(`${task.title} ${src}`) : null;
}

/** Notes, with "/manuals/<slug>" lines shown as links. */
function NotesText({ notes, isHe }: { notes: string; isHe: boolean }) {
  return (
    <div style={{ fontFamily: EN_HEADING, fontSize: '14px', lineHeight: 1.6, color: PARCH, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
      {notes.split('\n').map((line, i) => {
        const m = /^\/manuals\/([a-z0-9-]+)$/.exec(line.trim());
        return (
          <div key={i}>
            {m
              ? <Link to={`/manuals/${m[1]}`} style={{ color: GOLD }}>{isHe ? 'למדריך המודרך ←' : 'Open the guided manual →'}</Link>
              : line}
          </div>
        );
      })}
    </div>
  );
}

function ContentCard({ item, lang, onOpen }: { item: ContentItem; lang: Lang; onOpen: () => void }) {
  const isHe = lang === 'he';
  const [imgOk, setImgOk] = useState(!!item.image);
  return (
    <Link
      to={item.url}
      onClick={onOpen}
      style={{
        display: 'flex', gap: '10px', alignItems: 'stretch', textDecoration: 'none', color: PARCH,
        background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(0,229,195,0.15)', borderRadius: '10px',
        overflow: 'hidden', minHeight: '68px',
      }}
    >
      <div style={{ flex: '0 0 68px', background: 'rgba(0,229,195,0.06)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '24px' }}>
        {imgOk
          ? <img src={item.image!} alt="" loading="lazy" onError={() => setImgOk(false)} style={{ width: '68px', height: '100%', objectFit: 'cover', display: 'block' }} />
          : <span aria-hidden>{item.type === 'manual' ? '🎬' : '📖'}</span>}
      </div>
      <div style={{ flex: 1, minWidth: 0, padding: '8px 10px 8px 0', paddingInlineEnd: '10px' }}>
        {item.type === 'manual' && (
          <span style={{
            display: 'inline-block', fontFamily: EN_HEADING, fontSize: '10px', fontWeight: 700,
            color: EARTH, background: '#f3b84a', borderRadius: '99px', padding: '1px 8px', marginBottom: '3px',
          }}>
            {isHe ? 'מדריך מודרך' : 'Guided manual'}
          </span>
        )}
        <div style={{ fontFamily: FRANK, fontSize: '14px', color: GOLD, lineHeight: 1.3 }}>{item.title[lang]}</div>
        {item.summary[lang] && (
          <div style={{
            fontFamily: EN_HEADING, fontSize: '12px', color: `${PARCH}B3`, lineHeight: 1.45, marginTop: '2px',
            display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
          }}>
            {item.summary[lang]}
          </div>
        )}
      </div>
    </Link>
  );
}

function ChupchuLine({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      display: 'flex', gap: '10px', alignItems: 'flex-start',
      background: 'rgba(243,184,74,0.08)', border: '1px solid rgba(243,184,74,0.25)', borderRadius: '10px', padding: '10px 12px',
    }}>
      <img src={CHUPCHU_AVATAR} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flex: '0 0 32px' }} />
      <div style={{ fontFamily: EN_HEADING, fontSize: '13px', lineHeight: 1.55, color: PARCH }}>{children}</div>
    </div>
  );
}

function SearchPanel({ initialQuery, lang, token, onBack, onOpen, headingId }: {
  initialQuery: string;
  lang: Lang;
  token: string;
  onBack: () => void;
  onOpen: () => void;
  headingId: string;
}) {
  const isHe = lang === 'he';
  const [q, setQ] = useState(initialQuery);
  const [state, setState] = useState<{ items: ContentItem[]; loading: boolean; error: boolean }>({ items: [], loading: true, error: false });
  const seq = useRef(0);

  useEffect(() => {
    const id = ++seq.current;
    const query = q.trim();
    if (!query) { setState({ items: [], loading: false, error: false }); return; }
    setState(s => ({ ...s, loading: true }));
    const timer = window.setTimeout(() => {
      contentApi.search(query, lang, token)
        .then(r => { if (id === seq.current) setState({ items: r.items, loading: false, error: false }); })
        .catch(() => { if (id === seq.current) setState({ items: [], loading: false, error: true }); });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [q, lang, token]);

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
        <button onClick={onBack} aria-label={isHe ? 'חזרה למשימה' : 'Back to the task'} style={closeBtnStyle}>{isHe ? '→' : '←'}</button>
        <h3 id={headingId} style={{ fontFamily: FRANK, fontSize: '17px', color: GOLD, margin: 0 }}>
          {isHe ? 'חיפוש מדריכים ומאמרים' : 'Search guides and articles'}
        </h3>
      </div>
      <input
        type="search"
        value={q}
        onChange={e => setQ(e.target.value)}
        data-autofocus
        aria-label={isHe ? 'מה לחפש' : 'Search for'}
        placeholder={isHe ? 'למשל: קומפוסט, כנימות, גיזום…' : 'e.g. compost, aphids, pruning…'}
        style={{
          width: '100%', boxSizing: 'border-box', background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(0,229,195,0.3)', borderRadius: '8px', padding: '9px 12px',
          fontFamily: EN_HEADING, fontSize: '15px', color: PARCH, outline: 'none', direction: isHe ? 'rtl' : 'ltr',
        }}
      />
      <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '12px' }}>
        {state.loading && <span style={mutedText}>{isHe ? 'מחפש…' : 'Searching…'}</span>}
        {!state.loading && state.error && <span style={mutedText}>{isHe ? 'החיפוש לא הצליח. נסו שוב.' : 'Search failed. Please try again.'}</span>}
        {!state.loading && !state.error && q.trim() && state.items.length === 0 && (
          <span style={mutedText}>{isHe ? 'לא מצאתי משהו שמתאים. נסו מילה אחרת.' : 'Nothing matched. Try another word.'}</span>
        )}
        {!state.loading && state.items.map(item => <ContentCard key={`${item.type}:${item.slug}`} item={item} lang={lang} onOpen={onOpen} />)}
      </div>
    </>
  );
}

export function TaskDetails({
  task, bd, timezone, coords, token, onToggleStatus, onSave, onDelete, onClose,
}: {
  task: GardenTask;
  /** The day's biodynamic data, when the page already has it. */
  bd?: BiodynamicDay;
  timezone: string;
  coords: { latitude: number; longitude: number };
  token: string;
  onToggleStatus: (task: GardenTask) => void;
  onSave: (task: GardenTask, values: TaskFormValues) => Promise<void> | void;
  onDelete: (task: GardenTask) => void;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation('tasks');
  const isHe = i18n.language === 'he';
  const lang: Lang = isHe ? 'he' : 'en';
  const locale = isHe ? 'he-IL' : 'en-US';
  const [mode, setMode] = useState<'view' | 'edit' | 'search'>('view');
  const headingId = `task-details-${task.id}`;

  // ── Related content (refetched when the task's text changes) ──
  const [related, setRelated] = useState<{ items: ContentItem[]; loading: boolean }>({ items: [], loading: true });
  useEffect(() => {
    let alive = true;
    setRelated(r => ({ ...r, loading: true }));
    contentApi.related(task.id, token, lang)
      .then(r => { if (alive) setRelated({ items: r.items, loading: false }); })
      .catch(() => { if (alive) setRelated({ items: [], loading: false }); });
    return () => { alive = false; };
  }, [task.id, task.title, task.notes, token, lang]);

  // Switching view / edit / search replaces the focused element: move focus to
  // the new mode's main control so keyboard users stay inside the dialog.
  const firstMode = useRef(true);
  useEffect(() => {
    if (firstMode.current) { firstMode.current = false; return; }
    const dialog = document.getElementById(headingId)?.closest('[role="dialog"]');
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
  }, [mode, headingId]);

  const openChupchu = useChupChuPanelStore(s => s.open);
  // Opens the chat with the visible prefill AND the task as structured context
  // (sent with the next message; the server re-reads it by id and adds the
  // day's calendar info, prep timing and these guides for that turn).
  const askChupchu = useCallback(() => {
    const when = formatLocalDate(task.date, locale, { day: 'numeric', month: 'long', year: 'numeric' });
    onClose();
    openChupchu(
      isHe ? `שאלה על המשימה "${task.title}" (${when}): ` : `About my task "${task.title}" (${when}): `,
      {
        id: task.id,
        title: task.title,
        date: task.date,
        type: task.type,
        category: task.category ?? null,
        status: task.status,
        description: task.notes,
        source: task.source_action,
        relatedSlugs: related.items.map(i => ({ type: i.type, slug: i.slug })),
      },
    );
  }, [onClose, openChupchu, isHe, locale, task, related.items]);

  if (mode === 'edit') {
    return (
      <TaskEditForm
        key={`${task.id}:${task.updated_at}`}
        headingId={headingId}
        initialDate={task.date}
        task={task}
        onSave={async values => { await onSave(task, values); setMode('view'); }}
        onCancel={() => setMode('view')}
        onDelete={() => onDelete(task)}
      />
    );
  }
  if (mode === 'search') {
    return (
      <SearchPanel
        headingId={headingId}
        initialQuery={task.title}
        lang={lang}
        token={token}
        onBack={() => setMode('view')}
        onOpen={onClose}
      />
    );
  }

  const isDone = task.status === 'done';
  const src = SOURCE_STYLES[getTaskSource(task)];
  const dayStyle = bd ? DAY_TYPE_STYLES[bd.dayType] : undefined;
  const prep = taskPrep(task);
  const hours = prep ? prepDayHours(prep, task.date, coords.latitude, coords.longitude, timezone) : null;

  return (
    <>
      {/* Header: status toggle, title, close */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', marginBottom: '10px' }}>
        <button
          onClick={() => onToggleStatus(task)}
          aria-pressed={isDone}
          aria-label={isDone ? t('panel.markPending', { title: task.title }) : t('panel.markDone', { title: task.title })}
          style={{
            flex: '0 0 32px', width: 32, height: 32, marginTop: 1, borderRadius: '6px', cursor: 'pointer',
            border: `2px solid ${isDone ? '#4A9C68' : 'rgba(255,255,255,0.3)'}`,
            background: isDone ? '#4A9C68' : 'transparent', color: 'white', fontSize: '16px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}
        >
          {isDone ? '✓' : ''}
        </button>
        <h3 id={headingId} style={{
          flex: 1, minWidth: 0, margin: 0, fontFamily: FRANK, fontSize: '19px', lineHeight: 1.35,
          color: isDone ? `${PARCH}99` : GOLD, textDecoration: isDone ? 'line-through' : 'none', overflowWrap: 'anywhere',
        }}>
          {task.title}
        </h3>
        <button onClick={onClose} aria-label={isHe ? 'סגירה' : 'Close'} style={closeBtnStyle}>✕</button>
      </div>

      {/* Date, type, status */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginBottom: '14px' }}>
        <span style={{ fontFamily: EN_HEADING, fontSize: '13px', color: PARCH }}>
          {formatLocalDate(task.date, locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        </span>
        <span style={{
          fontFamily: EN_HEADING, fontSize: '11px', background: src.badgeBg, color: src.badgeColor,
          borderRadius: '4px', padding: '2px 7px',
        }}>
          {src.icon} {t(src.labelKey)}
        </span>
        <span style={{ fontFamily: EN_HEADING, fontSize: '11px', color: isDone ? '#7fd39a' : `${PARCH}99` }}>
          · {t(`modal.statuses.${task.status}`)}
        </span>
      </div>

      {task.notes && (
        <section style={{ marginBottom: '14px' }}>
          <NotesText notes={task.notes} isHe={isHe} />
        </section>
      )}

      {/* The day in the biodynamic calendar (if the page has it loaded) */}
      {bd && (
        <section aria-label={isHe ? 'היום בלוח הביודינמי' : 'The day in the calendar'} style={{
          display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '14px',
          fontFamily: EN_HEADING, fontSize: '12px', color: PARCH,
        }}>
          {dayStyle && (
            <span style={{ background: dayStyle.bg, color: dayStyle.color, borderRadius: '99px', padding: '3px 9px', fontWeight: 600 }}>
              {dayStyle.emoji} {t(dayStyle.labelKey)}
            </span>
          )}
          <span>🌙 {isHe ? (bd.moonPhaseHe ?? bd.moonPhaseNameHe) : bd.moonPhaseName}</span>
          <span>· {isHe ? bd.ascendingDescendingHe : bd.ascendingDescending}</span>
          {(bd.nodeBlackoutToday ?? bd.nodeActive) && <span style={{ color: '#f3b84a' }}>· {isHe ? 'יום צומת' : 'node day'}</span>}
        </section>
      )}

      {/* Prep hours (prepHours.ts) */}
      {hours && (
        <section style={{
          marginBottom: '14px', padding: '10px 12px', borderRadius: '10px',
          background: 'rgba(243,184,74,0.08)', border: '1px solid rgba(243,184,74,0.25)',
          fontFamily: EN_HEADING, fontSize: '13px', color: PARCH, lineHeight: 1.6,
        }}>
          <div style={{ fontWeight: 700, color: '#f3b84a', marginBottom: '2px' }}>{isHe ? 'השעות המומלצות' : 'Recommended hours'}</div>
          {hours.afternoon && (
            <div>
              {isHe ? 'אחר הצהריים' : 'Afternoon'} <bdi>{hours.afternoon.start}–{hours.afternoon.end}</bdi> <strong>({isHe ? 'מומלץ' : 'recommended'})</strong>
            </div>
          )}
          <div>
            {isHe ? 'בוקר' : 'Morning'} <bdi>{hours.morning.start}–{hours.morning.end}</bdi>{' '}
            {hours.afternoon
              ? <>({isHe ? 'אפשרי גם' : 'also possible'})</>
              : <strong>({isHe ? 'מומלץ' : 'recommended'})</strong>}
          </div>
          <div style={{ fontSize: '12px', color: `${PARCH}B3`, marginTop: '4px' }}>{describePrepStirHint(hours)[lang]}</div>
        </section>
      )}

      {/* Related manuals and articles */}
      <section aria-labelledby={`${headingId}-related`} style={{ marginBottom: '12px' }}>
        <h4 id={`${headingId}-related`} style={{ fontFamily: FRANK, fontSize: '15px', color: GOLD, margin: '0 0 8px' }}>
          {isHe ? 'מדריכים ומאמרים לביצוע' : 'Guides and articles for this task'}
        </h4>
        {related.loading ? (
          <span style={mutedText}>{isHe ? 'מחפש מדריכים…' : 'Looking for guides…'}</span>
        ) : related.items.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {related.items.map(item => <ContentCard key={`${item.type}:${item.slug}`} item={item} lang={lang} onOpen={onClose} />)}
          </div>
        ) : (
          <ChupchuLine>
            {isHe ? 'עוד אין לי מדריך בדיוק על זה, אבל אפשר לחפש או לשאול אותי.' : "I don't have a guide on exactly this yet, but you can search or ask me."}
          </ChupchuLine>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px', alignItems: 'center', marginTop: '10px' }}>
          <button onClick={() => setMode('search')} style={{ ...ghostBtnStyle, color: GOLD, borderColor: 'rgba(0,229,195,0.35)' }}>
            🔍 {isHe ? 'חיפוש מדריכים נוספים' : 'Search more guides'}
          </button>
          <button onClick={askChupchu} style={linkBtnStyle}>
            {isHe ? "שאל את צ'ופצ'ו על המשימה" : 'Ask Chupchu about this task'}
          </button>
        </div>
      </section>

      {/* Actions */}
      <div style={{
        display: 'flex', gap: '8px', justifyContent: 'space-between', alignItems: 'center',
        borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '14px', marginTop: '6px',
      }}>
        <DeleteButton onDelete={() => onDelete(task)} />
        <button
          onClick={() => setMode('edit')}
          data-autofocus
          style={{
            padding: '8px 20px', borderRadius: '6px', border: 'none', background: GOLD, color: EARTH,
            cursor: 'pointer', fontFamily: FRANK, fontSize: '14px', fontWeight: 700,
          }}
        >
          ✎ {isHe ? 'עריכה' : 'Edit'}
        </button>
      </div>
    </>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const closeBtnStyle: React.CSSProperties = {
  background: 'none', border: 'none', color: `${PARCH}99`, cursor: 'pointer', fontSize: '18px',
  minWidth: '36px', minHeight: '36px', flex: '0 0 auto',
};
const ghostBtnStyle: React.CSSProperties = {
  padding: '8px 14px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.15)',
  color: `${PARCH}CC`, background: 'transparent', cursor: 'pointer', fontFamily: EN_HEADING, fontSize: '13px',
};
const dangerBtnStyle: React.CSSProperties = {
  padding: '8px 12px', borderRadius: '6px', border: '1px solid rgba(220,80,80,0.35)',
  color: 'rgba(235,110,110,0.95)', background: 'transparent', cursor: 'pointer', fontFamily: EN_HEADING, fontSize: '13px',
};
const linkBtnStyle: React.CSSProperties = {
  background: 'none', border: 'none', padding: '4px 0', cursor: 'pointer', color: `${PARCH}CC`,
  fontFamily: EN_HEADING, fontSize: '12.5px', textDecoration: 'underline', textUnderlineOffset: '3px',
};
const mutedText: React.CSSProperties = { fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}99` };
