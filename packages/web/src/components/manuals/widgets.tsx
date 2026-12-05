import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  ManualWidget,
  ManualEquipmentWidget,
  ManualDayResponse,
  ManualScheduleNotGoodDay,
  ManualTimerWidget,
  ManualCalculatorWidget,
  ManualAddToCalendarWidget,
  ManualTimingResponse,
  ManualScheduleConflict,
  LocalizedText,
} from '@gina-haya/shared';
import { IDLE_RUN, buildTreatmentPlan,isCropInSeason, resolveCropTasks, resolveSeasonTasks, type Crop, type DayType, type FermentRange, type SeasonOption,computePrepDose, PREP_DOSE_INFO, formatTimerClock, describeDuration, isLongTimer, describePrepDayHours, describePrepStirHint, describeAfternoonWindow, activityNeedsCrop, ELEMENT_DAY_LABELS, MANUAL_ACTIVITY_LABELS, PREP_LABELS, type PrepDayHours } from '@gina-haya/shared';
import { SoilTestWidget, CompostCalculatorWidget } from './soilWidgets';
import { CompostRatioWidget, PrepPlacementWidget, CompostDiagnoseWidget } from './compostWidgets';
import { ManualLinkView, ArticleLinkView } from './linkWidgets';
import { PestRecipeWidget } from './pestWidgets';
import { TreatmentPlanWidget } from './planWidgets';
import { CropPickerWidget } from './cropWidgets';
import { SeasonPickerWidget, SeedRateWidget } from './seasonWidgets';
import { useSeasonChoice } from './seasonChoice';
import { CompostTeaWidget } from './teaWidgets';
import { HorsetailTeaWidget, MorningHoursWidget } from './horsetailWidgets';
import { FermentTrackerWidget, PlantFermentWidget, DilutionWidget } from './fermentWidgets';
import { useSavedRun } from './savedRun';
import { TimerReminderButton, AnyDayTaskWidget } from './reminderWidgets';
import { useCropChoice } from './cropChoice';
import { useManualTiming } from './useManualTiming';
import { ChupchuSays, SignInPrompt, TimingError } from './manualUi';
import { fmtDate, localTodayIso } from './manualFormat';
import { manualsApi, asScheduleConflict } from '../../api/manuals';

type Lang = 'he' | 'en';

export interface WidgetProps {
  widget: ManualWidget;
  slug: string;
  lang: Lang;
  /** 0-based index of the step showing the widget. */
  stepIndex?: number;
  /** The player's mute toggle: silences chimes and vibration too. */
  muted?: boolean;
  /** Lower the music bed while true (a running stirring timer). */
  onDuck?: (on: boolean) => void;
  /** The manual's seasonPicker options (read by the seed-rate calculator and the calendar). */
  seasons?: SeasonOption[];
  /** The manual's fermentTracker ranges (they date its follow-up check). */
  fermentRanges?: FermentRange[];
}

