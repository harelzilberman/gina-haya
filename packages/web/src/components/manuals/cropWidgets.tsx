import { useState } from 'react';
import type { Crop, ManualCropPickerWidget } from '@gina-haya/shared';
import {
  ELEMENT_DAY_LABELS,
  SOWING_METHOD_LABELS,
  addDaysISO,
  cropSowingMonths,
  fmtRange,
  isCropInSeason,
  searchCrops,
} from '@gina-haya/shared';
import { DAY_TYPE_STYLES } from '../calendar/taskStyles';
import { CROPS, useCropChoice } from './cropChoice';
import { useManualTiming } from './useManualTiming';
import { SignInPrompt, TimingError } from './manualUi';
import { fmtDate } from './manualFormat';

type Lang = 'he' | 'en';
type Hemisphere = 'north' | 'south';

interface Props {
  widget: ManualCropPickerWidget;
  slug: string;
  lang: Lang;
}

export function CropPickerWidget(props: Props) {
  return props.widget.mode === 'summary' ? <CropSummary {...props} /> : <CropPick {...props} />;
}

/** The facts for planting out a seedling (cropPicker mode 'transplant'). */
function TransplantCrop({ crop, lang }: { crop: Crop; lang: Lang }) {
  const he = lang === 'he';
  return (
    <div className="mp-result" aria-live="polite">
      <div className="mp-result-title">{crop.name[lang]} <ElementBadge crop={crop} lang={lang} /></div>
      <dl className="mp-facts">
        <dt>{he ? 'מרווח' : 'Spacing'}</dt>
        <dd>{spacingText(crop, lang)}</dd>
        <dt>{he ? 'איך' : 'How'}</dt>
        <dd>{SOWING_METHOD_LABELS[crop.method][lang]}</dd>
      </dl>
      {crop.method === 'direct' && (
        <p className="mp-note">
          {he ? 'שימו לב: את הגידול הזה נהוג לזרוע ישר בערוגה, ופחות להעביר כשתיל.' : 'Note: this crop is usually sown straight into the bed rather than moved as a seedling.'}
        </p>
      )}
    </div>
  );
}

/** The crop's day type, with the calendar's icon and colour. */
function ElementBadge({ crop, lang }: { crop: Crop; lang: Lang }) {
  const s = DAY_TYPE_STYLES[crop.element];
  return (
    <span className="mp-element" style={{ background: s.bg, color: s.color }}>
      <span aria-hidden>{s.emoji}</span> {ELEMENT_DAY_LABELS[crop.element][lang]}
    </span>
  );
}

function monthName(month: number, lang: Lang): string {
  return new Date(Date.UTC(2000, month - 1, 15)).toLocaleDateString(lang === 'he' ? 'he-IL' : 'en-GB', { month: 'long', timeZone: 'UTC' });
}

function depthText(crop: Crop, lang: Lang): string {
  return `${fmtRange(crop.depthCm)} ${lang === 'he' ? 'ס"מ' : 'cm'}`;
}

function spacingText(crop: Crop, lang: Lang): string {
  const { inRow, betweenRows } = crop.spacingCm;
  return lang === 'he'
    ? `${inRow} ס"מ בשורה, ${betweenRows} ס"מ בין השורות`
    : `${inRow} cm in the row, ${betweenRows} cm between rows`;
}

function CropFacts({ crop, lang, hemisphere, full }: { crop: Crop; lang: Lang; hemisphere?: Hemisphere; full: boolean }) {
  const he = lang === 'he';
  return (
    <dl className="mp-facts">
      <dt>{he ? 'עומק זריעה' : 'Sowing depth'}</dt>
      <dd>{depthText(crop, lang)}</dd>
      <dt>{he ? 'מרווח' : 'Spacing'}</dt>
      <dd>{spacingText(crop, lang)}</dd>
      {full && (
        <>
          <dt>{he ? 'ימים לנביטה' : 'Days to germinate'}</dt>
          <dd>{fmtRange(crop.germinationDays)}</dd>
          <dt>{he ? 'חודשים מקובלים' : 'Usual months'}</dt>
          <dd>{cropSowingMonths(crop, hemisphere).map(m => monthName(m, lang)).join(', ')}</dd>
        </>
      )}
      <dt>{he ? 'איך' : 'How'}</dt>
      <dd>{SOWING_METHOD_LABELS[crop.method][lang]}</dd>
    </dl>
  );
}

// ── Pick: search, facts and the next good sowing windows ─────────────────────

