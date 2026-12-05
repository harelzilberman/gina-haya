import { useState } from 'react';
import type { ManualCompostDiagnoseWidget, ManualCompostRatioCalculatorWidget, ManualPrepPlacementWidget } from '@gina-haya/shared';
import { computeCompostRatio, evaluateSoilTest } from '@gina-haya/shared';
import { useManualState } from './manualState';
import { QuestionList } from './soilWidgets';

type Lang = 'he' | 'en';

function fmt(n: number, lang: Lang, digits = 0): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: digits });
}

// ── Green and brown for the pile ────────────────────────────────────────────

export function CompostRatioWidget({ widget, lang }: { widget: ManualCompostRatioCalculatorWidget; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const [length, setLength] = useState(String(p.defaultLengthM));
  const [width, setWidth] = useState(String(p.defaultWidthM));
  const [height, setHeight] = useState(String(p.defaultHeightM));
  const [ratio, setRatio] = useState(p.defaultRatio);
  const r = computeCompostRatio({ lengthM: Number(length), widthM: Number(width), heightM: Number(height) }, ratio, p);

  const dims = [
    { id: 'mp-pile-len', label: he ? 'אורך הערימה (מ\')' : 'Pile length (m)', value: length, set: setLength },
    { id: 'mp-pile-wid', label: he ? 'רוחב (מ\')' : 'Width (m)', value: width, set: setWidth },
    { id: 'mp-pile-hei', label: he ? 'גובה (מ\')' : 'Height (m)', value: height, set: setHeight },
  ];
  const materials = [
    { id: 'green', label: he ? 'חומר ירוק' : 'green material', liters: r.greenLiters, barrows: r.greenWheelbarrows },
    { id: 'brown', label: he ? 'חומר חום' : 'brown material', liters: r.brownLiters, barrows: r.brownWheelbarrows },
  ];
  const ratioText = he
    ? `חלק ירוק אחד ל-${fmt(r.brownPerGreen, lang, 2)} חלקים חומים`
    : `1 part green to ${fmt(r.brownPerGreen, lang, 2)} parts brown`;

  return (
    <div className="mp-widget">
      <h4>{he ? 'כמה ירוק וכמה חום?' : 'How much green and brown?'}</h4>
      <div className="mp-calc-grid">
        {dims.map(d => [
          <label key={`${d.id}-label`} htmlFor={d.id}>{d.label}</label>,
          <input key={d.id} id={d.id} className="mp-input" type="number" inputMode="decimal" min={0} step={0.1} value={d.value} onChange={e => d.set(e.target.value)} />,
        ])}
      </div>
      <label className="mp-slider">
        <span>{he ? 'היחס' : 'Ratio'}: {ratioText}</span>
        <input type="range" min={p.minRatio} max={p.maxRatio} step={p.ratioStep} value={ratio} aria-valuetext={ratioText} onChange={e => setRatio(Number(e.target.value))} />
      </label>
      <p className="mp-note">{he ? `נפח הערימה: ${fmt(r.totalLiters, lang)} ליטר` : `Pile volume: ${fmt(r.totalLiters, lang)} L`}</p>
      <div className="mp-calc-out" aria-live="polite">
        {materials.map(m => (
          <div key={m.id}>
            <strong>{fmt(m.liters, lang)}</strong>
            <span>
              {he ? `ליטר ${m.label}` : `liters of ${m.label}`}
              {' · '}
              {he ? `מריצות (${p.wheelbarrowLiters} ליטר): ${m.barrows}` : `wheelbarrows (${p.wheelbarrowLiters} L): ${m.barrows}`}
            </span>
          </div>
        ))}
      </div>
      {r.belowMinimum && <p className="mp-note">{widget.smallPileNote[lang]}</p>}
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}

// ── Where each prep goes: the pile seen from above ──────────────────────────

const VIEW_W = 100;
const VIEW_H = 68;

export function PrepPlacementWidget({ widget, lang }: { widget: ManualPrepPlacementWidget; lang: Lang }) {
  const he = lang === 'he';
  const [code, setCode] = useState<string | null>(null);
  const chosen = widget.items.find(i => i.code === code);
  return (
    <div className="mp-widget">
      <h4>{he ? 'איפה כל פרפרט (מבט מלמעלה)' : 'Where each preparation goes (top view)'}</h4>
      {/* dir ltr: positions are places in the pile, never mirrored */}
      <svg className="mp-pile" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} direction="ltr">
        <ellipse className="mp-pile-shape" cx={VIEW_W / 2} cy={VIEW_H / 2} rx={VIEW_W / 2 - 1} ry={VIEW_H / 2 - 1} />
        {widget.items.map(item => {
          const x = (item.x / 100) * VIEW_W;
          const y = (item.y / 100) * VIEW_H;
          const on = item.code === code;
          return (
            <g
              key={item.code}
              className={`mp-pile-spot is-${item.method} ${on ? 'is-on' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${item.code} ${item.name[lang]}`}
              onClick={() => setCode(item.code)}
              onKeyDown={e => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                setCode(item.code);
              }}
            >
              <circle cx={x} cy={y} r={8} />
              <text x={x} y={y} textAnchor="middle" dominantBaseline="central">{item.code}</text>
            </g>
          );
        })}
      </svg>
      <div aria-live="polite">
        {chosen ? (
          <div className="mp-result">
            <div className="mp-result-title"><bdi>{chosen.code}</bdi> {chosen.name[lang]}</div>
            <p className="mp-note">{widget.methodNotes[chosen.method][lang]}</p>
          </div>
        ) : (
          <p className="mp-muted">{he ? 'הקישו על מספר כדי לראות את שם הפרפרט.' : "Tap a number to see the preparation's name."}</p>
        )}
      </div>
    </div>
  );
}

// ── How is the pile doing? ──────────────────────────────────────────────────

export function CompostDiagnoseWidget({ widget, slug, lang }: { widget: ManualCompostDiagnoseWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const [answers, setAnswers] = useManualState<Record<string, string>>(slug, 'compostDiagnose', {});
  const result = evaluateSoilTest(widget, answers);
  return (
    <div className="mp-widget">
      <h4>{he ? 'מה מצב הערימה?' : 'How is the pile doing?'}</h4>
      <QuestionList widget={widget} answers={answers} lang={lang} onAnswer={(q, o) => setAnswers({ ...answers, [q]: o })} />
      {result.complete ? (
        <div className="mp-result" aria-live="polite">
          <div className="mp-result-title">{he ? 'מה הערימה מספרת' : 'What your pile says'}</div>
          <ul>
            {result.advice.map((a, i) => <li key={i}>{a[lang]}</li>)}
          </ul>
        </div>
      ) : (
        <p className="mp-muted">{he ? 'ענו על שלוש השאלות ותקבלו המלצה.' : 'Answer all three questions for a recommendation.'}</p>
      )}
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}