export function ManualWidgetView({ widget, slug, lang, stepIndex = 0, muted = false, onDuck, seasons = [], fermentRanges }: WidgetProps) {
  switch (widget.type) {
    case 'equipment':     return <EquipmentWidget widget={widget} lang={lang} />;
    case 'timer':         return <TimerWidget widget={widget} slug={slug} stepIndex={stepIndex} lang={lang} muted={muted} onDuck={onDuck} />;
    case 'calculator':
      if (widget.kind === 'compost-volume') return <CompostCalculatorWidget widget={widget} slug={slug} lang={lang} />;
      if (widget.kind === 'compost-ratio') return <CompostRatioWidget widget={widget} lang={lang} />;
      if (widget.kind === 'seed-rate') return <SeedRateWidget widget={widget} slug={slug} lang={lang} seasons={seasons} />;
      if (widget.kind === 'horsetail-tea') return <HorsetailTeaWidget widget={widget} slug={slug} lang={lang} />;
      if (widget.kind === 'compost-tea') return <CompostTeaWidget widget={widget} slug={slug} lang={lang} />;
      if (widget.kind === 'plant-ferment') return <PlantFermentWidget widget={widget} slug={slug} lang={lang} />;
      if (widget.kind === 'dilution') return <DilutionWidget widget={widget} slug={slug} lang={lang} />;
      return <CalculatorWidget widget={widget} lang={lang} />;
    case 'fermentTracker': return <FermentTrackerWidget widget={widget} slug={slug} lang={lang} />;
    case 'seasonPicker': return <SeasonPickerWidget widget={widget} slug={slug} lang={lang} />;
    case 'timingCheck':
      // Hours only: no day rule, so no verdict and no windows
      if (widget.sunriseHours) return <MorningHoursWidget slug={slug} lang={lang} />;
      return activityNeedsCrop(widget.activity) && !widget.element
        ? <CropTimingCheck slug={slug} lang={lang} />
        : <TimingCheckWidget slug={slug} lang={lang} element={widget.element} />;
    case 'addToCalendar':
      if (widget.element) return <SeasonCalendarWidget widget={widget} slug={slug} lang={lang} seasons={seasons} />;
      if (widget.cropActivity) return <CropCalendarWidget widget={widget} slug={slug} lang={lang} />;
      // Several tasks from one start date: the list first, no day check
      if (widget.tasks) {
        return <TreatmentPlanWidget widget={{ type: 'treatmentPlan', tasks: widget.tasks }} slug={slug} lang={lang} heading={{ he: 'ליומן', en: 'To the calendar' }} />;
      }
      // A task with no day check and no prep: just the date, offsetDays ahead
      if (widget.task && !widget.task.activityCode && !widget.prepCode) return <AnyDayTaskWidget task={widget.task} slug={slug} lang={lang} fermentRanges={fermentRanges} />;
      return <AddToCalendarWidget widget={widget} slug={slug} lang={lang} />;
    case 'cropPicker':    return <CropPickerWidget widget={widget} slug={slug} lang={lang} />;
    case 'soilTest':      return <SoilTestWidget widget={widget} slug={slug} lang={lang} />;
    case 'compostDiagnose': return <CompostDiagnoseWidget widget={widget} slug={slug} lang={lang} />;
    case 'prepPlacement': return <PrepPlacementWidget widget={widget} lang={lang} />;
    case 'manualLink':    return <ManualLinkView widget={widget} slug={slug} stepIndex={stepIndex} lang={lang} />;
    case 'articleLink':   return <ArticleLinkView widget={widget} lang={lang} />;
    case 'pestRecipe':    return <PestRecipeWidget widget={widget} slug={slug} lang={lang} />;
    case 'treatmentPlan': return <TreatmentPlanWidget widget={widget} slug={slug} lang={lang} />;
    default:              return null;
  }
}

// ── Equipment (display only) ─────────────────────────────────────────────────

