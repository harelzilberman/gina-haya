import { useState } from 'react';
import type { ManualPestRecipeWidget } from '@gina-haya/shared';
import { clampBatchLiters, computeGarlicRecipe, formatGarlic, formatLiters, formatSpoons } from '@gina-haya/shared';
import { useManualState } from './manualState';

type Lang = 'he' | 'en';

/** What the gardener picked (kept per manual: memory + localStorage). */
interface PestRecipeState {
  liters: number;
  strength: string;
  problems: string[];
  optional: string[];
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

// ── Garlic spray recipe by pest ─────────────────────────────────────────────

export function PestRecipeWidget({ widget, slug, lang }: { widget: ManualPestRecipeWidget; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const p = widget.params;
  const [state, setState] = useManualState<PestRecipeState>(slug, 'pestRecipe', {
    liters: p.batch.defaultLiters,
    strength: p.defaultStrength,
    problems: [],
    optional: [],
  });
  const [litersText, setLitersText] = useState(String(state.liters));
  const r = computeGarlicRecipe(p, state);
  const set = (patch: Partial<PestRecipeState>) => setState({ ...state, ...patch });

  const commitLiters = (text: string) => {
    const n = Number(text.replace(',', '.'));
    if (Number.isFinite(n) && n > 0) set({ liters: clampBatchLiters(n, p) });
  };

  return (
    <div className="mp-widget">
      <h4>{he ? 'המתכון שלכם' : 'Your recipe'}</h4>

      <fieldset className="mp-choice">
        <legend>{he ? 'מה מציק לצמח? אפשר לבחור יותר מאחד.' : "What's bothering the plant? You can pick more than one."}</legend>
        <div className="mp-choice-options">
          {p.problems.map(pr => {
            const on = state.problems.includes(pr.id);
            return (
              <button key={pr.id} type="button" className={`mp-chip ${on ? 'is-on' : ''}`} aria-pressed={on}
                onClick={() => set({ problems: toggle(state.problems, pr.id) })}>
                {pr.label[lang]}
              </button>
            );
          })}
        </div>
      </fieldset>

      {r.optionalChoices.length > 0 && (
        <fieldset className="mp-choice">
          <legend>{he ? 'לא חובה:' : 'Optional:'}</legend>
          <div className="mp-choice-options">
            {r.optionalChoices.map(o => (
              <button key={o.id} type="button" className={`mp-chip ${o.chosen ? 'is-on' : ''}`} aria-pressed={o.chosen}
                onClick={() => set({ optional: toggle(state.optional, o.id) })}>
                {o.chosen ? '✓ ' : '+ '}{o.label[lang]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="mp-choice">
        <legend>{he ? 'חוזק' : 'Strength'}</legend>
        <div className="mp-choice-options">
          {p.strengths.map(s => {
            const on = r.strength.id === s.id;
            return (
              <button key={s.id} type="button" className={`mp-chip ${on ? 'is-on' : ''}`} aria-pressed={on}
                onClick={() => set({ strength: s.id })}>
                {s.label[lang]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="mp-calc-grid">
        <label htmlFor="mp-batch">{he ? 'כמות תרסיס (ליטר)' : 'Batch size (liters)'}</label>
        <input
          id="mp-batch"
          className="mp-input"
          type="number"
          inputMode="decimal"
          min={p.batch.minLiters}
          max={p.batch.maxLiters}
          step={p.batch.stepLiters}
          value={litersText}
          onChange={e => { setLitersText(e.target.value); commitLiters(e.target.value); }}
          onBlur={() => setLitersText(String(r.liters))}
        />
      </div>

      <div className="mp-recipe" aria-live="polite">
        <div className="mp-result-title">{he
            ? (r.liters === 1 ? 'מתכון לליטר אחד' : `מתכון ל-${formatLiters(r.liters, lang)}`)
            : `Recipe for ${formatLiters(r.liters, lang)}`}</div>
        <ul className="mp-recipe-rows">
          <li>
            <span className="mp-recipe-what">🧄 {he ? 'שום' : 'Garlic'}</span>
            <span className="mp-recipe-qty">{formatGarlic(r.garlic, lang)}</span>
          </li>
          <li>
            <span className="mp-recipe-what">💧 {he ? 'מים בלי כלור' : 'Unchlorinated water'}</span>
            <span className="mp-recipe-qty">{formatLiters(r.waterLiters, lang)}</span>
          </li>
          {r.additives.map(a => (
            <li key={a.id}>
              <span className="mp-recipe-what">
                {a.label[lang]}
                {a.form && <small> · {a.form[lang]}</small>}
                {a.reason === 'required' && <small> · {he ? 'תמיד יחד עם סודה לשתייה' : 'always with the baking soda'}</small>}
              </span>
              <span className="mp-recipe-qty">
                {formatSpoons(a.amount, lang)}
                {a.alternative && (
                  <small>
                    {he
                      ? ` או ${a.alternative.min === a.alternative.max ? a.alternative.min : `${a.alternative.min}–${a.alternative.max}`} ${a.alternative.label.he}`
                      : ` or ${a.alternative.min === a.alternative.max ? a.alternative.min : `${a.alternative.min}–${a.alternative.max}`} ${a.alternative.label.en}`}
                  </small>
                )}
              </span>
            </li>
          ))}
        </ul>
        {r.additives.length === 0 && (
          <p className="mp-muted">{he ? 'שום בלבד. בחרו מזיק כדי להוסיף תוספת מתאימה.' : 'Garlic only. Pick a pest to add the right add-in.'}</p>
        )}
        {r.warnings.length > 0 && (
          <div className="mp-recipe-warn">
            <strong>{he ? 'זהירות' : 'Caution'}</strong>
            <ul>
              {r.warnings.map(w => <li key={w.additive}><b>{w.label[lang]}:</b> {w.text[lang]}</li>)}
            </ul>
          </div>
        )}
        {r.mixNote && <p className="mp-note">{r.mixNote[lang]}</p>}
      </div>
      <p className="mp-fine">{p.dishSoapNote[lang]}</p>
    </div>
  );
}
