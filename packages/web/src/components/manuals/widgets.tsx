import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  ManualWidget,
  ManualChecklistWidget,
  ManualTimerWidget,
  ManualCalculatorWidget,
  ManualTimingResponse,
  ManualScheduleConflict,
  LocalizedText,
} from '@gina-haya/shared';
import { computeBd500Dose, describePrepDayHours, describePrepStirHint, type PrepDayHours } from '@gina-haya/shared';
import { manualsApi, asScheduleConflict } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';

type Lang = 'he' | 'en';
const CHUPCHU_AVATAR = '/chupchu_head.jpg';

export interface WidgetProps {
  widget: ManualWidget;
  slug: string;
  lang: Lang;
}

export function ManualWidgetView({ widget, slug, lang }: WidgetProps) {
  switch (widget.type) {
    case 'checklist':     return <ChecklistWidget widget={widget} slug={slug} lang={lang} />;
    case 'timer':         return <TimerWidget widget={widget} lang={lang} />;
    case 'calculator':    return <CalculatorWidget widget={widget} lang={lang} />;
    case 'timingCheck':   return <TimingCheckWidget slug={slug} lang={lang} />;
    case 'addToCalendar': return <AddToCalendarWidget slug={slug} lang={lang} />;
    default:              return null;
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string, lang: Lang, withWeekday = true): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    ...(withWeekday ? { weekday: 'short' as const } : {}),
  });
}

function safeStorageGet(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function safeStorageSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* private mode / quota */ }
}

function ChupchuSays({ children }: { children: React.ReactNode }) {
  return (
    <div className="mp-chupchu-says">
      <img src={CHUPCHU_AVATAR} alt="" />
      <div>{children}</div>
    </div>
  );
}

// ── Checklist ────────────────────────────────────────────────────────────────

function ChecklistWidget({ widget, slug, lang }: { widget: ManualChecklistWidget; slug: string; lang: Lang }) {
  const key = `manuals.${slug}.checklist`;
  const [checked, setChecked] = useState<boolean[]>(() => {
    try {
      const raw = JSON.parse(safeStorageGet(key) ?? '[]');
      return widget.items.map((_, i) => !!raw[i]);
    } catch {
      return widget.items.map(() => false);
    }
  });
  const toggle = (i: number) => {
    setChecked(prev => {
      const next = prev.map((v, j) => (j === i ? !v : v));
      safeStorageSet(key, JSON.stringify(next));
      return next;
    });
  };
  const done = checked.filter(Boolean).length;
  return (
    <div className="mp-widget">
      <h4>{lang === 'he' ? `רשימת ציוד · ${done}/${widget.items.length}` : `Checklist · ${done}/${widget.items.length}`}</h4>
      <div className="mp-check">
        {widget.items.map((item, i) => (
          <label key={i} className={checked[i] ? 'is-checked' : ''}>
            <input type="checkbox" checked={checked[i]} onChange={() => toggle(i)} />
            <span>{item[lang]}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

// ── Timer (stirring) ─────────────────────────────────────────────────────────

type WakeLockSentinelLike = { release: () => Promise<void> };

function playChime() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.28;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 1.7);
    });
    setTimeout(() => { void ctx.close(); }, 2800);
  } catch {
    // no audio
  }
}

function fmtClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function TimerWidget({ widget, lang }: { widget: ManualTimerWidget; lang: Lang }) {
  const total = widget.durationSec;
  const [elapsed, setElapsed] = useState(0);        // seconds, while paused
  const [startedAt, setStartedAt] = useState<number | null>(null); // ms, while running
  const [now, setNow] = useState(Date.now());
  const [finished, setFinished] = useState(false);
  const wakeLock = useRef<WakeLockSentinelLike | null>(null);

  const running = startedAt !== null;
  const spent = Math.min(total, elapsed + (running ? (now - startedAt) / 1000 : 0));
  const remaining = total - spent;
  const every = widget.alternateEverySec ?? 0;
  const phase = every > 0 ? Math.floor(spent / every) : 0;
  const clockwise = phase % 2 === 0;

  const requestWakeLock = useCallback(async () => {
    try {
      const nav = navigator as unknown as { wakeLock?: { request: (t: 'screen') => Promise<WakeLockSentinelLike> } };
      if (nav.wakeLock && !wakeLock.current) wakeLock.current = await nav.wakeLock.request('screen');
    } catch {
      // not supported / denied
    }
  }, []);
  const releaseWakeLock = useCallback(() => {
    const lock = wakeLock.current;
    wakeLock.current = null;
    lock?.release().catch(() => {});
  }, []);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [running]);

  // Wake lock follows the running state (re-acquired when the tab comes back)
  useEffect(() => {
    if (!running) { releaseWakeLock(); return; }
    void requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') { wakeLock.current = null; void requestWakeLock(); }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [running, requestWakeLock, releaseWakeLock]);

  useEffect(() => () => releaseWakeLock(), [releaseWakeLock]);

  useEffect(() => {
    if (running && remaining <= 0) {
      setElapsed(total);
      setStartedAt(null);
      setFinished(true);
      playChime();
    }
  }, [running, remaining, total]);

  // Pulse the direction pill when it flips
  const [flipKey, setFlipKey] = useState(0);
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (phase !== lastPhase.current) { lastPhase.current = phase; setFlipKey(k => k + 1); }
  }, [phase]);

  const start = () => { setNow(Date.now()); setStartedAt(Date.now()); setFinished(false); };
  const pause = () => { setElapsed(spent); setStartedAt(null); };
  const reset = () => { setElapsed(0); setStartedAt(null); setFinished(false); };

  const labels = widget.labels ?? {
    clockwise: { he: 'עם כיוון השעון', en: 'Clockwise' },
    counterClockwise: { he: 'נגד כיוון השעון', en: 'Counter-clockwise' },
  };
  const nextFlip = every > 0 ? every - (spent % every) : 0;

  return (
    <div className="mp-widget mp-timer">
      <h4>{lang === 'he' ? 'טיימר ערבוב' : 'Stirring timer'}</h4>
      <div className="mp-timer-clock" aria-live="off">{fmtClock(remaining)}</div>
      {every > 0 && !finished && (
        <div key={flipKey} className={`mp-timer-dir ${flipKey > 0 ? 'is-flip' : ''}`} aria-live="polite">
          <svg width="20" height="20" viewBox="0 0 24 24" style={{ transform: clockwise ? 'none' : 'scaleX(-1)' }} aria-hidden>
            <path d="M12 4a8 8 0 1 1-7.4 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M3 4.5 4.6 9.2 9.3 7.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {clockwise ? labels.clockwise[lang] : labels.counterClockwise[lang]}
          {running && <span className="mp-muted">· {fmtClock(nextFlip)}</span>}
        </div>
      )}
      {finished && (
        <p className="mp-success">{lang === 'he' ? 'שעה שלמה! הפרפרט מוכן לריסוס ✦' : 'A full hour! The prep is ready to spray ✦'}</p>
      )}
      <div className="mp-row">
        {running
          ? <button className="mp-btn" onClick={pause}>{lang === 'he' ? 'השהיה' : 'Pause'}</button>
          : <button className="mp-btn" onClick={start} disabled={finished}>
              {spent > 0 && !finished ? (lang === 'he' ? 'המשך' : 'Resume') : (lang === 'he' ? 'התחלה' : 'Start')}
            </button>}
        {(spent > 0 || finished) && (
          <button className="mp-btn is-ghost" onClick={reset}>{lang === 'he' ? 'איפוס' : 'Reset'}</button>
        )}
      </div>
    </div>
  );
}

// ── Calculator ───────────────────────────────────────────────────────────────

function fmtAmount(n: number, lang: Lang): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: n < 10 ? 1 : 0 });
}

