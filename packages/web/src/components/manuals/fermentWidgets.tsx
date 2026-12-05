import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  FermentCheckBooking,
  ManualDilutionCalculatorWidget,
  ManualFermentTrackerWidget,
  ManualPlantFermentCalculatorWidget,
} from '@gina-haya/shared';
import {
  IDLE_RUN, bookedFermentCheck, computeDilution, computePlantFerment, fermentProgress, fermentRangesFor, fermentWindow,
  fmtRange, seasonOnDate, startRun,
} from '@gina-haya/shared';
import { manualsApi } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';
import { FERMENT_CHECK_KEY, useManualState } from './manualState';
import { useFermentRun } from './savedRun';
import { SaveError } from './reminderWidgets';
import { SignInPrompt } from './manualUi';
import { fmtDate, localIsoOf, localTodayIso } from './manualFormat';

type Lang = 'he' | 'en';

function fmt(n: number, lang: Lang, decimals = 1): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: decimals });
}

/** Today's date, refreshed while the page stays open past midnight. */
function useToday(): string {
  const [today, setToday] = useState(localTodayIso);
  useEffect(() => {
    const id = window.setInterval(() => setToday(localTodayIso()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  return today;
}

// ── Ferment tracker: start → day N, the ready range, stir today ─────────────

export function FermentTrackerWidget({ widget, slug, lang }: { widget: ManualFermentTrackerWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const [{ startedAt }, setRun] = useFermentRun(slug);
  const today = useToday();
  const garden = useGardenSwitcherStore(s => s.gardens.find(g => g.id === s.activeGardenId));
  const start = startedAt === null ? null : localIsoOf(startedAt);
  // The season on the start date, so the range doesn't move when the season turns
  const ranges = fermentRangesFor(widget.ranges, seasonOnDate(garden?.latitude, start ?? today));
  const progress = start ? fermentProgress(start, today, fermentWindow(ranges)) : null;

  return (
    <div className="mp-widget">
      <h4>{he ? 'מעקב תסיסה' : 'Ferment tracker'}</h4>
      {progress && (
        <div className="mp-result" aria-live="polite">
          <div className="mp-result-title">{he ? `יום ${progress.day}` : `Day ${progress.day}`}</div>
          {progress.phase !== 'past' && <p><strong>{widget.dailyLine[lang]}</strong></p>}
          {progress.phase === 'ready' && <p>{widget.readyText[lang]}</p>}
          {progress.phase === 'past' && <p>{widget.pastText[lang]}</p>}
          <p className="mp-fine">
            {he
              ? `התחלתם ב-${fmtDate(start!, lang)}. צפוי להיות מוכן בין ${fmtDate(progress.readyFrom, lang)} ל-${fmtDate(progress.readyTo, lang)}.`
              : `Started ${fmtDate(start!, lang)}. Expected to be ready between ${fmtDate(progress.readyFrom, lang)} and ${fmtDate(progress.readyTo, lang)}.`}
          </p>
        </div>
      )}
      <ul className="mp-reasons">
        {ranges.map(r => (
          <li key={r.id}>{r.label[lang]}: {fmtRange({ min: r.minDays, max: r.maxDays })} {he ? 'ימים' : 'days'}</li>
        ))}
      </ul>
      {ranges.length === 1 && <p className="mp-note">{he ? 'נבחר לפי העונה בגינה שלכם.' : "Chosen by your garden's season."}</p>}
      {start === null ? (
        <div className="mp-row" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="mp-btn" onClick={() => setRun(startRun(Date.now()))}>{widget.startButton[lang]}</button>
        </div>
      ) : (
        <>
          {/* once the ready range is over there is nothing left to book */}
          {progress?.phase !== 'past' && <FermentCheckButton widget={widget} slug={slug} lang={lang} startDate={start} />}
          <div className="mp-row" style={{ justifyContent: 'flex-start', marginTop: 10 }}>
            <button type="button" className="mp-btn is-ghost" onClick={() => setRun(IDLE_RUN)}>{he ? 'איפוס' : 'Reset'}</button>
          </div>
        </>
      )}
    </div>
  );
}

function FermentCheckButton({ widget, slug, lang, startDate }: {
  widget: ManualFermentTrackerWidget; slug: string; lang: Lang; startDate: string;
}) {
  const he = lang === 'he';
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  // One check per ferment, shared with the done step's task
  const [booking, setBooked] = useManualState<FermentCheckBooking | null>(slug, FERMENT_CHECK_KEY, null);
  const booked = bookedFermentCheck(booking, startDate, localTodayIso());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const submit = async () => {
    if (!token) return;
    setBusy(true); setFailed(null);
    try {
      const res = await manualsApi.fermentCheck(slug, { gardenId, startDate, lang }, token);
      setBooked({ startDate, date: res.task.date });
    } catch (err) {
      setFailed((err as { errorCode?: string })?.errorCode ?? 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!token) return <SignInPrompt lang={lang} />;
  if (booked) {
    return (
      <p className="mp-success">
        {he ? `נוסף ליומן ל-${fmtDate(booked.date, lang)} ✓` : `Added for ${fmtDate(booked.date, lang)} ✓`}
        {' '}<Link className="mp-link" to="/calendar">{he ? 'ליומן' : 'Open calendar'}</Link>
      </p>
    );
  }
  return (
    <>
      <div className="mp-row" style={{ justifyContent: 'flex-start' }}>
        <button type="button" className="mp-btn" disabled={busy} onClick={submit}>{busy ? '…' : widget.check.button[lang]}</button>
      </div>
      {failed && <SaveError code={failed} lang={lang} />}
    </>
  );
}

// ── Plants → water to ferment them in ───────────────────────────────────────

export function PlantFermentWidget({ widget, slug, lang }: { widget: ManualPlantFermentCalculatorWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const [stored, store] = useManualState<string>(slug, 'plantFerment.kg', String(p.defaultPlantsKg));
  const [kg, setKg] = useState(stored);
  const out = computePlantFerment(Number(kg), p);
  return (
    <div className="mp-widget">
      <h4>{he ? 'כמה מים?' : 'How much water?'}</h4>
      <div className="mp-calc-row">
        <label htmlFor="mp-ferment-kg">{he ? 'צמחים טריים (ק"ג)' : 'Fresh plants (kg)'}</label>
        <input
          id="mp-ferment-kg"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.1}
          value={kg}
          onChange={e => { setKg(e.target.value); store(e.target.value); }}
        />
      </div>
      <div className="mp-calc-out" aria-live="polite">
        <div>
          <strong>{fmt(out.waterLiters, lang)}</strong>
          <span>{he ? 'ליטר מים' : 'liters of water'}</span>
        </div>
      </div>
      <p className="mp-note">{he ? `${p.litersPerKg} ליטר מים לכל קילו צמחים.` : `${p.litersPerKg} L of water per kg of plants.`}</p>
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}

// ── Dilution: a ratio and a finished volume → concentrate + water ───────────

export function DilutionWidget({ widget, slug, lang }: { widget: ManualDilutionCalculatorWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const [optionId, setOptionId] = useManualState<string>(slug, 'dilution.option', p.options[0].id);
  const [stored, store] = useManualState<string>(slug, 'dilution.volume', String(p.defaultVolumeL));
  const [volume, setVolume] = useState(stored);
  const option = p.options.find(o => o.id === optionId) ?? p.options[0];
  const out = computeDilution(Number(volume), option, p.roundConcentrateTo);
  const name = widget.concentrateName[lang];
  return (
    <div className="mp-widget">
      <h4>{he ? 'איך מהלים?' : 'How to dilute?'}</h4>
      {p.options.length > 1 && (
        <div className="mp-row" style={{ justifyContent: 'flex-start', marginBottom: 10 }} role="group">
          {p.options.map(o => (
            <button key={o.id} type="button" className={`mp-chip ${option.id === o.id ? 'is-on' : ''}`} aria-pressed={option.id === o.id} onClick={() => setOptionId(o.id)}>
              {o.label[lang]} <bdi dir="ltr">{o.concentrateParts}:{o.waterParts}</bdi>
            </button>
          ))}
        </div>
      )}
      <div className="mp-calc-row">
        <label htmlFor="mp-dilution-volume">{he ? 'כמות מוכנה (ליטר)' : 'Finished amount (L)'}</label>
        <input
          id="mp-dilution-volume"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={0}
          step={1}
          value={volume}
          onChange={e => { setVolume(e.target.value); store(e.target.value); }}
        />
      </div>
      <div className="mp-calc-out" aria-live="polite">
        <div>
          <strong>{fmt(out.concentrateLiters, lang, 2)}</strong>
          <span>{he ? `ליטר ${name}` : `liters of ${name}`}</span>
        </div>
        <div>
          <strong>{fmt(out.waterLiters, lang, 2)}</strong>
          <span>{he ? 'ליטר מים' : 'liters of water'}</span>
        </div>
      </div>
      <p className="mp-note">
        {he
          ? `היחס לפי נפח: ${option.concentrateParts === 1 ? 'חלק אחד' : `${option.concentrateParts} חלקים`} של ${name} ל-${option.waterParts} חלקים של מים.`
          : `The ratio by volume: ${option.concentrateParts} part ${name} to ${option.waterParts} parts water.`}
      </p>
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}
