import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ResolvedManual } from '@gina-haya/shared';
import { manualWidgetsOfType, stepWidgets } from '@gina-haya/shared';
import { ManualWidgetView } from './widgets';
import { Soundscape } from './soundscape';
import './manuals.css';

type Lang = 'he' | 'en';

const MUTE_KEY = 'manuals.soundMuted';
/** The key before sound replaced Chupchu's voice; moved over once. */
const OLD_MUTE_KEY = 'manuals.voiceMuted';
const CHUPCHU_AVATAR = '/chupchu_head.jpg';
const SWIPE_MIN_PX = 50;

function readMuted(): boolean {
  try {
    const old = localStorage.getItem(OLD_MUTE_KEY);
    if (old !== null) {
      if (localStorage.getItem(MUTE_KEY) === null) localStorage.setItem(MUTE_KEY, old);
      localStorage.removeItem(OLD_MUTE_KEY);
    }
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}
function writeMuted(v: boolean) {
  try { localStorage.setItem(MUTE_KEY, v ? '1' : '0'); } catch { /* private mode */ }
}

interface Props {
  manual: ResolvedManual;
  lang: Lang;
  /** 0-based */
  step: number;
  onStepChange: (step: number) => void;
}

/**
 * Story-style player: a looping muted clip per step, Chupchu's line, live text
 * and the step's widgets, over a soundscape (music bed + a nature layer per
 * step; starts on the first tap). Advances only when the gardener taps /
 * swipes / presses an arrow key.
 */
export function ManualPlayer({ manual, lang, step, onStepChange }: Props) {
  const isRTL = lang === 'he';
  const total = manual.steps.length;
  const current = manual.steps[Math.min(Math.max(step, 0), total - 1)];
  const next = manual.steps[step + 1];

  // The season mixes (seasonPicker) are also read by later steps' widgets
  const seasons = manualWidgetsOfType(manual, 'seasonPicker')[0]?.options;
  const fermentRanges = manualWidgetsOfType(manual, 'fermentTracker')[0]?.ranges;
  const [muted, setMuted] = useState<boolean>(readMuted);
  const [clipFailed, setClipFailed] = useState(false);

  // ── Soundscape: one engine per manual, released when leaving ──────────────
  const hasSound = useMemo(
    () => !!manual.ambience?.musicUrls.length || manual.steps.some(s => !!s.sound?.layerUrls.length || !!s.sound?.oneShotUrl),
    [manual],
  );
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  // Created in an effect (not during render) so StrictMode's mount → cleanup →
  // mount ends with a live engine; the ref serves the tap handlers synchronously.
  const [sound, setSound] = useState<Soundscape | null>(null);
  const soundRef = useRef<Soundscape | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  useEffect(() => {
    const s = new Soundscape(manual.ambience, mutedRef.current);
    soundRef.current = s;
    setSound(s);
    setUnlocked(false);
    return () => {
      s.dispose();
      if (soundRef.current === s) soundRef.current = null;
    };
  }, [manual]);
  useEffect(() => { sound?.setMuted(muted); }, [sound, muted]);
  useEffect(() => {
    sound?.setStep(current.sound);
    sound?.preload(next?.sound);
  }, [sound, current, next]);
  useEffect(() => {
    if (!sound) return;
    const onVis = () => sound.setHidden(document.visibilityState === 'hidden');
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [sound]);
  /** Inside every tap / key handler: the first one starts the sound (iOS needs it there). */
  const unlockSound = useCallback(() => {
    soundRef.current?.unlock();
    setUnlocked(true);
  }, []);
  const duck = useCallback((on: boolean) => soundRef.current?.setDucked(on), []);

  const go = useCallback((delta: number) => {
    unlockSound();
    const target = step + delta;
    if (target >= 0 && target < total) onStepChange(target);
  }, [step, total, onStepChange, unlockSound]);

  useEffect(() => { setClipFailed(false); }, [current.clipUrl]);

  const toggleMute = () => {
    // Before the first tap the speaker starts the sound (and unmutes if needed)
    if (!unlocked && !muted) { unlockSound(); return; }
    const nextMuted = !muted;
    writeMuted(nextMuted);
    setMuted(nextMuted);
    if (!nextMuted) unlockSound();
  };
  const showSoundHint = hasSound && !unlocked && !muted;

  // ── Keyboard: arrows follow reading direction ─────────────────────────────
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'ArrowRight') go(isRTL ? -1 : 1);
      else if (e.key === 'ArrowLeft') go(isRTL ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, isRTL]);

  // ── Swipe on the clip: RTL → swipe right for next; LTR → swipe left ───────
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touchStart.current;
    touchStart.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const forward = isRTL ? dx > 0 : dx < 0;
    go(forward ? 1 : -1);
  };

  const nextLabel = step === total - 1
    ? (lang === 'he' ? 'סיום' : 'Finish')
    : (lang === 'he' ? 'הבא' : 'Next');
  const prevLabel = lang === 'he' ? 'הקודם' : 'Back';
  // Arrows point in the reading direction
  const fwdArrow = isRTL ? '←' : '→';
  const backArrow = isRTL ? '→' : '←';

  return (
    <div className="mp-card" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="mp-head">
        <div className="mp-progress" role="tablist" aria-label={lang === 'he' ? 'שלבים' : 'Steps'}>
          {manual.steps.map((s, i) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={i === step}
              aria-label={`${i + 1}. ${s.title[lang]}`}
              className={i < step ? 'is-done' : i === step ? 'is-current' : ''}
              onClick={() => { unlockSound(); onStepChange(i); }}
            />
          ))}
        </div>
        <div className="mp-titlebar">
          <Link to="/manuals" className="mp-iconbtn" aria-label={lang === 'he' ? 'לכל המדריכים' : 'All manuals'}>✕</Link>
          <span className="mp-title">{manual.title[lang]} · {step + 1}/{total}</span>
          {manual.needsReview && <span className="mp-badge-draft">{lang === 'he' ? 'טיוטה – דורש בדיקה' : 'Draft – needs review'}</span>}
          <button
            className={`mp-iconbtn ${showSoundHint ? 'has-hint' : ''}`}
            onClick={toggleMute}
            aria-pressed={muted}
            aria-label={showSoundHint
              ? (lang === 'he' ? 'הקישו לצלילי הגינה' : 'Tap for garden sounds')
              : muted ? (lang === 'he' ? 'הפעלת צלילים' : 'Unmute sounds') : (lang === 'he' ? 'השתקת צלילים' : 'Mute sounds')}
          >
            {muted ? '🔇' : '🔊'}
          </button>
          {showSoundHint && (
            <button type="button" className="mp-sound-hint" onClick={unlockSound}>
              {lang === 'he' ? 'הקישו לצלילי הגינה' : 'Tap for garden sounds'}
            </button>
          )}
        </div>
      </div>

      <div className="mp-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {clipFailed ? (
          <>
            <div className="mp-stage-fallback" aria-hidden>🌱</div>
            <img className="mp-poster" src={current.posterUrl} alt="" onError={e => { e.currentTarget.style.display = 'none'; }} />
          </>
        ) : (
          <video
            key={current.clipUrl}
            src={current.clipUrl}
            poster={current.posterUrl}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onError={() => setClipFailed(true)}
            aria-hidden
          />
        )}
        {/* Warm the next step's clip */}
        {next && <video key={`pre-${next.clipUrl}`} src={next.clipUrl} preload="auto" muted playsInline style={{ display: 'none' }} aria-hidden />}
      </div>

      <div className="mp-body">
        <h2 className="mp-step-title">{current.title[lang]}</h2>
        <div className="mp-chupchu">
          <img
            className="mp-avatar"
            src={CHUPCHU_AVATAR}
            alt={lang === 'he' ? "צ'ופצ'ו" : 'Chupchu'}
          />
          <div className="mp-bubble">{current.chupchuLine[lang]}</div>
        </div>
        {current.body && <p className="mp-text-body">{current.body[lang]}</p>}
        {[current.warning, ...(current.extraWarnings ?? [])].map(w => w && (
          <div key={w.he} className="mp-warning" role="alert">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
              <path d="M12 3 22 20H2L12 3Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
              <path d="M12 10v4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              <circle cx="12" cy="17.3" r="1.2" fill="currentColor" />
            </svg>
            <p>{w[lang]}</p>
          </div>
        ))}
        {stepWidgets(current).map((w, i) => (
          <ManualWidgetView key={`${current.id}-${i}`} widget={w} slug={manual.slug} lang={lang} stepIndex={step} muted={muted} onDuck={duck} seasons={seasons} fermentRanges={fermentRanges} />
        ))}
      </div>

      <div className="mp-nav">
        <button className="mp-btn is-ghost" onClick={() => go(-1)} disabled={step === 0}>
          {backArrow} {prevLabel}
        </button>
        {step < total - 1 ? (
          <button className="mp-btn" onClick={() => go(1)}>{nextLabel} {fwdArrow}</button>
        ) : (
          <Link to="/manuals" className="mp-btn" style={{ textDecoration: 'none', textAlign: 'center' }}>{nextLabel} ✦</Link>
        )}
      </div>
    </div>
  );
}
