import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { LocalizedText, ManualHoursResponse, ManualTreatmentPlanWidget } from '@gina-haya/shared';
import { buildTreatmentPlan, groupTreatmentPlan, slotHoursLine } from '@gina-haya/shared';
import { manualsApi } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';
import { SignInPrompt, TimingError } from './manualUi';
import { fmtDate, localTodayIso } from './manualFormat';

type Lang = 'he' | 'en';

/** Spraying hours on the start date at the garden (null while loading / signed out / no location). */
function usePlanHours(slug: string, date: string, token: string | undefined, gardenId: string | null | undefined) {
  const [state, setState] = useState<{ data?: ManualHoursResponse; error?: string }>({});
  useEffect(() => {
    if (!token || !date) { setState({}); return; }
    let alive = true;
    manualsApi.hours(slug, date, token, gardenId)
      .then(data => { if (alive) setState({ data }); })
      .catch((err: { errorCode?: string }) => { if (alive) setState({ error: err?.errorCode ?? 'error' }); });
    return () => { alive = false; };
  }, [slug, date, token, gardenId]);
  return state;
}

// ── Treatment plan: the list first, then one button books it all ────────────

export function TreatmentPlanWidget({ widget, slug, lang, heading }: {
  widget: ManualTreatmentPlanWidget; slug: string; lang: Lang;
  /** Replaces the spraying-plan title (addToCalendar with several tasks). */
  heading?: LocalizedText;
}) {
  const he = lang === 'he';
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  const today = localTodayIso();
  const [start, setStart] = useState(today);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<number | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // No hours rule: nothing to ask the server for
  const hours = usePlanHours(slug, start, widget.hours ? token : undefined, gardenId);

  const days = groupTreatmentPlan(buildTreatmentPlan(widget.tasks, start || today));
  const firstDayHours = hours.data?.date === start ? hours.data.hours : null;

  const submit = async () => {
    if (!token || !start) return;
    setBusy(true); setFailed(null);
    try {
      const res = await manualsApi.schedule(slug, { gardenId, date: start, lang }, token);
      if (res.saved) setSaved(res.tasks?.length ?? 1);
    } catch (err) {
      setFailed((err as { errorCode?: string })?.errorCode ?? 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mp-widget">
      <h4>{heading?.[lang] ?? (he ? 'תוכנית הריסוס' : 'The spraying plan')}</h4>
      <div className="mp-calc-grid">
        <label htmlFor="mp-plan-start">{he ? 'מתחילים ב' : 'Start on'}</label>
        <input
          id="mp-plan-start"
          className="mp-input"
          type="date"
          value={start}
          min={today}
          onChange={e => { setStart(e.target.value); setSaved(null); }}
        />
      </div>

      <ol className="mp-plan">
        {days.map(d => (
          <li key={d.date}>
            <div className="mp-plan-day">
              <span>{he ? `יום ${d.day}` : `Day ${d.day}`}</span>
              <span className="mp-muted">{fmtDate(d.date, lang)}</span>
            </div>
            <ul>
              {d.entries.map((e, i) => {
                const line = d.date === start ? slotHoursLine(e.template.slot, firstDayHours, undefined) : null;
                return (
                  <li key={i}>
                    {e.template.title[lang]}
                    {line && <small className="mp-muted"> · {line[lang].replace(/\.$/, '')}</small>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>

      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
      {widget.hours && (
        <p className="mp-note">
          {he
            ? `מרססים בבוקר המוקדם או 2–3 שעות לפני השקיעה, לא בחום של מעל ${widget.hours.maxTempC} מעלות.`
            : `Spray in the early morning or 2–3 hours before sunset, never above ${widget.hours.maxTempC}°C.`}
          {firstDayHours && (he ? ' השעות ייכתבו בכל משימה.' : ' The hours go into each task.')}
        </p>
      )}

      {!token && <SignInPrompt lang={lang} />}
      {token && saved == null && (
        <div className="mp-row" style={{ justifyContent: 'flex-start' }}>
          <button className="mp-btn" disabled={busy || !start} onClick={submit}>
            {busy ? '…' : (he ? 'הוסיפו את התוכנית ללוח' : 'Add the plan to the calendar')}
          </button>
        </div>
      )}
      {failed && (failed === 'no_gardens' || failed === 'garden_required' || failed === 'garden_not_found'
        ? <TimingError code={failed} lang={lang} />
        : <p className="mp-muted">{he ? 'משהו השתבש. נסו שוב.' : 'Something went wrong. Please try again.'}</p>)}
      {saved != null && (
        <p className="mp-success">
          {he ? `נוספו ${saved} משימות ללוח ✓` : `${saved} tasks added to the calendar ✓`}
          {' '}<Link className="mp-link" to="/calendar">{he ? 'ליומן' : 'Open calendar'}</Link>
        </p>
      )}
    </div>
  );
}
