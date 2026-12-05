import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ManualAddToCalendarWidget, ManualTaskTemplate, ManualTimerReminder } from '@gina-haya/shared';
import { addDaysISO, dateFromFermentStart } from '@gina-haya/shared';
import { manualsApi } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';
import { useManualState } from './manualState';
import { useFermentStart } from './savedRun';
import { SignInPrompt, TimingError } from './manualUi';
import { fmtDate, localTodayIso } from './manualFormat';

type Lang = 'he' | 'en';

const isGardenError = (code: string) => code === 'no_gardens' || code === 'garden_required' || code === 'garden_not_found';

export function SaveError({ code, lang }: { code: string; lang: Lang }) {
  return isGardenError(code)
    ? <TimingError code={code} lang={lang} />
    : <p className="mp-muted">{lang === 'he' ? 'משהו השתבש. נסו שוב.' : 'Something went wrong. Please try again.'}</p>;
}

// ── "Add a reminder for when it's ready" (a running timer) ──────────────────

/** Two end times this close are the same brew (a re-render, not a new run). */
const SAME_END_MS = 60_000;

export function TimerReminderButton({ slug, lang, reminder, endsAt }: {
  slug: string; lang: Lang; reminder: ManualTimerReminder;
  /** When the running timer ends (ms). */
  endsAt: number;
}) {
  const he = lang === 'he';
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  // The end time already booked, so leaving the step doesn't offer it twice
  const [booked, setBooked] = useManualState<{ endsAt: number; date: string } | null>(slug, 'timer.reminder', null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const submit = async () => {
    if (!token) return;
    setBusy(true); setFailed(null);
    try {
      const res = await manualsApi.reminder(slug, { gardenId, endsAt: new Date(endsAt).toISOString(), lang }, token);
      setBooked({ endsAt, date: res.task.date });
    } catch (err) {
      setFailed((err as { errorCode?: string })?.errorCode ?? 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!token) return <SignInPrompt lang={lang} />;
  if (booked && Math.abs(booked.endsAt - endsAt) < SAME_END_MS) {
    return (
      <p className="mp-success">
        {he ? `תזכורת נוספה ליומן ל-${fmtDate(booked.date, lang)} ✓` : `Reminder added for ${fmtDate(booked.date, lang)} ✓`}
        {' '}<Link className="mp-link" to="/calendar">{he ? 'ליומן' : 'Open calendar'}</Link>
      </p>
    );
  }
  return (
    <>
      <div className="mp-row" style={{ marginTop: 10 }}>
        <button type="button" className="mp-btn is-ghost" disabled={busy} onClick={submit}>
          {busy ? '…' : reminder.button[lang]}
        </button>
      </div>
      {failed && <SaveError code={failed} lang={lang} />}
    </>
  );
}

// ── One task, some days from now, with no day check ─────────────────────────

export function AnyDayTaskWidget({ task, slug, lang }: {
  task: NonNullable<ManualAddToCalendarWidget['task']> & ManualTaskTemplate; slug: string; lang: Lang;
}) {
  const he = lang === 'he';
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  const today = localTodayIso();
  // Counted from the saved start of the manual's ferment, when the task says so
  const fermentStart = useFermentStart(slug);
  const from = task.fromFermentStart ? fermentStart : null;
  const [date, setDate] = useState(() => task.fromFermentStart
    ? dateFromFermentStart(from, task.offsetDays, today)
    : addDaysISO(today, task.offsetDays));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const submit = async () => {
    if (!token || !date) return;
    setBusy(true); setFailed(null);
    try {
      const res = await manualsApi.schedule(slug, { gardenId, date, lang }, token);
      if (res.saved) setSaved(res.task.date);
    } catch (err) {
      setFailed((err as { errorCode?: string })?.errorCode ?? 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mp-widget">
      <h4>{he ? 'ליומן' : 'To the calendar'}: {task.title[lang]}</h4>
      {!token && <SignInPrompt lang={lang} />}
      {token && !saved && (
        <div className="mp-calc-row">
          <input
            className="mp-input"
            style={{ width: 170 }}
            type="date"
            aria-label={he ? 'תאריך' : 'Date'}
            value={date}
            min={today}
            onChange={e => setDate(e.target.value)}
          />
          <button className="mp-btn" disabled={busy || !date} onClick={submit}>
            {busy ? '…' : (he ? 'הוסיפו ליומן' : 'Add to calendar')}
          </button>
        </div>
      )}
      {!saved && (
        <p className="mp-note">
          {from
            ? (he ? `ההצעה: ${task.offsetDays} ימים מתחילת התסיסה. אפשר לשנות את התאריך.` : `Suggested: ${task.offsetDays} days from the start of fermenting. You can change the date.`)
            : (he ? `ההצעה: בעוד ${task.offsetDays} ימים. אפשר לשנות את התאריך.` : `Suggested: in ${task.offsetDays} days. You can change the date.`)}
        </p>
      )}
      {failed && <SaveError code={failed} lang={lang} />}
      {saved && (
        <p className="mp-success">
          {he ? `נוסף ליומן ל-${fmtDate(saved, lang)} ✓` : `Added for ${fmtDate(saved, lang)} ✓`}
          {' '}<Link className="mp-link" to="/calendar">{he ? 'ליומן' : 'Open calendar'}</Link>
        </p>
      )}
    </div>
  );
}