function CalculatorWidget({ widget, lang }: { widget: ManualCalculatorWidget; lang: Lang }) {
  const p = widget.params;
  const [area, setArea] = useState<string>(String(p.defaultAreaM2));
  const dose = computeBd500Dose(Number(area), p);
  const he = lang === 'he';
  const bucket = p.bucketLiters ?? 10;
  return (
    <div className="mp-widget">
      <h4>{he ? 'מחשבון כמויות' : 'Dose calculator'}</h4>
      <div className="mp-calc-row">
        <label htmlFor="mp-area">{he ? 'שטח הגינה (מ"ר)' : 'Garden area (m²)'}</label>
        <input
          id="mp-area"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={0}
          value={area}
          onChange={e => setArea(e.target.value)}
        />
      </div>
      <div className="mp-calc-out">
        <div>
          <strong>{fmtAmount(dose.grams, lang)}</strong>
          <span>{he ? 'גרם פרפרט 500' : 'grams of BD 500'}</span>
        </div>
        <div>
          <strong>{fmtAmount(dose.liters, lang)}</strong>
          <span>
            {he ? 'ליטר מים' : 'liters of water'}
            {dose.buckets && (he
              ? ` · כ-${dose.buckets} דליים של ${bucket} ליטר`
              : ` · about ${dose.buckets} buckets of ${bucket} L`)}
          </span>
        </div>
      </div>
      {dose.isMinimumBatch && (
        <p className="mp-note">
          {he
            ? `זו המנה המינימלית — מספיקה לעד ${fmtAmount(dose.minimumBatchCoversM2, lang)} מ"ר. מרססים את כל הכמות.`
            : `This is the minimum batch — enough for up to ${fmtAmount(dose.minimumBatchCoversM2, lang)} m². Spray all of it.`}
        </p>
      )}
      <p className="mp-note">{he ? 'ערבוב: שעה שלמה, בכל גודל של מנה.' : 'Stirring: a full hour, whatever the batch size.'}</p>
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
      {(widget.rateNote || widget.sources?.length) && (
        <details className="mp-sources">
          <summary>{he ? 'מאיפה המספרים?' : 'Where do these numbers come from?'}</summary>
          {widget.rateNote && <p className="mp-note">{widget.rateNote[lang]}</p>}
          {widget.sources?.length ? (
            <ul>
              {widget.sources.map(src => (
                <li key={src.name}><bdi>{src.name}</bdi>: {src.rate[lang]}</li>
              ))}
            </ul>
          ) : null}
        </details>
      )}
    </div>
  );
}

// ── Timing (shared fetch for timingCheck + addToCalendar) ────────────────────

const timingCache = new Map<string, Promise<ManualTimingResponse>>();

function useManualTiming(slug: string) {
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  const [state, setState] = useState<{ data?: ManualTimingResponse; error?: string; loading: boolean }>({ loading: !!token });

  const load = useCallback((force = false) => {
    if (!token) { setState({ loading: false }); return; }
    const key = `${slug}:${gardenId ?? ''}`;
    if (force) timingCache.delete(key);
    let p = timingCache.get(key);
    if (!p) {
      p = manualsApi.timing(slug, token, gardenId);
      timingCache.set(key, p);
      p.catch(() => timingCache.delete(key));
    }
    setState(s => ({ ...s, loading: true }));
    p.then(data => setState({ data, loading: false }))
     .catch((err: { errorCode?: string }) => setState({ error: err?.errorCode ?? 'error', loading: false }));
  }, [slug, token, gardenId]);

  useEffect(() => { load(); }, [load]);
  return { ...state, signedIn: !!token, gardenId, token, reload: () => load(true) };
}