function EquipmentWidget({ widget, lang }: { widget: ManualEquipmentWidget; lang: Lang }) {
  return (
    <div className="mp-widget">
      <h4>{lang === 'he' ? 'מה צריך' : 'What you need'}</h4>
      <ul className="mp-equipment">
        {widget.items.map((item, i) => (
          <li key={i}>
            <span className="mp-equipment-icon" aria-hidden>{item.icon}</span>
            <span>{item.text[lang]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Timer (stirring) ─────────────────────────────────────────────────────────

type WakeLockSentinelLike = { release: () => Promise<void> };

function audioContext(): AudioContext | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Ctx ? new Ctx() : null;
  } catch {
    return null;
  }
}

/** The end-of-hour chime: three rising notes. */
function playChime() {
  const ctx = audioContext();
  if (!ctx) return;
  try {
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

/** The direction-change cue: one soft bell note. */
function playSoftChime() {
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.1, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 1.2);
    setTimeout(() => { void ctx.close(); }, 1600);
  } catch {
    // no audio
  }
}

function usePrefersReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return reduced;
}

const RING_SIZE = 240;
const RING_C = RING_SIZE / 2;
const RING_R = 104;
const RING_LEN = 2 * Math.PI * RING_R;
/** One lap per 2 seconds. */
const FLOW_DEG_PER_SEC = 180;
/** How fast the flow eases towards its target speed (1/s); ~1 s to reverse. */
const FLOW_EASE = 3.2;
const ARROW_COUNT = 3;

/**
 * The direction ring: a track, a thin elapsed-time arc, and arrowheads that
 * travel around it in the stirring direction. Screen coordinates, so it is
 * never mirrored by dir="rtl": clockwise is always clockwise.
 */
function DirectionRing({ clockwise, running, progress, reducedMotion, flow = true, children }: {
  clockwise: boolean;
  running: boolean;
  /** Show the travelling arrows (stirring). Off for a plain countdown (steeping). */
  flow?: boolean;
  /** 0..1 of the hour. */
  progress: number;
  reducedMotion: boolean;
  children: React.ReactNode;
}) {
  const groupRef = useRef<SVGGElement | null>(null);
  const angle = useRef(0);
  const speed = useRef(0);
  const animate = running && !reducedMotion;
  const target = animate ? (clockwise ? FLOW_DEG_PER_SEC : -FLOW_DEG_PER_SEC) : 0;
  const targetRef = useRef(target);
  targetRef.current = target;

  useEffect(() => {
    if (reducedMotion) { speed.current = 0; return; }
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // Ease the speed towards the target: on a flip it slows to a stop and
      // builds up the other way; on pause it glides to rest.
      speed.current += (targetRef.current - speed.current) * Math.min(1, FLOW_EASE * dt);
      angle.current = (angle.current + speed.current * dt) % 360;
      groupRef.current?.setAttribute('transform', `rotate(${angle.current.toFixed(2)} ${RING_C} ${RING_C})`);
      if (targetRef.current !== 0 || Math.abs(speed.current) > 0.5) raf = requestAnimationFrame(tick);
      else speed.current = 0;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate, clockwise, reducedMotion]);

  // An arrowhead at the top of the ring, pointing along the flow
  const tip = clockwise ? 9 : -9;
  const arrow = `M ${RING_C - tip} ${RING_C - RING_R - 8} L ${RING_C + tip} ${RING_C - RING_R} L ${RING_C - tip} ${RING_C - RING_R + 8}`;

  return (
    <div className={`mp-ring ${running ? 'is-running' : 'is-paused'}`} dir="ltr">
      <svg viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`} aria-hidden>
        <circle className="mp-ring-track" cx={RING_C} cy={RING_C} r={RING_R} />
        <circle
          className="mp-ring-progress"
          cx={RING_C}
          cy={RING_C}
          r={RING_R}
          strokeDasharray={`${(RING_LEN * Math.max(0, Math.min(1, progress))).toFixed(2)} ${RING_LEN.toFixed(2)}`}
          transform={`rotate(-90 ${RING_C} ${RING_C})`}
        />
        <g ref={groupRef} className="mp-ring-flow" transform={`rotate(${angle.current.toFixed(2)} ${RING_C} ${RING_C})`}>
          {Array.from({ length: !flow ? 0 : reducedMotion || !running ? 1 : ARROW_COUNT }, (_, i) => (
            <path key={i} d={arrow} transform={`rotate(${(360 / ARROW_COUNT) * i} ${RING_C} ${RING_C})`} />
          ))}
        </g>
      </svg>
      <div className="mp-ring-center">{children}</div>
    </div>
  );
}

/** A countdown that ran out while the page was closed chimes only if it ended this recently. */
const LATE_CHIME_MS = 60_000;

function TimerWidget({ widget, slug, stepIndex, lang, muted, onDuck }: {
  widget: ManualTimerWidget; slug: string; stepIndex: number; lang: Lang; muted: boolean; onDuck?: (on: boolean) => void;
}) {
  const total = widget.durationSec;
  // Persistent: the start time survives leaving the step or closing the page.
  // elapsed: seconds, while paused; startedAt: ms, while running
  const [{ elapsed, startedAt, finished }, setRun] = useSavedRun(slug, `timer.${stepIndex}`, !!widget.persistent);
  const [now, setNow] = useState(Date.now());
  const wakeLock = useRef<WakeLockSentinelLike | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  const running = startedAt !== null;
  const spent = Math.min(total, elapsed + (running ? (now - startedAt) / 1000 : 0));
  const remaining = total - spent;
  const every = widget.alternateEverySec ?? 0;
  // A day-long brew: nobody watches it, so the screen may sleep
  const long = isLongTimer(total);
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
    if (!running || long) { releaseWakeLock(); return; }
    void requestWakeLock();
    const onVis = () => {
      if (document.visibilityState === 'visible') { wakeLock.current = null; void requestWakeLock(); }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [running, long, requestWakeLock, releaseWakeLock]);

  useEffect(() => () => releaseWakeLock(), [releaseWakeLock]);

  useEffect(() => {
    if (running && remaining <= 0) {
      const endedAt = startedAt + (total - elapsed) * 1000;
      setRun({ elapsed: total, startedAt: null, finished: true });
      if (!mutedRef.current && Date.now() - endedAt < LATE_CHIME_MS) playChime();
    }
  }, [running, remaining, total, startedAt, elapsed, setRun]);

  // While a stirring timer runs, the music bed steps back so the direction
  // chime stays clear
  const ducking = running && every > 0;
  useEffect(() => {
    if (!ducking || !onDuck) return;
    onDuck(true);
    return () => onDuck(false);
  }, [ducking, onDuck]);

  // On a direction flip while running: pulse the label once, a soft chime and
  // a short vibration (both silenced by the mute toggle).
  const [flipKey, setFlipKey] = useState(0);
  const lastPhase = useRef(phase);
  useEffect(() => {
    if (phase === lastPhase.current) return;
    const forward = phase > lastPhase.current;
    lastPhase.current = phase;
    if (!forward || !running || spent >= total) return; // reset / finished: no cue
    setFlipKey(k => k + 1);
    if (!mutedRef.current) {
      playSoftChime();
      try { navigator.vibrate?.(150); } catch { /* unsupported */ }
    }
  }, [phase, running, spent, total]);

  const start = () => { const at = Date.now(); setNow(at); setRun({ elapsed, startedAt: at, finished: false }); };
  const pause = () => setRun({ elapsed: spent, startedAt: null, finished });
  const reset = () => { setRun(IDLE_RUN); lastPhase.current = 0; };

  const labels = widget.labels ?? {
    clockwise: { he: 'עם כיוון השעון', en: 'Clockwise' },
    counterClockwise: { he: 'נגד כיוון השעון', en: 'Counter-clockwise' },
  };
  const nextFlip = every > 0 ? every - (spent % every) : 0;

  return (
    <div className="mp-widget mp-timer">
      <h4>{widget.label?.[lang] ?? (lang === 'he' ? 'טיימר ערבוב' : 'Stirring timer')}</h4>
      <DirectionRing clockwise={clockwise} running={running} progress={spent / total} reducedMotion={reducedMotion} flow={every > 0}>
        <div className={`mp-timer-clock ${long ? 'is-long' : ''}`} aria-live="off">{formatTimerClock(remaining)}</div>
        {every > 0 && running && <div className="mp-muted">{lang === 'he' ? 'החלפת כיוון בעוד' : 'Switch in'} {formatTimerClock(nextFlip)}</div>}
      </DirectionRing>
      {long && !finished && (
        <p className="mp-muted">{lang === 'he' ? 'זמן שנשאר' : 'Time left'}: {describeDuration(remaining)[lang]}</p>
      )}
      {every > 0 && !finished && (
        <div key={flipKey} className={`mp-timer-dir ${flipKey > 0 ? 'is-flip' : ''}`} aria-live="polite">
          <svg width="20" height="20" viewBox="0 0 24 24" style={{ transform: clockwise ? 'none' : 'scaleX(-1)' }} aria-hidden>
            <path d="M12 4a8 8 0 1 1-7.4 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M3 4.5 4.6 9.2 9.3 7.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {clockwise ? labels.clockwise[lang] : labels.counterClockwise[lang]}
        </div>
      )}
      {finished && (
        <p className="mp-success">
          {widget.doneText?.[lang] ?? (lang === 'he' ? 'שעה שלמה! הפרפרט מוכן ליישום ✦' : 'A full hour! The prep is ready to apply ✦')}
        </p>
      )}
      {widget.persistent && running && (
        <p className="mp-note">{lang === 'he' ? 'הטיימר ממשיך לרוץ גם אם תסגרו את הדף.' : 'The timer keeps running even if you close the page.'}</p>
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
      {widget.reminder && startedAt !== null && (
        <TimerReminderButton slug={slug} lang={lang} reminder={widget.reminder} endsAt={startedAt + (total - elapsed) * 1000} />
      )}
    </div>
  );
}

// ── Calculator ───────────────────────────────────────────────────────────────

function fmtAmount(n: number, lang: Lang, decimals = n < 10 ? 1 : 0): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: decimals });
}

function CalculatorWidget({ widget, lang }: { widget: ManualCalculatorWidget; lang: Lang }) {
  const p = widget.params;
  const [area, setArea] = useState<string>(String(p.defaultAreaM2));
  const info = PREP_DOSE_INFO[widget.kind];
  const dose = computePrepDose(Number(area), p);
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
          <strong>{fmtAmount(dose.grams, lang, info.gramDecimals)}</strong>
          <span>{he ? `גרם ${info.name.he}` : `grams of ${info.name.en}`}</span>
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
            ? `זו המנה המינימלית — מספיקה לעד ${fmtAmount(dose.minimumBatchCoversM2, lang)} מ"ר. מיישמים את כל הכמות.`
            : `This is the minimum batch — enough for up to ${fmtAmount(dose.minimumBatchCoversM2, lang)} m². Apply all of it.`}
        </p>
      )}
      {dose.isMinimumBatch && widget.minimumBatchNote && <p className="mp-note">{widget.minimumBatchNote[lang]}</p>}
      <p className="mp-note">{info.stirNote[lang]}</p>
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

// ── Timing ───────────────────────────────────────────────────────────────────

/** Today's application hours: afternoon (recommended) and morning (also possible), or the morning alone. */
function DayHours({ hours, lang, withHint }: { hours: PrepDayHours; lang: Lang; withHint?: boolean }) {
  const he = lang === 'he';
  return (
    <div className="mp-hours">
      {hours.afternoon && (
        <div className="mp-hours-row is-best">
          <span>{he ? 'אחר הצהריים' : 'Afternoon'} <bdi>{hours.afternoon.start}–{hours.afternoon.end}</bdi></span>
          <span className="mp-star">{he ? 'מומלץ' : 'recommended'}</span>
        </div>
      )}
      <div className={`mp-hours-row ${hours.afternoon ? '' : 'is-best'}`}>
        <span>{he ? 'בוקר' : 'Morning'} <bdi>{hours.morning.start}–{hours.morning.end}</bdi></span>
        {hours.afternoon
          ? <span className="mp-muted">{he ? 'אפשרי גם' : 'also possible'}</span>
          : <span className="mp-star">{he ? 'מומלץ' : 'recommended'}</span>}
      </div>
      {withHint && <p className="mp-note">{describePrepStirHint(hours)[lang]}</p>}
    </div>
  );
}

/** A timing check for the crop chosen with cropPicker (transplanting). */
function CropTimingCheck({ slug, lang }: { slug: string; lang: Lang }) {
  const [{ crop }] = useCropChoice(slug);
  if (crop) return <TimingCheckWidget key={crop.id} slug={slug} lang={lang} crop={crop} />;
  return (
    <div className="mp-widget">
      <h4>{lang === 'he' ? 'מתי אצלכם?' : 'When, where you are?'}</h4>
      <ChupchuSays>{lang === 'he' ? 'בחרו גידול, ואבדוק לו את הימים.' : 'Pick a crop and I will check the days for it.'}</ChupchuSays>
    </div>
  );
}

function TimingCheckWidget({ slug, lang, crop, element: fixed }: { slug: string; lang: Lang; crop?: Crop; element?: DayType }) {
  const { data, error, loading, signedIn } = useManualTiming(slug, 'check', crop?.id);
  // The day type the windows are recommended by: the crop's, or the manual's own
  const element = crop?.element ?? fixed;
  return (
    <div className="mp-widget">
      <h4>{lang === 'he' ? 'מתי אצלכם?' : 'When, where you are?'}{crop && ` · ${crop.name[lang]}`}</h4>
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
          {data.today.afternoon && (
            <>
              <h4>{lang === 'he' ? 'השעות היום' : "Today's hours"}</h4>
              <div className="mp-hours">
                <div className="mp-hours-row is-best"><span>{describeAfternoonWindow(data.today.afternoon)[lang]}</span></div>
              </div>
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
                      {w.calendarRecommended && (
                        <span className="mp-star">
                          ★ {data.prepCode && data.prepCode !== 'CPP'
                            ? (lang === 'he' ? 'מומלץ בלוח' : 'calendar pick')
                            : element || data.prepCode
                              ? (lang === 'he' ? 'מומלץ' : 'recommended')
                              : (lang === 'he' ? 'יום שורש' : 'root day')}
                        </span>
                      )}
                    </div>
                    {w.hours && <div className="mp-window-hours">{describePrepDayHours(w.hours)[lang]}</div>}
                    {w.afternoon && <div className="mp-window-hours">{describeAfternoonWindow(w.afternoon)[lang]}</div>}
                    {(element || data.prepCode === 'CPP') && w.recommendedDates.length > 0 && (
                      <div className="mp-window-hours">
                        {ELEMENT_DAY_LABELS[element ?? 'root'][lang]}: {w.recommendedDates.map(d => fmtDate(d, lang)).join(', ')}
                      </div>
                    )}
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

/** "BD500" → "500" for short labels ("יום טוב ל-500"). */
function shortPrep(code: string): string {
  return code.startsWith('BD') ? code.slice(2) : code;
}

/** "A good day for …" on the live day badge. */
function goodDayLabel(data: { activity: ManualTimingResponse['activity']; prepCode: string | null } | undefined, lang: Lang): string {
  if (!data || data.prepCode) {
    if (data?.prepCode === 'CPP') return lang === 'he' ? `יום טוב ל${PREP_LABELS.CPP.he}` : `A good day for ${PREP_LABELS.CPP.en}`;
    const prep = shortPrep(data?.prepCode ?? 'BD500');
    return lang === 'he' ? `יום טוב ל-${prep}` : `A good ${prep} day`;
  }
  const label = MANUAL_ACTIVITY_LABELS[data.activity];
  return lang === 'he' ? `יום טוב ל${label.he}` : `A good day for ${label.en}`;
}

/** Live check of the picked date: GET /day, latest request wins. */
function useDayCheck(slug: string, date: string, token: string | undefined, gardenId: string | null | undefined, crop?: string) {
  const [state, setState] = useState<{ data?: ManualDayResponse; loading: boolean }>({ loading: false });
  const seq = useRef(0);
  useEffect(() => {
    if (!token || !date) { setState({ loading: false }); return; }
    const id = ++seq.current;
    setState(s => ({ data: s.data?.date === date ? s.data : undefined, loading: true }));
    // (a new crop remounts the widget, so a kept answer is always for this crop)
    const timer = window.setTimeout(() => {
      manualsApi.day(slug, date, token, gardenId, crop)
        .then(data => { if (id === seq.current) setState({ data, loading: false }); })
        .catch(() => { if (id === seq.current) setState({ loading: false }); });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [slug, date, token, gardenId, crop]);
  return state;
}

/** The crop-dependent calendar widget: uses the crop chosen with cropPicker. */
function CropCalendarWidget({ widget, slug, lang }: { widget: ManualAddToCalendarWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const [choice] = useCropChoice(slug);
  // Chosen here (nothing was picked earlier): keep the picker on screen so its windows can be tapped
  const [pickHere] = useState(() => !choice.crop);
  return (
    <>
      {pickHere && <CropPickerWidget widget={{ type: 'cropPicker', mode: widget.cropActivity === 'TRANSPLANT' ? 'transplant' : 'pick' }} slug={slug} lang={lang} />}
      {choice.crop
        ? <AddToCalendarWidget key={`${choice.crop.id}:${choice.date ?? ''}`} widget={widget} slug={slug} lang={lang} crop={choice.crop} chosenDate={choice.date} />
        : (
          <div className="mp-widget">
            <h4>{he ? 'ליומן' : 'To the calendar'}</h4>
            <ChupchuSays>{he ? 'בחרו גידול, ואוסיף אותו ליומן.' : 'Pick a crop and I will add it to the calendar.'}</ChupchuSays>
          </div>
        )}
    </>
  );
}

/** Tasks day-checked for the manual's own day type, dated by the chosen season. */
function SeasonCalendarWidget({ widget, slug, lang, seasons }: { widget: ManualAddToCalendarWidget; slug: string; lang: Lang; seasons: SeasonOption[] }) {
  const { option } = useSeasonChoice(slug, seasons);
  return <AddToCalendarWidget key={option?.id ?? ''} widget={widget} slug={slug} lang={lang} season={option} />;
}

function AddToCalendarWidget({ widget, slug, lang, crop, season, chosenDate }: {
  widget: ManualAddToCalendarWidget; slug: string; lang: Lang;
  /** Crop tasks (cropActivity). */
  crop?: Crop;
  /** Season tasks (a fixed day type + seasonPicker). */
  season?: SeasonOption;
  /** A day the gardener tapped in cropPicker. */
  chosenDate?: string;
}) {
  const he = lang === 'he';
  const template = widget.task ?? null;
  // Several tasks from the checked start date: a crop's, or a season's
  const cropTasks = !widget.tasks ? null
    : crop ? resolveCropTasks(widget.tasks, crop)
    : widget.element ? resolveSeasonTasks(widget.tasks, season)
    : null;
  const timing = useManualTiming(slug, 'calendar', crop?.id);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState<ManualScheduleConflict | null>(null);
  const [notGood, setNotGood] = useState<(ManualScheduleNotGoodDay & { date: string }) | null>(null);
  const [saved, setSaved] = useState<{ date: string; warning: LocalizedText | null } | null>(null);
  const [failed, setFailed] = useState(false);
  const dayCheck = useDayCheck(slug, date, timing.token, timing.gardenId, crop?.id);

  // Default: a task template's suggested date (first good day after its offset);
  // a prep: the next window that passes the cooldown rules; else today
  useEffect(() => {
    if (date || !timing.data) return;
    const chosen = chosenDate && chosenDate >= timing.data.today.date ? chosenDate : null;
    setDate(chosen ?? timing.data.suggestedDate ?? timing.data.windows[0]?.start ?? timing.data.today.date);
  }, [timing.data, date, chosenDate]);

  const submit = async (when: string, force = false) => {
    if (!timing.token || !when) return;
    setBusy(true); setConflict(null); setNotGood(null); setFailed(false);
    try {
      const res = await manualsApi.schedule(slug, { gardenId: timing.gardenId, date: when, lang, force, crop: crop?.id, season: season?.id }, timing.token);
      if (res.saved) {
        setSaved({ date: res.task.date, warning: res.warning });
        timing.reload();
      } else {
        setNotGood({ ...res, date: when });
      }
    } catch (err) {
      const c = asScheduleConflict(err);
      if (c) setConflict(c); else setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const pick = (d: string) => { setDate(d); setConflict(null); setNotGood(null); };
  const day = dayCheck.data?.date === date ? dayCheck.data : undefined;
  const firstProblem = day?.reasons.find(r => !r.he.endsWith('✓'));

  return (
    <div className="mp-widget">
      <h4>
        {template || cropTasks
          ? `${he ? 'ליומן' : 'To the calendar'}: ${(template ?? cropTasks![0]).title[lang]}`
          : (he ? 'הפעם הבאה ביומן' : 'Next time, in the calendar')}
      </h4>
      {cropTasks && (
        <ul className="mp-reasons">
          {buildTreatmentPlan(cropTasks, date || localTodayIso()).map(e => (
            <li key={e.template.title.he}>{e.template.title[lang]}{date && <span className="mp-muted"> · {fmtDate(e.date, lang)}</span>}</li>
          ))}
        </ul>
      )}
      {season && (
        <p className="mp-note">
          {he
            ? `לפי התערובת "${season.label.he}": בדיקת הפריחה בעוד ${season.daysToFlowering.min} ימים מהזריעה.`
            : `For the ${season.label.en} mix: the flowering check is ${season.daysToFlowering.min} days after sowing.`}
        </p>
      )}
      {widget.cropActivity === 'SOWING' && crop && timing.data && date && !isCropInSeason(crop, date, timing.data.hemisphere) && (
        <p className="mp-note">{he ? 'שימו לב: התאריך מחוץ לחודשי הזריעה המקובלים של הגידול.' : "Note: this date is outside the crop's usual sowing months."}</p>
      )}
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
              onChange={e => pick(e.target.value)}
            />
            <button className="mp-btn" disabled={busy || !date} onClick={() => submit(date)}>
              {busy ? '…' : (he ? 'הוסיפו ליומן' : 'Add to calendar')}
            </button>
          </div>
          {date && (
            <div className={`mp-day-badge ${day ? (day.good ? 'is-good' : 'is-bad') : 'is-loading'}`} aria-live="polite">
              {!day
                ? (he ? 'בודק את היום…' : 'Checking the day…')
                : day.good
                  ? <>✓ {goodDayLabel(day, lang)}</>
                  : <>⏳ {he ? 'יום פחות מתאים' : 'Not an ideal day'}{firstProblem && <span> · {firstProblem[lang]}</span>}</>}
              {day?.good && day.hours && <div className="mp-day-hours">{describePrepDayHours(day.hours)[lang]}</div>}
              {day?.good && day.afternoon && <div className="mp-day-hours">{describeAfternoonWindow(day.afternoon)[lang]}</div>}
            </div>
          )}
          {notGood && (
            <ChupchuSays>
              <div>{notGood.warning[lang]}</div>
              {notGood.reasons.length > 0 && (
                <ul className="mp-reasons" style={{ marginTop: 6 }}>
                  {notGood.reasons.map((r, i) => <li key={i}>{r[lang]}</li>)}
                </ul>
              )}
              {notGood.suggestedDates.length > 0 && (
                <>
                  <div>{he ? 'ימים טובים קרובים:' : 'Good days nearby:'}</div>
                  <div className="mp-row" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                    {notGood.suggestedDates.map(d => (
                      <button key={d} className="mp-btn" disabled={busy} onClick={() => { setDate(d); void submit(d); }}>
                        {fmtDate(d, lang)}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className="mp-row" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                <button className="mp-btn is-ghost" disabled={busy} onClick={() => submit(notGood.date, true)}>
                  {he ? 'הוסיפו בכל זאת' : 'Add anyway'}
                </button>
              </div>
            </ChupchuSays>
          )}
          {conflict && (
            <ChupchuSays>
              <div>{conflict.reason[lang]}</div>
              {conflict.earliestAllowedDate && (
                <div style={{ marginTop: 8 }}>
                  {he ? 'התאריך הכי מוקדם שאפשר: ' : 'The earliest date that works: '}
                  <strong>{fmtDate(conflict.earliestAllowedDate, lang)}</strong>
                  <div className="mp-row" style={{ justifyContent: 'flex-start', marginTop: 8 }}>
                    <button
                      className="mp-btn"
                      disabled={busy}
                      onClick={() => { setDate(conflict.earliestAllowedDate!); void submit(conflict.earliestAllowedDate!); }}
                    >
                      {he ? `קבעו ל-${fmtDate(conflict.earliestAllowedDate, lang, false)}` : `Book ${fmtDate(conflict.earliestAllowedDate, lang, false)}`}
                    </button>
                  </div>
                </div>
              )}
            </ChupchuSays>
          )}
          {failed && <p className="mp-muted">{he ? 'משהו השתבש. נסו שוב.' : 'Something went wrong. Please try again.'}</p>}
        </>
      )}
      {saved && (
        <>
          <p className="mp-success">
            {cropTasks
              ? (he ? `נוספו ${cropTasks.length} משימות ליומן, החל מ-${fmtDate(saved.date, lang)} ✓` : `${cropTasks.length} tasks added, starting ${fmtDate(saved.date, lang)} ✓`)
              : (he ? `נוסף ליומן ל-${fmtDate(saved.date, lang)} ✓` : `Added for ${fmtDate(saved.date, lang)} ✓`)}
            {' '}<Link className="mp-link" to="/calendar">{he ? 'ליומן' : 'Open calendar'}</Link>
          </p>
          {saved.warning && <p className="mp-note">{saved.warning[lang]}</p>}
        </>
      )}
    </div>
  );
}
