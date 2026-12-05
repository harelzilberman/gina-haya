import { useState } from 'react';
import type { ManualCompostCalculatorWidget, ManualQuestionnaire, ManualSoilTestWidget } from '@gina-haya/shared';
import { computeCompostVolume, clampCompostLayer, evaluateSoilTest } from '@gina-haya/shared';
import { readManualState, useManualState, SOIL_TEST_KEY, type SoilTestState } from './manualState';

type Lang = 'he' | 'en';

function fmt(n: number, lang: Lang, digits = 1): string {
  return n.toLocaleString(lang === 'he' ? 'he-IL' : 'en-US', { maximumFractionDigits: digits });
}

// ── Single-choice questions (soil test, compost check) ───────────────────────

export function QuestionList({ widget, answers, lang, onAnswer }: {
  widget: ManualQuestionnaire; answers: Record<string, string>; lang: Lang;
  onAnswer: (questionId: string, optionId: string) => void;
}) {
  return (
    <>
      {widget.questions.map(q => (
        <fieldset key={q.id} className="mp-choice">
          <legend>{q.prompt[lang]}</legend>
          <div className="mp-choice-options">
            {q.options.map(o => {
              const on = answers[q.id] === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  className={`mp-chip ${on ? 'is-on' : ''}`}
                  aria-pressed={on}
                  onClick={() => onAnswer(q.id, o.id)}
                >
                  {o.label[lang]}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </>
  );
}

// ── Soil test: three questions → advice + a recommended compost layer ───────

export function SoilTestWidget({ widget, slug, lang }: { widget: ManualSoilTestWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const [state, setState] = useManualState<SoilTestState>(slug, SOIL_TEST_KEY, { answers: {}, compostCm: null });
  const result = evaluateSoilTest(widget, state.answers);

  const answer = (questionId: string, optionId: string) => {
    const answers = { ...state.answers, [questionId]: optionId };
    setState({ answers, compostCm: evaluateSoilTest(widget, answers).compostCm });
  };

  return (
    <div className="mp-widget">
      <h4>{he ? 'בדיקת אדמה' : 'Soil test'}</h4>
      <QuestionList widget={widget} answers={state.answers} lang={lang} onAnswer={answer} />
      {result.complete ? (
        <div className="mp-result" aria-live="polite">
          <div className="mp-result-title">{he ? 'מה האדמה מספרת' : 'What your soil says'}</div>
          <ul>
            {result.advice.map((a, i) => <li key={i}>{a[lang]}</li>)}
          </ul>
          {result.compostCm != null && (
            <p className="mp-note">
              {he
                ? `שכבת הקומפוסט המומלצת: ${fmt(result.compostCm, lang)} ס"מ. המחשבון בשלב "מוסיפים קומפוסט" יתחיל ממנה.`
                : `Recommended compost layer: ${fmt(result.compostCm, lang)} cm. The calculator in "Adding compost" starts from it.`}
            </p>
          )}
        </div>
      ) : (
        <p className="mp-muted">{he ? 'ענו על שלוש השאלות ותקבלו המלצה.' : 'Answer all three questions for a recommendation.'}</p>
      )}
    </div>
  );
}

// ── Compost volume ──────────────────────────────────────────────────────────

export function CompostCalculatorWidget({ widget, slug, lang }: { widget: ManualCompostCalculatorWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const fromTest = readManualState<SoilTestState>(slug, SOIL_TEST_KEY)?.compostCm ?? null;
  const [mode, setMode] = useState<'dims' | 'area'>('dims');
  const [length, setLength] = useState(String(p.defaultLengthM));
  const [width, setWidth] = useState(String(p.defaultWidthM));
  const [area, setArea] = useState(String(p.defaultLengthM * p.defaultWidthM));
  const [layer, setLayer] = useState(String(clampCompostLayer(fromTest, p)));

  const v = computeCompostVolume(
    mode === 'area' ? { areaM2: Number(area) } : { lengthM: Number(length), widthM: Number(width) },
    Number(layer),
    p,
  );

  return (
    <div className="mp-widget">
      <h4>{he ? 'כמה קומפוסט צריך?' : 'How much compost?'}</h4>
      <div className="mp-row" style={{ justifyContent: 'flex-start', marginBottom: 10 }} role="group">
        <button type="button" className={`mp-chip ${mode === 'dims' ? 'is-on' : ''}`} aria-pressed={mode === 'dims'} onClick={() => setMode('dims')}>
          {he ? 'אורך × רוחב' : 'Length × width'}
        </button>
        <button type="button" className={`mp-chip ${mode === 'area' ? 'is-on' : ''}`} aria-pressed={mode === 'area'} onClick={() => setMode('area')}>
          {he ? 'שטח' : 'Area'}
        </button>
      </div>
      {mode === 'dims' ? (
        <div className="mp-calc-grid">
          <label htmlFor="mp-len">{he ? 'אורך הערוגה (מ\')' : 'Bed length (m)'}</label>
          <input id="mp-len" className="mp-input" type="number" inputMode="decimal" min={0} step={0.1} value={length} onChange={e => setLength(e.target.value)} />
          <label htmlFor="mp-wid">{he ? 'רוחב (מ\')' : 'Width (m)'}</label>
          <input id="mp-wid" className="mp-input" type="number" inputMode="decimal" min={0} step={0.1} value={width} onChange={e => setWidth(e.target.value)} />
        </div>
      ) : (
        <div className="mp-calc-grid">
          <label htmlFor="mp-bed-area">{he ? 'שטח (מ"ר)' : 'Area (m²)'}</label>
          <input id="mp-bed-area" className="mp-input" type="number" inputMode="decimal" min={0} step={0.5} value={area} onChange={e => setArea(e.target.value)} />
        </div>
      )}
      <div className="mp-calc-grid" style={{ marginTop: 8 }}>
        <label htmlFor="mp-layer">{he ? 'עובי השכבה (ס"מ)' : 'Layer (cm)'}</label>
        <input
          id="mp-layer"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={p.minLayerCm}
          max={p.maxLayerCm}
          step={0.5}
          value={layer}
          onChange={e => setLayer(e.target.value)}
          onBlur={() => setLayer(String(clampCompostLayer(Number(layer), p)))}
        />
      </div>
      {fromTest != null && (
        <p className="mp-note">{he ? `לפי בדיקת האדמה: ${fmt(fromTest, lang)} ס"מ.` : `From your soil test: ${fmt(fromTest, lang)} cm.`}</p>
      )}
      <div className="mp-calc-out">
        <div>
          <strong>{fmt(v.liters, lang, 0)}</strong>
          <span>{he ? `ליטר קומפוסט · ${fmt(v.areaM2, lang)} מ"ר, ${fmt(v.layerCm, lang)} ס"מ` : `liters of compost · ${fmt(v.areaM2, lang)} m², ${fmt(v.layerCm, lang)} cm`}</span>
        </div>
        <div>
          <strong>{v.wheelbarrows}</strong>
          <span>
            {he ? `מריצות (${p.wheelbarrowLiters} ליטר)` : `wheelbarrows (${p.wheelbarrowLiters} L)`}
            {' · '}
            {he ? `או כ-${v.bags} שקים (${p.bagLiters} ליטר)` : `or about ${v.bags} bags (${p.bagLiters} L)`}
          </span>
        </div>
      </div>
      <p className="mp-note">{he ? 'שכבה של 1 ס"מ על מ"ר אחד = 10 ליטר. מעגלים כלפי מעלה.' : '1 cm on 1 m² = 10 L. Rounded up.'}</p>
      {widget.note && <p className="mp-note">{widget.note[lang]}</p>}
    </div>
  );
}
