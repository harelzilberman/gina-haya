import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ManualListItem } from '@gina-haya/shared';
import { manualsApi } from '../api/manuals';
import { useAuthStore } from '../stores/authStore';
import '../components/manuals/manuals.css';

export function ManualsPage() {
  const { i18n } = useTranslation();
  const isHe = i18n.language !== 'en';
  const lang: 'he' | 'en' = isHe ? 'he' : 'en';
  const token = useAuthStore(s => s.session?.access_token);
  const isAuthReady = useAuthStore(s => s.isAuthReady);
  const [items, setItems] = useState<ManualListItem[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isAuthReady) return;
    let alive = true;
    setFailed(false);
    manualsApi.list(token)
      .then(list => { if (alive) setItems(list); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [token, isAuthReady]);

  useEffect(() => {
    document.title = isHe ? 'מדריכים מודרכים | גינה חיה' : 'Guided Manuals | Gina Haya';
  }, [isHe]);

  return (
    <div className="mp-page" dir={isHe ? 'rtl' : 'ltr'}>
      <div className="ml-wrap">
        <div className="ml-head">
          <h1>{isHe ? '🎞️ מדריכים מודרכים' : '🎞️ Guided Manuals'}</h1>
          <p>
            {isHe
              ? "צעד אחר צעד עם צ'ופצ'ו — כמו סרטון, אבל בקצב שלכם."
              : 'Step by step with Chupchu — like a video, but at your own pace.'}
          </p>
        </div>

        {failed && <p className="mp-muted">{isHe ? 'לא הצלחנו לטעון את המדריכים.' : "Couldn't load the manuals."}</p>}
        {!failed && items === null && <p className="mp-muted">{isHe ? 'טוען…' : 'Loading…'}</p>}
        {items && items.length === 0 && (
          <p className="mp-muted">{isHe ? 'מדריכים ראשונים בדרך…' : 'The first manuals are on their way…'}</p>
        )}

        <div className="ml-grid">
          {items?.map(m => (
            <Link key={m.slug} to={`/manuals/${m.slug}`} className="ml-card">
              <div className="ml-poster">
                {m.posterUrl && (
                  <img src={m.posterUrl} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = 'none'; }} />
                )}
                {m.needsReview && <span className="mp-badge-draft">{isHe ? 'טיוטה – דורש בדיקה' : 'Draft – needs review'}</span>}
              </div>
              <div className="ml-meta">
                <h3>{m.title[lang]}</h3>
                <p>{m.summary[lang]}</p>
                <small>
                  {isHe
                    ? `${m.stepCount} שלבים · כ-${m.estimatedMinutes} דקות`
                    : `${m.stepCount} steps · ~${m.estimatedMinutes} min`}
                  {m.extraTime && ` ${m.extraTime[lang]}`}
                </small>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
