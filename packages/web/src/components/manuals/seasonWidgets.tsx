import { useState } from 'react';
import type { ManualSeasonPickerWidget, ManualSeedRateCalculatorWidget, SeasonOption } from '@gina-haya/shared';
import { computeSeedRate, fmtRange } from '@gina-haya/shared';
import { useSeasonChoice } from './seasonChoice';

type Lang = 'he' | 'en';

function mixText(option: SeasonOption, lang: Lang): string {
  return option.mix.map(m => m[lang]).join(', ');
}

// ── Season picker: two mixes, the garden's season chosen by default ─────────

export function SeasonPickerWidget({ widget, slug, lang }: { widget: ManualSeasonPickerWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const { option: chosen, isDefault, hemisphere, choose } = useSeasonChoice(slug, widget.options);
  return (
    <div className="mp-widget">
      <h4>{he ? 'איזו תערובת?' : 'Which mix?'}</h4>
      <div className="mp-row" style={{ justifyContent: 'flex-start', marginBottom: 10 }} role="group">
        {widget.options.map(o => (
          <button key={o.id} type="button" className={`mp-chip ${chosen?.id === o.id ? 'is-on' : ''}`} aria-pressed={chosen?.id === o.id} onClick={() => choose(o.id)}>
            {o.label[lang]}
          </button>
        ))}
      </div>
      {widget.options.map(o => (
        <div key={o.id} className={chosen?.id === o.id ? 'mp-result' : 'mp-muted'}>
          <div className="mp-result-title">{o.label[lang]}</div>
          <p>{mixText(o, lang)}</p>
          <p className="mp-fine">
            {he ? `תחילת פריחה בדרך כלל אחרי ${fmtRange(o.daysToFlowering)} ימים.` : `Flowering usually starts after ${fmtRange(o.daysToFlowering)} days.`}
          </p>
        </div>
      ))}
      {isDefault && (
        <p className="mp-note">
          {hemisphere === 'south'
            ? (he ? 'נבחר לפי החודש, בחצי הכדור הדרומי. אפשר לשנות.' : 'Chosen by the month, southern hemisphere. You can change it.')
            : (he ? 'נבחר לפי החודש, בחצי הכדור הצפוני. אפשר לשנות.' : 'Chosen by the month, northern hemisphere. You can change it.')}
        </p>
      )}
    </div>
  );
}

// ── Seed rate: area → grams of the chosen mix ───────────────────────────────

export function SeedRateWidget({ widget, slug, lang, seasons }: {
  widget: ManualSeedRateCalculatorWidget; slug: string; lang: Lang; seasons: SeasonOption[];
}) {
  const he = lang === 'he';
  const p = widget.params;
  const { option, choose } = useSeasonChoice(slug, seasons);
  const [area, setArea] = useState(String(p.defaultAreaM2));
  const rate = option ? p.gramsPerM2[option.id] : undefined;
  const grams = computeSeedRate(Number(area), rate);
  return (
    <div className="mp-widget">
      <h4>{he ? 'כמה זרעים צריך?' : 'How much seed?'}</h4>
      <div className="mp-row" style={{ justifyContent: 'flex-start', marginBottom: 10 }} role="group">
        {seasons.map(o => (
          <button key={o.id} type="button" className={`mp-chip ${option?.id === o.id ? 'is-on' : ''}`} aria-pressed={option?.id === o.id} onClick={() => choose(o.id)}>
            {o.label[lang]}
          </button>
        ))}
      </div>
      <div className="mp-calc-grid">
        <label htmlFor="mp-seed-area">{he ? 'שטח (מ"ר)' : 'Area (m²)'}</label>
        <input id="mp-seed-area" className="mp-input" type="number" inputMode="decimal" min={0} step={0.5} value={area} onChange={e => setArea(e.target.value)} />
      </div>
      <div className="mp-calc-out" aria-live="polite">
        <div>
          <strong>{grams.toLocaleString(he ? 'he-IL' : 'en-US')}</strong>
          <span>{he ? 'גרם תערובת זרעים' : 'grams of seed mix'}</span>
        </div>
      </div>
      {option && rate != null && (
        <p className="mp-note">
          {mixText(option, lang)} · {he ? `${rate} גרם למ"ר. מעגלים כלפי מעלה.` : `${rate} g per m². Rounded up.`}
        </p>
      )}
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}
