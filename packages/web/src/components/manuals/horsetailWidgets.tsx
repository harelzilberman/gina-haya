import { useEffect, useState } from 'react';
import type { ManualHorsetailTeaCalculatorWidget, ManualMorningResponse } from '@gina-haya/shared';
import { computeHorsetailTea, describeMorningWindow } from '@gina-haya/shared';
import { manualsApi } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';
import { useManualState } from './manualState';
import { SignInPrompt, TimingError } from './manualUi';
import { fmtDate } from './manualFormat';

type Lang = 'he' | 'en';

function fmt(n: number, lang: Lang): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: 1 });
}

// ── Water → dried horsetail ─────────────────────────────────────────────────

export function HorsetailTeaWidget({ widget, slug, lang }: { widget: ManualHorsetailTeaCalculatorWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const [stored, store] = useManualState<string>(slug, 'horsetailTea.liters', String(p.defaultWaterLiters));
  const [liters, setLiters] = useState(stored);
  const out = computeHorsetailTea(Number(liters), p);
  return (
    <div className="mp-widget">
      <h4>{he ? 'כמה שבטבט?' : 'How much horsetail?'}</h4>
      <div className="mp-calc-row">
        <label htmlFor="mp-horsetail-liters">{he ? 'מים בסיר (ליטר)' : 'Water in the pot (L)'}</label>
        <input
          id="mp-horsetail-liters"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.5}
          value={liters}
          onChange={e => { setLiters(e.target.value); store(e.target.value); }}
        />
      </div>
      <div className="mp-calc-out" aria-live="polite">
        <div>
          <strong>{fmt(out.horsetailGrams, lang)}</strong>
          <span>{he ? 'גרם שבטבט מיובש' : 'grams of dried horsetail'}</span>
        </div>
      </div>
      <p className="mp-note">
        {he ? `כ-${p.gramsPerLiter} גרם שבטבט מיובש לכל ליטר מים.` : `About ${p.gramsPerLiter} g of dried horsetail per liter of water.`}
      </p>
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}

// ── Morning hours, with no day rule ─────────────────────────────────────────

export function MorningHoursWidget({ slug, lang }: { slug: string; lang: Lang }) {
  const he = lang === 'he';
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  const [state, setState] = useState<{ data?: ManualMorningResponse; error?: string }>({});

  useEffect(() => {
    setState({});
    if (!token) return;
    let live = true;
    manualsApi.morning(slug, token, gardenId)
      .then(data => { if (live) setState({ data }); })
      .catch((err: { errorCode?: string }) => { if (live) setState({ error: err?.errorCode ?? 'error' }); });
    return () => { live = false; };
  }, [slug, token, gardenId]);

  const { data, error } = state;
  const found = data?.days.some(d => d.window);
  return (
    <div className="mp-widget">
      <h4>{he ? 'מתי אצלכם?' : 'When, where you are?'}</h4>
      <p className="mp-note">{he ? 'מרססים בשעות הבוקר. בחירת היום לא תלויה בלוח.' : 'Spray in the morning hours. The choice of day does not depend on the calendar.'}</p>
      {!token && <SignInPrompt lang={lang} />}
      {token && !data && !error && <p className="mp-muted">{he ? 'בודק את שעות הזריחה…' : 'Checking sunrise times…'}</p>}
      {token && error && <TimingError code={error} lang={lang} />}
      {data && !found && <p className="mp-muted">{he ? 'אין שעות זריחה למיקום של הגינה.' : 'No sunrise times for the garden location.'}</p>}
      {data && found && (
        <>
          <div className="mp-hours">
            {data.days.map((d, i) => d.window && (
              <div key={d.date} className="mp-hours-row is-best">
                <span>
                  {i === 0 ? (he ? 'היום' : 'Today') : (he ? 'מחר' : 'Tomorrow')} · {fmtDate(d.date, lang)} · <bdi>{describeMorningWindow(d.window)[lang]}</bdi>
                </span>
              </div>
            ))}
          </div>
          {data.locationName && <p className="mp-note">{data.locationName}</p>}
        </>
      )}
    </div>
  );
}
