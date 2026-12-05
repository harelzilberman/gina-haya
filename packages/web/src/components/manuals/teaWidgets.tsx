import { useState } from 'react';
import type { ManualCompostTeaCalculatorWidget } from '@gina-haya/shared';
import { computeCompostTea } from '@gina-haya/shared';
import { useManualState } from './manualState';

type Lang = 'he' | 'en';

function fmt(n: number, lang: Lang): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: 1 });
}

// ── Compost tea: water → compost for the bag + molasses ─────────────────────

export function CompostTeaWidget({ widget, slug, lang }: { widget: ManualCompostTeaCalculatorWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const [stored, store] = useManualState<string>(slug, 'compostTea.water', String(p.defaultWaterLiters));
  const [water, setWater] = useState(stored);
  const tea = computeCompostTea(Number(water), p);

  return (
    <div className="mp-widget">
      <h4>{he ? 'כמה קומפוסט ומולסה?' : 'How much compost and molasses?'}</h4>
      <div className="mp-calc-row">
        <label htmlFor="mp-tea-water">{he ? 'מים בדלי (ליטר)' : 'Water in the bucket (L)'}</label>
        <input
          id="mp-tea-water"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={0}
          step={1}
          value={water}
          onChange={e => { setWater(e.target.value); store(e.target.value); }}
        />
      </div>
      <div className="mp-calc-out">
        <div>
          <strong>{fmt(tea.compostLiters, lang)}</strong>
          <span>{he ? 'ליטר קומפוסט לשקית' : 'liters of compost for the bag'}</span>
        </div>
        <div>
          <strong>{fmt(tea.molassesTbsp, lang)}</strong>
          <span>{he ? 'כפות מולסה (לא חובה)' : 'tablespoons of molasses (optional)'}</span>
        </div>
      </div>
      <p className="mp-note">
        {he
          ? `חלק אחד קומפוסט ל-${p.waterLitersPerLiterCompost} חלקי מים לפי נפח, וכף מולסה לכל ${p.waterLitersPerTbspMolasses} ליטר מים.`
          : `1 part compost to ${p.waterLitersPerLiterCompost} parts water by volume, and 1 tablespoon of molasses per ${p.waterLitersPerTbspMolasses} L.`}
      </p>
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}