function CropPick({ widget, slug, lang }: Props) {
  const he = lang === 'he';
  const [{ crop }, choose] = useCropChoice(slug);
  const [query, setQuery] = useState('');
  const [browsing, setBrowsing] = useState(false);
  const listOpen = !crop || browsing;
  const results = searchCrops(CROPS, query);

  return (
    <div className="mp-widget">
      <h4>{he ? 'בחרו גידול' : 'Choose a crop'}</h4>
      {listOpen ? (
        <>
          <input
            className="mp-input mp-crop-search"
            type="search"
            value={query}
            placeholder={he ? 'חיפוש: עגבנייה, חסה, גזר…' : 'Search: tomato, lettuce, carrot…'}
            aria-label={he ? 'חיפוש גידול' : 'Search crops'}
            onChange={e => setQuery(e.target.value)}
          />
          <ul className="mp-crop-list">
            {results.map(c => {
              const s = DAY_TYPE_STYLES[c.element];
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`mp-chip ${crop?.id === c.id ? 'is-on' : ''}`}
                    aria-pressed={crop?.id === c.id}
                    onClick={() => { choose({ cropId: c.id }); setBrowsing(false); setQuery(''); }}
                  >
                    <span className="mp-crop-dot" style={{ background: s.bg, color: s.color }} title={ELEMENT_DAY_LABELS[c.element][lang]}>
                      {s.emoji}
                    </span>
                    {c.name[lang]}
                  </button>
                </li>
              );
            })}
          </ul>
          {results.length === 0 && <p className="mp-muted">{he ? 'לא מצאתי גידול בשם הזה.' : 'No crop by that name.'}</p>}
        </>
      ) : null}
      {crop && (widget.mode === 'transplant'
        ? <TransplantCrop crop={crop} lang={lang} />
        : <ChosenCrop crop={crop} slug={slug} lang={lang} />)}
      {crop && !listOpen && (
        <div className="mp-row" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="mp-btn is-ghost" onClick={() => setBrowsing(true)}>
            {he ? 'גידול אחר' : 'Another crop'}
          </button>
        </div>
      )}
    </div>
  );
}

function ChosenCrop({ crop, slug, lang }: { crop: Crop; slug: string; lang: Lang }) {
  const he = lang === 'he';
  const [{ date: chosen }, choose] = useCropChoice(slug);
  const { data, error, loading, signedIn } = useManualTiming(slug, 'calendar', crop.id);
  const hemisphere = data?.hemisphere ?? 'north';

  return (
    <div className="mp-result" aria-live="polite">
      <div className="mp-result-title">{crop.name[lang]} <ElementBadge crop={crop} lang={lang} /></div>
      <CropFacts crop={crop} lang={lang} hemisphere={hemisphere} full />
      {crop.note && <p className="mp-note">{crop.note[lang]}</p>}
      <p className="mp-fine">
        {hemisphere === 'south'
          ? (he ? 'החודשים מותאמים לחצי הכדור הדרומי.' : 'Months shifted for the southern hemisphere.')
          : (he ? 'החודשים לפי חצי הכדור הצפוני (ישראל).' : 'Months for the northern hemisphere (Israel).')}
      </p>

      <h4>{he ? 'ימי הזריעה הקרובים' : 'Next sowing windows'}</h4>
      {!signedIn && <SignInPrompt lang={lang} />}
      {signedIn && loading && <p className="mp-muted">{he ? 'בודק את הלוח…' : 'Checking the calendar…'}</p>}
      {signedIn && error && <TimingError code={error} lang={lang} />}
      {data && (data.windows.length === 0
        ? <p className="mp-muted">{he ? 'אין חלון מתאים ב-60 הימים הקרובים.' : 'No suitable window in the next 60 days.'}</p>
        : (
          <>
            <div className="mp-windows">
              {data.windows.map(w => (
                <div key={w.start} className="mp-window">
                  <div className="mp-crop-days">
                    {Array.from({ length: w.days }, (_, i) => addDaysISO(w.start, i)).map(d => (
                      <button
                        key={d}
                        type="button"
                        className={`mp-chip ${chosen === d ? 'is-on' : ''}`}
                        aria-pressed={chosen === d}
                        onClick={() => choose({ cropId: crop.id, date: chosen === d ? undefined : d })}
                      >
                        {fmtDate(d, lang)}
                        {w.recommendedDates.includes(d) && <span className="mp-star"> ★ {he ? 'מומלץ' : 'recommended'}</span>}
                      </button>
                    ))}
                  </div>
                  {!isCropInSeason(crop, w.start, hemisphere) && (
                    <div className="mp-window-hours">{he ? 'מחוץ לחודשי הזריעה המקובלים' : 'Outside the usual sowing months'}</div>
                  )}
                </div>
              ))}
            </div>
            <p className="mp-note">
              {he ? '★ ירח עולה. אפשר להקיש על יום כדי לקבוע אותו ליומן בסוף המדריך.' : '★ Ascending moon. Tap a day to use it for the calendar at the end of the guide.'}
            </p>
          </>
        ))}
    </div>
  );
}

// ── Summary: depth and spacing of the chosen crop ───────────────────────────

function CropSummary({ slug, lang }: Props) {
  const he = lang === 'he';
  const [{ crop }] = useCropChoice(slug);
  const [pickHere, setPickHere] = useState(false);
  if (pickHere) return <CropPick widget={{ type: 'cropPicker' }} slug={slug} lang={lang} />;
  return (
    <div className="mp-widget">
      <h4>{he ? 'הגידול שלכם' : 'Your crop'}</h4>
      {crop ? (
        <>
          <div className="mp-result-title">{crop.name[lang]} <ElementBadge crop={crop} lang={lang} /></div>
          <CropFacts crop={crop} lang={lang} full={false} />
          {crop.note && <p className="mp-note">{crop.note[lang]}</p>}
        </>
      ) : (
        <>
          <p className="mp-muted">{he ? 'בחרו גידול כדי לראות את העומק והמרווח שלו.' : 'Choose a crop to see its depth and spacing.'}</p>
          <div className="mp-row" style={{ justifyContent: 'flex-start' }}>
            <button type="button" className="mp-btn" onClick={() => setPickHere(true)}>{he ? 'בחרו גידול' : 'Choose a crop'}</button>
          </div>
        </>
      )}
    </div>
  );
}
