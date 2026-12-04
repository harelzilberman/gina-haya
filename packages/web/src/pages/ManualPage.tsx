import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ResolvedManual } from '@gina-haya/shared';
import { manualsApi } from '../api/manuals';
import { useAuthStore } from '../stores/authStore';
import { ManualPlayer } from '../components/manuals/ManualPlayer';
import { useVisibleManual } from '../components/manuals/useVisibleManual';
import '../components/manuals/manuals.css';

export function ManualPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const { i18n } = useTranslation();
  const isHe = i18n.language !== 'en';
  const lang: 'he' | 'en' = isHe ? 'he' : 'en';
  const token = useAuthStore(s => s.session?.access_token);
  const isAuthReady = useAuthStore(s => s.isAuthReady);

  const [manual, setManual] = useState<ResolvedManual | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  useEffect(() => {
    if (!isAuthReady) return;
    let alive = true;
    setState('loading');
    manualsApi.get(slug, token)
      .then(m => { if (alive) { setManual(m); setState('ready'); } })
      .catch((err: { errorCode?: string }) => { if (alive) setState(err?.errorCode === 'manual_not_found' ? 'missing' : 'error'); });
    return () => { alive = false; };
  }, [slug, token, isAuthReady]);

  useEffect(() => {
    if (manual) document.title = `${manual.title[lang]} | ${isHe ? 'גינה חיה' : 'Gina Haya'}`;
  }, [manual, lang, isHe]);

  // ?from=<slug>&fromStep=<n>: opened from another manual's link → a way back there
  const fromSlug = params.get('from');
  const fromStep = Math.max(1, Number(params.get('fromStep')) || 1);
  const fromManual = useVisibleManual(fromSlug && fromSlug !== slug ? fromSlug : null);

  // ?step= is 1-based in the URL (Chupchu links to ?step=1)
  const total = manual?.steps.length ?? 1;
  const raw = Number(params.get('step'));
  const step = Number.isFinite(raw) && raw >= 1 ? Math.min(raw, total) - 1 : 0;
  const setStep = useCallback((i: number) => {
    setParams(p => { const n = new URLSearchParams(p); n.set('step', String(i + 1)); return n; }, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [setParams]);

  return (
    <div className="mp-page" dir={isHe ? 'rtl' : 'ltr'}>
      {state === 'loading' && <p className="mp-muted" style={{ textAlign: 'center' }}>{isHe ? 'טוען…' : 'Loading…'}</p>}
      {(state === 'missing' || state === 'error') && (
        <div style={{ textAlign: 'center' }}>
          <p className="mp-muted">
            {state === 'missing'
              ? (isHe ? 'המדריך הזה לא נמצא.' : 'This manual was not found.')
              : (isHe ? 'לא הצלחנו לטעון את המדריך.' : "Couldn't load this manual.")}
          </p>
          <Link className="mp-link" to="/manuals">{isHe ? 'לכל המדריכים' : 'All manuals'}</Link>
        </div>
      )}
      {state === 'ready' && manual && fromManual && (
        <Link className="mp-backlink" to={`/manuals/${encodeURIComponent(fromManual.slug)}?step=${fromStep}`}>
          {isHe ? '→' : '←'} {isHe ? `חזרה ל${fromManual.title.he}` : `Back to ${fromManual.title.en}`}
        </Link>
      )}
      {state === 'ready' && manual && (
        <ManualPlayer manual={manual} lang={lang} step={step} onStepChange={setStep} />
      )}
    </div>
  );
}