function SignInPrompt({ lang }: { lang: Lang }) {
  return (
    <ChupchuSays>
      {lang === 'he'
        ? <>כדי שאבדוק לפי המיקום של הגינה שלכם, <Link className="mp-link" to="/login">התחברו</Link>.</>
        : <>To check by your garden's location, <Link className="mp-link" to="/login">sign in</Link>.</>}
    </ChupchuSays>
  );
}

function TimingError({ code, lang }: { code: string; lang: Lang }) {
  const noGarden = code === 'no_gardens' || code === 'garden_required' || code === 'garden_not_found';
  return (
    <ChupchuSays>
      {noGarden
        ? (lang === 'he'
            ? <>צריך גינה עם מיקום כדי לבדוק תזמון. <Link className="mp-link" to="/gardens">לגינות שלי</Link></>
            : <>I need a garden with a location to check timing. <Link className="mp-link" to="/gardens">My gardens</Link></>)
        : (lang === 'he' ? 'לא הצלחתי לטעון את הלוח כרגע. נסו שוב עוד רגע.' : "I couldn't load the calendar just now. Try again in a moment.")}
    </ChupchuSays>
  );
}

/** Today's application hours: afternoon (recommended) and morning (also possible). */
function DayHours({ hours, lang, withHint }: { hours: PrepDayHours; lang: Lang; withHint?: boolean }) {
  const he = lang === 'he';
  return (
    <div className="mp-hours">
      <div className="mp-hours-row is-best">
        <span>{he ? 'אחר הצהריים' : 'Afternoon'} <bdi>{hours.afternoon.start}–{hours.afternoon.end}</bdi></span>
        <span className="mp-star">{he ? 'מומלץ' : 'recommended'}</span>
      </div>
      <div className="mp-hours-row">
        <span>{he ? 'בוקר' : 'Morning'} <bdi>{hours.morning.start}–{hours.morning.end}</bdi></span>
        <span className="mp-muted">{he ? 'אפשרי גם' : 'also possible'}</span>
      </div>
      {withHint && <p className="mp-note">{describePrepStirHint(hours)[lang]}</p>}
    </div>
  );
}

function TimingCheckWidget({ slug, lang }: { slug: string; lang: Lang }) {
  const { data, error, loading, signedIn } = useManualTiming(slug);
  return (
    <div className="mp-widget">
      <h4>{lang === 'he' ? 'מתי אצלכם?' : 'When, where you are?'}</h4>
      {!signedIn && <SignInPrompt lang={lang} />}
      {signedIn && loading && <p className="mp-muted">{lang === 'he' ? 'בודק את הלוח…' : 'Checking the calendar…'}</p>}
      {signedIn && error && <TimingError code={error} lang={lang} />}
      {data && (
        <>
          <div className={`mp-verdict ${data.today.good ? 'is-good' : 'is-bad'}`}>
            <span aria-hidden>{data.today.good ? '🌙' : '⏳'}</span>
            {data.today.good
              ? (lang === 'he' ? 'היום מתאים!' : 'Today is a good day!')
              : (lang === 'he' ? 'היום פחות מתאים' : 'Today is not ideal')}
          </div>
          <ul className="mp-reasons">
            {data.today.reasons.map((r, i) => <li key={i}>{r[lang]}</li>)}
          </ul>
          {data.today.hours && (
            <>
              <h4>{lang === 'he' ? 'השעות היום' : "Today's hours"}</h4>
              <DayHours hours={data.today.hours} lang={lang} withHint />
            </>
          )}
          <h4>{lang === 'he' ? 'החלונות הקרובים' : 'Next windows'}</h4>
          {data.windows.length === 0
            ? <p className="mp-muted">{lang === 'he' ? 'אין חלון מתאים ב-60 הימים הקרובים.' : 'No suitable window in the next 60 days.'}</p>
            : (
              <div className="mp-windows">
                {data.windows.map(w => (
                  <div key={w.start} className="mp-window">
                    <div className="mp-window-row">
                      <span>
                        {fmtDate(w.start, lang)}
                        {w.end !== w.start && ` – ${fmtDate(w.end, lang)}`}
                      </span>
                      {w.calendarRecommended && <span className="mp-star">★ {lang === 'he' ? 'מומלץ בלוח' : 'calendar pick'}</span>}
                    </div>
                    {w.hours && <div className="mp-window-hours">{describePrepDayHours(w.hours)[lang]}</div>}
                  </div>
                ))}
              </div>
            )}
          <p className="mp-note">
            {data.locationName ? `${data.locationName} · ` : ''}
            {data.hemisphere === 'south'
              ? (lang === 'he' ? 'חצי הכדור הדרומי' : 'Southern hemisphere')
              : (lang === 'he' ? 'חצי הכדור הצפוני' : 'Northern hemisphere')}
            {data.lastApplied && (lang === 'he'
              ? ` · יישום אחרון: ${fmtDate(data.lastApplied, lang, false)}`
              : ` · Last applied: ${fmtDate(data.lastApplied, lang, false)}`)}
          </p>
        </>
      )}
    </div>
  );
}

// ── Add to calendar ──────────────────────────────────────────────────────────

function AddToCalendarWidget({ slug, lang }: { slug: string; lang: Lang }) {
  const timing = useManualTiming(slug);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<ManualScheduleConflict | null>(null);
  const [saved, setSaved] = useState<{ date: string; warning: LocalizedText | null } | null>(null);
  const [failed, setFailed] = useState(false);

  // Default: the next window that passes the cooldown rules, else today
  useEffect(() => {
    if (date || !timing.data) return;
    setDate(timing.data.windows[0]?.start ?? timing.data.today.date);
  }, [timing.data, date]);

  const submit = async (when: string) => {
    if (!timing.token || !when) return;
    setBusy(true); setConflict(null); setFailed(false);
    try {
      const res = await manualsApi.schedule(slug, { gardenId: timing.gardenId, date: when, lang }, timing.token);
      setSaved({ date: res.task.date, warning: res.warning });
      timing.reload();
    } catch (err) {
      const c = asScheduleConflict(err);
      if (c) setConflict(c); else setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mp-widget">
      <h4>{lang === 'he' ? 'הפעם הבאה ביומן' : 'Next time, in the calendar'}</h4>
      {!timing.signedIn && <SignInPrompt lang={lang} />}
      {timing.signedIn && timing.error && <TimingError code={timing.error} lang={lang} />}
      {timing.signedIn && !timing.error && !saved && (
        <>
          <div className="mp-calc-row">
            <input
              className="mp-input"
              style={{ width: 170 }}
              type="date"
              value={date}
              min={timing.data?.today.date}
              onChange={e => { setDate(e.target.value); setConflict(null); }}
            />
            <button className="mp-btn" disabled={busy || !date} onClick={() => submit(date)}>
              {busy ? '…' : (lang === 'he' ? 'הוסיפו ליומן' : 'Add to calendar')}
            </button>
          </div>
          {conflict && (
            <ChupchuSays>
              <div>{conflict.reason[lang]}</div>
              {conflict.earliestAllowedDate && (
                <div style={{ marginTop: 8 }}>
                  {lang === 'he' ? 'התאריך הכי מוקדם שאפשר: ' : 'The earliest date that works: '}
                  <strong>{fmtDate(conflict.earliestAllowedDate, lang)}</strong>
                  <div className="mp-row" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                    <button
                      className="mp-btn"
                      disabled={busy}
                      onClick={() => { setDate(conflict.earliestAllowedDate!); void submit(conflict.earliestAllowedDate!); }}
                    >
                      {lang === 'he' ? `קבעו ל-${fmtDate(conflict.earliestAllowedDate, lang, false)}` : `Book ${fmtDate(conflict.earliestAllowedDate, lang, false)}`}
                    </button>
                  </div>
                </div>
              )}
            </ChupchuSays>
          )}
          {failed && <p className="mp-muted">{lang === 'he' ? 'משהו השתבש. נסו שוב.' : 'Something went wrong. Please try again.'}</p>}
        </>
      )}
      {saved && (
        <>
          <p className="mp-success">
            {lang === 'he' ? `נוסף ליומן ל-${fmtDate(saved.date, lang)} ✓` : `Added for ${fmtDate(saved.date, lang)} ✓`}
            {' '}<Link className="mp-link" to="/calendar">{lang === 'he' ? 'ליומן' : 'Open calendar'}</Link>
          </p>
          {saved.warning && <p className="mp-note">{saved.warning[lang]}</p>}
        </>
      )}
    </div>
  );
}
