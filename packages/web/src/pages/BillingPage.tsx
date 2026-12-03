import { useCallback, useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getLimits, tierDisplayName } from '@gina-haya/shared';
import { useAuthStore } from '../stores/authStore';
import { useTier } from '../hooks/useTier';
import { api } from '../api/client';
import { EN_HEADING } from '../styles/fonts';
import { WEB_CHECKOUT_ENABLED } from '../config/checkout';
import { GooglePlayButton } from '../components/ui/GooglePlayButton';
import { AppAltLink, useCheckoutErrorText } from '../components/ui/WebCheckoutExtras';
import { CheckoutReturnBanner } from '../components/ui/CheckoutReturnBanner';
import { useUpgradeModalStore } from '../stores/upgradeModalStore';
import {
  keepCurrentPlan,
  resumeSubscription,
  type BillingStatus,
} from '../utils/webCheckout';

const EARTH  = '#050d0a';
const GOLD   = '#00e5c3';
const SAGE   = '#4A9C68';
const CLAY   = '#9B7A48';
const PARCH  = '#b0cfbf';
const FRANK  = '"Frank Ruhl Libre", Georgia, serif';
const PLAYFAIR = '"Playfair Display", Georgia, serif';

const NOISE_BG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='250' height='250'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='4' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='250' height='250' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E")`;


// Feature lists derived from @gina-haya/shared limits — kept in sync automatically.
const _b = { f: getLimits('free'), g: getLimits('gardener_pro'), a: getLimits('advanced'), p: getLimits('professional') };

const TIER_FEATURES_HE: Record<string, string[]> = {
  free:         ['לוח ביודינמי יומי', 'אנציקלופדיית צמחים', 'גינה אחת', `${_b.f.maxChupChuPerMonth} שיחות עם צ'ופצ'ו לחודש`, `${_b.f.maxVisionLooksPerMonth} ניתוחי AI לחודש`],
  gardener_pro: [`${_b.g.maxGardens} גינות`, `עד ${_b.g.maxTrackers} מעקבי גידול`, `${_b.g.maxVisionLooksPerMonth} ניתוחי AI לחודש`, `${_b.g.maxChupChuPerMonth} שיחות לחודש`, 'אנציקלופדיה מלאה'],
  advanced:     [`${_b.a.maxGardens} גינות`, 'מעקבי גידול ללא הגבלה', `${_b.a.maxVisionLooksPerMonth} ניתוחי AI לחודש`, `${_b.a.maxChupChuPerMonth} שיחות לחודש`, 'ייצוא PDF'],
  professional: [`${_b.p.maxGardens} גינות`, 'מעקבי גידול ללא הגבלה', `${_b.p.maxVisionLooksPerMonth} ניתוחי AI לחודש`, `${_b.p.maxChupChuPerMonth} שיחות לחודש`, 'תמיכה מועדפת'],
};

const TIER_FEATURES_EN: Record<string, string[]> = {
  free:         ['Daily biodynamic calendar', 'Plant encyclopedia', '1 garden', `${_b.f.maxChupChuPerMonth} ChupChu chats/month`, `${_b.f.maxVisionLooksPerMonth} AI analyses/month`],
  gardener_pro: [`${_b.g.maxGardens} gardens`, `Up to ${_b.g.maxTrackers} trackers`, `${_b.g.maxVisionLooksPerMonth} AI analyses/month`, `${_b.g.maxChupChuPerMonth} chats/month`, 'Full encyclopedia'],
  advanced:     [`${_b.a.maxGardens} gardens`, 'Unlimited trackers', `${_b.a.maxVisionLooksPerMonth} AI analyses/month`, `${_b.a.maxChupChuPerMonth} chats/month`, 'PDF export'],
  professional: [`${_b.p.maxGardens} gardens`, 'Unlimited trackers', `${_b.p.maxVisionLooksPerMonth} AI analyses/month`, `${_b.p.maxChupChuPerMonth} chats/month`, 'Priority support'],
};

const cardStyle = (highlight?: boolean): React.CSSProperties => ({
  background:    'rgba(9,20,16,0.7)',
  border:        highlight ? `2px solid ${GOLD}` : '1px solid rgba(0,229,195,0.15)',
  borderRadius:  '16px',
  padding:       '24px',
  backdropFilter:'blur(8px)',
});

export function BillingPage() {
  const { t, i18n } = useTranslation('billing');
  const { t: tc } = useTranslation('common');
  const openUpgradeModal = useUpgradeModalStore(s => s.open);
  const isHe = i18n.language === 'he';
  const [searchParams] = useSearchParams();
  const status = searchParams.get('status');
  const { session, loadProfile } = useAuthStore();
  const { tier, monthlyPrice, canUpgradeTo } = useTier();
  const tierName = tierDisplayName(tier, i18n.language);
  const navigate = useNavigate();

  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelling,        setCancelling]        = useState(false);
  const [cancelledAt,       setCancelledAt]       = useState<string | null>(null);
  const [cancelError,       setCancelError]       = useState<string | null>(null);
  const [portalUrl,         setPortalUrl]         = useState<string | null>(null);
  const errorText = useCheckoutErrorText();

  // Billing status from OUR DB (/api/billing/status never calls Dodo).
  const [billing,      setBilling]      = useState<BillingStatus | null>(null);
  const [portalBusy,   setPortalBusy]   = useState(false);
  const [portalError,  setPortalError]  = useState<string | null>(null);

  // "Keep my current plan" (cancel a scheduled downgrade) and "resume" (undo cancel).
  const [keepBusy,     setKeepBusy]     = useState(false);
  const [keepError,    setKeepError]    = useState<string | null>(null);
  const [keptName,     setKeptName]     = useState<string | null>(null);
  const [resumeBusy,   setResumeBusy]   = useState(false);
  const [resumeError,  setResumeError]  = useState<string | null>(null);
  const [resumedAt,    setResumedAt]    = useState<string | null>(null);

  // Scroll to cancellation section when navigated here via #cancel-subscription
  useEffect(() => {
    if (window.location.hash !== '#cancel-subscription') return;
    const el = document.getElementById('cancel-subscription');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      // Section may not be rendered yet (e.g. tier still loading); poll briefly
      const timer = setTimeout(() => {
        document.getElementById('cancel-subscription')?.scrollIntoView({ behavior: 'smooth' });
      }, 300);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Internal status flags (?status=upgraded etc.) are shown once, then removed from the URL.
  useEffect(() => {
    if (!status) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('status');
    window.history.replaceState({}, '', url.toString());
  }, [status]);

  const refreshBilling = useCallback(async () => {
    if (!session?.access_token) return;
    try {
      const data = await api.get<BillingStatus & { portalUrl?: string | null }>('/api/billing/status', session.access_token);
      if (data.portalUrl) setPortalUrl(data.portalUrl);
      setBilling(data);
    } catch { /* non-fatal */ }
  }, [session?.access_token]);

  // Loaded right away (not after the profile), in parallel with everything else.
  useEffect(() => {
    void refreshBilling();
  }, [refreshBilling, tier]);

  const handleKeepPlan = async () => {
    if (!session?.access_token || keepBusy) return;
    setKeepBusy(true);
    setKeepError(null);
    const result = await keepCurrentPlan(session.access_token);
    if (result.ok) {
      setKeptName(tierName);
      await refreshBilling();
    } else {
      setKeepError(result.code === 'generic' && result.message
        ? errorText(result.code, result.message)
        : tc('webCheckout.billing.keepPlanError'));
    }
    setKeepBusy(false);
  };

  const handleResume = async () => {
    if (!session?.access_token || resumeBusy) return;
    setResumeBusy(true);
    setResumeError(null);
    const result = await resumeSubscription(session.access_token);
    if (result.ok) {
      setCancelledAt(null);
      setResumedAt(result.renewsAt ?? billing?.currentPeriodEnd ?? null);
      await refreshBilling();
    } else {
      setResumeError(result.code === 'generic' && result.message
        ? errorText(result.code, result.message)
        : tc('webCheckout.billing.resumeError'));
    }
    setResumeBusy(false);
  };

  const openPortal = async () => {
    if (!session?.access_token || portalBusy) return;
    setPortalBusy(true);
    setPortalError(null);
    try {
      const { url } = await api.get<{ url: string }>('/api/billing/portal', session.access_token);
      window.location.href = url;
    } catch {
      setPortalError(tc('webCheckout.billing.portalError'));
      setPortalBusy(false);
    }
  };

  const isDodoSub = WEB_CHECKOUT_ENABLED && billing?.provider === 'dodo';
  const isPlaySub = WEB_CHECKOUT_ENABLED && billing?.provider === 'google_play';
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(isHe ? 'he-IL' : 'en-US');

  const handleCancel = async () => {
    if (!session?.access_token || cancelling) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const data = await api.post<{ success: boolean; cancelAt: string }>('/api/billing/cancel', {}, session.access_token);
      if (data.success) {
        setCancelledAt(data.cancelAt);
        setResumedAt(null);
        setKeptName(null);
        setShowCancelConfirm(false);
        // The API dropped any scheduled downgrade too — reload so only the cancel note shows.
        await refreshBilling();
      }
    } catch (err: any) {
      const reason = typeof err?.errorData?.message === 'string' ? err.errorData.message : null;
      setCancelError(reason ? errorText('generic', reason) : t('cancel.error'));
    } finally {
      setCancelling(false);
    }
  };

  const tierFeatures = isHe ? TIER_FEATURES_HE : TIER_FEATURES_EN;
  const features  = tierFeatures[tier] ?? [];
  const nextTier  = canUpgradeTo;
  const nextName  = nextTier ? tierDisplayName(nextTier, i18n.language) : null;

  // Cancelled at period end (this session, or already on load) → only the cancel note.
  const cancelPending = !!cancelledAt || (isDodoSub && !!billing?.cancelAtPeriodEnd);
  const cancelDate    = cancelledAt ?? billing?.cancelAt ?? billing?.currentPeriodEnd ?? null;
  const showPending   = !cancelPending && !!billing?.pendingTier && !!billing?.pendingEffectiveAt;
  const canResume     = isDodoSub && !!billing?.canResume;

  return (
    <>
      {/* Noise */}
      <div
        aria-hidden="true"
        style={{
          position:        'fixed',
          inset:           0,
          zIndex:          9998,
          pointerEvents:   'none',
          backgroundImage: NOISE_BG,
          backgroundRepeat:'repeat',
          opacity:         0.28,
        }}
      />

      <div dir={isHe ? 'rtl' : 'ltr'} style={{ backgroundColor: EARTH, minHeight: '100vh', position: 'relative', zIndex: 0 }}>
        <div style={{ maxWidth: '900px', margin: '0 auto', padding: '28px 16px 60px', display: 'flex', flexDirection: 'column', gap: '16px' }}>

          {/* Page title */}
          <h1 style={{
            fontFamily: isHe ? FRANK : EN_HEADING,
            fontWeight: 700,
            fontSize:   '2rem',
            color:      GOLD,
            margin:     '0 0 4px',
            lineHeight: 1.1,
          }}>
            {t('title')}
          </h1>

          {/* Back from the checkout: the REAL payment status (never "received" for a failed payment) */}
          <CheckoutReturnBanner
            onSucceeded={async () => { await loadProfile(); await refreshBilling(); }}
            successText={kind => kind === 'pack'
              ? tc('webCheckout.success.packConfirmed')
              : WEB_CHECKOUT_ENABLED ? tc('webCheckout.success.confirmed', { name: tierName }) : t('status.success', { name: tierName })}
            fallbackPath="/pricing"
          />
          {WEB_CHECKOUT_ENABLED && status === 'upgradeSettling' && (
            <div style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.25)',
              backgroundColor: 'rgba(0,229,195,0.07)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           GOLD,
            }}>
              {tc('webCheckout.success.upgradeSettling')}
            </div>
          )}
          {status === 'upgraded' && (
            <div style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.4)',
              backgroundColor: 'rgba(74,156,104,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           SAGE,
            }}>
              {t('status.upgraded', { name: tierName })}
            </div>
          )}
          {showPending && billing && (
            <div style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.25)',
              backgroundColor: 'rgba(9,20,16,0.4)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           `${PARCH}CC`,
              display:         'flex',
              flexDirection:   'column',
              gap:             '10px',
            }}>
              <span>
                {t('status.downgradeScheduled', {
                  name: tierDisplayName(billing.pendingTier, i18n.language),
                  date: fmtDate(billing.pendingEffectiveAt!),
                })}
              </span>
              {keepError && <span role="alert" style={{ color: '#f87171', fontSize: '13px' }}>{keepError}</span>}
              <div>
                <button
                  onClick={handleKeepPlan}
                  disabled={keepBusy}
                  style={{
                    padding: '8px 18px', borderRadius: '8px',
                    border: `1px solid ${GOLD}55`, backgroundColor: 'transparent', color: GOLD,
                    fontFamily: isHe ? FRANK : EN_HEADING, fontSize: '14px', fontWeight: 600,
                    cursor: keepBusy ? 'default' : 'pointer', opacity: keepBusy ? 0.7 : 1,
                  }}
                >
                  {keepBusy ? '...' : tc('webCheckout.billing.keepPlan', { name: tierName })}
                </button>
              </div>
            </div>
          )}
          {keptName && !showPending && !cancelPending && (
            <div role="status" style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.4)',
              backgroundColor: 'rgba(74,156,104,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           SAGE,
            }}>
              {tc('webCheckout.billing.keepPlanDone', { name: keptName })}
            </div>
          )}
          {status === 'cancelled' && (
            <div style={{
              ...cardStyle(),
              border:          `1px solid ${CLAY}55`,
              backgroundColor: 'rgba(155,122,72,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           `${PARCH}CC`,
            }}>
              {t('status.cancelled', { name: tierName })}
            </div>
          )}
          {cancelPending && cancelDate && (
            <div style={{
              ...cardStyle(),
              border:          `1px solid ${CLAY}55`,
              backgroundColor: 'rgba(155,122,72,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           `${PARCH}CC`,
              display:         'flex',
              flexDirection:   'column',
              gap:             '10px',
            }}>
              <span>{t('status.cancelledAt', { date: fmtDate(cancelDate) })}</span>
              {resumeError && <span role="alert" style={{ color: '#f87171', fontSize: '13px' }}>{resumeError}</span>}
              {canResume && (
                <div>
                  <button
                    onClick={handleResume}
                    disabled={resumeBusy}
                    style={{
                      padding: '8px 18px', borderRadius: '8px', border: 'none',
                      backgroundColor: GOLD, color: EARTH,
                      fontFamily: isHe ? FRANK : EN_HEADING, fontSize: '14px', fontWeight: 600,
                      cursor: resumeBusy ? 'default' : 'pointer', opacity: resumeBusy ? 0.7 : 1,
                    }}
                  >
                    {resumeBusy ? '...' : tc('webCheckout.billing.resume')}
                  </button>
                </div>
              )}
            </div>
          )}
          {resumedAt && !cancelPending && (
            <div role="status" style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.4)',
              backgroundColor: 'rgba(74,156,104,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           SAGE,
            }}>
              {tc('webCheckout.billing.resumed', { date: fmtDate(resumedAt) })}
            </div>
          )}

          {/* Current plan */}
          <div style={cardStyle(true)}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <p style={{ fontFamily: EN_HEADING, fontSize: '11px', fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase', color: `${PARCH}44`, margin: '0 0 4px' }}>
                  {t('currentPlan')}
                </p>
                <h2 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 700, fontSize: '26px', color: GOLD, margin: 0 }}>
                  {tierName}
                </h2>
              </div>
              <span style={{
                fontFamily: PLAYFAIR,
                fontStyle:  'italic',
                fontSize:   '18px',
                color:      monthlyPrice ? PARCH : `${PARCH}44`,
              }}>
                {monthlyPrice ? `₪${monthlyPrice}${t('perMonth')}` : t('free')}
              </span>
            </div>
            {(isDodoSub || isPlaySub) && billing && (
              <div style={{
                display: 'flex', flexWrap: 'wrap', gap: '6px 16px', margin: '-6px 0 16px',
                fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}AA`,
              }}>
                <span>
                  {tc('webCheckout.billing.billedThrough')}{' '}
                  <strong style={{ color: PARCH }}>
                    {isDodoSub ? tc('webCheckout.billing.providerWebsite') : tc('webCheckout.billing.providerPlay')}
                  </strong>
                  {billing.interval === 'monthly' || billing.interval === 'yearly'
                    ? ` · ${tc(`webCheckout.billing.interval_${billing.interval}`)}`
                    : ''}
                </span>
                {billing.currentPeriodEnd && (
                  <span>
                    {billing.cancelAtPeriodEnd || billing.status === 'cancelled'
                      ? tc('webCheckout.billing.endsOn', { date: fmtDate(billing.currentPeriodEnd) })
                      : tc('webCheckout.billing.renewsOn', { date: fmtDate(billing.currentPeriodEnd) })}
                  </span>
                )}
              </div>
            )}
            <ul style={{ display: 'flex', flexDirection: 'column', gap: '8px', margin: 0, padding: 0, listStyle: 'none' }}>
              {features.map(f => (
                <li key={f} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}CC` }}>
                  <span style={{ color: SAGE, flexShrink: 0 }}>✓</span>
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {/* Website subscriber: change plan (upgrade now / downgrade at period end) */}
          {isDodoSub && (
            <div style={cardStyle()}>
              <h3 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '18px', color: PARCH, margin: '0 0 6px' }}>
                {tc('webCheckout.billing.changePlanTitle')}
              </h3>
              <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}66`, margin: '0 0 16px', lineHeight: 1.6 }}>
                {tc('webCheckout.billing.changePlanDesc')}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {nextTier && (
                  <button
                    onClick={() => openUpgradeModal('billing_page', billing?.interval === 'yearly' ? 'annual' : 'monthly', nextTier)}
                    style={{
                      flex: '1 1 160px', padding: '12px', borderRadius: '8px', border: 'none',
                      backgroundColor: GOLD, color: EARTH, cursor: 'pointer',
                      fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '15px',
                    }}
                  >
                    {tc('webCheckout.billing.upgrade')}
                  </button>
                )}
                {tier !== 'gardener_pro' && (
                  <button
                    onClick={() => openUpgradeModal('billing_page', billing?.interval === 'yearly' ? 'annual' : 'monthly', null)}
                    style={{
                      flex: '1 1 160px', padding: '12px', borderRadius: '8px',
                      border: `1px solid ${GOLD}55`, backgroundColor: 'transparent', color: GOLD, cursor: 'pointer',
                      fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '15px',
                    }}
                  >
                    {tc('webCheckout.billing.downgrade')}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Google Play subscriber: managed in Google Play */}
          {isPlaySub && billing && (
            <div style={cardStyle()}>
              <h3 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '16px', color: PARCH, margin: '0 0 6px' }}>
                {tc('webCheckout.billing.playManagedTitle')}
              </h3>
              <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}88`, margin: '0 0 14px', lineHeight: 1.6 }}>
                {tc('webCheckout.billing.playManagedDesc')}
              </p>
              <a
                href={billing.playManageUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-block', padding: '10px 20px', borderRadius: '8px',
                  border: `1px solid ${GOLD}55`, color: GOLD, textDecoration: 'none',
                  fontFamily: EN_HEADING, fontSize: '13px', fontWeight: 500,
                }}
              >
                {tc('webCheckout.billing.playManagedLink')}
              </a>
            </div>
          )}

          {/* Upgrade */}
          {nextTier && !isDodoSub && !isPlaySub && (
            <div style={cardStyle()}>
              <h3 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '18px', color: PARCH, margin: '0 0 6px' }}>
                {t('upgradeTitle', { name: nextName })}
              </h3>
              <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}66`, margin: '0 0 16px' }}>
                {t('upgradeDesc')}
              </p>
              {!WEB_CHECKOUT_ENABLED ? (
                <GooglePlayButton fullWidth />
              ) : (
              <button
                onClick={() => navigate('/pricing')}
                style={{
                  width:           '100%',
                  padding:         '13px',
                  borderRadius:    '8px',
                  border:          'none',
                  backgroundColor: GOLD,
                  fontFamily:      isHe ? FRANK : EN_HEADING,
                  fontWeight:      600,
                  fontSize:        '15px',
                  color:           EARTH,
                  cursor:          'pointer',
                  transition:      'filter 0.2s',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.1)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.filter = 'none'; }}
              >
                {t('upgradeCta')}
              </button>
              )}
              {WEB_CHECKOUT_ENABLED && (
                <div style={{ marginTop: '10px', textAlign: 'center' }}><AppAltLink /></div>
              )}
            </div>
          )}

          {/* Website subscriber: payment method & invoices (Dodo customer portal) */}
          {isDodoSub && billing?.canManagePayment && (
            <div style={cardStyle()}>
              <h3 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '16px', color: PARCH, margin: '0 0 6px' }}>
                {tc('webCheckout.billing.managePaymentTitle')}
              </h3>
              <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}66`, margin: '0 0 14px' }}>
                {tc('webCheckout.billing.managePaymentDesc')}
              </p>
              {portalError && (
                <p role="alert" style={{ fontFamily: EN_HEADING, fontSize: '13px', color: '#f87171', margin: '0 0 10px' }}>
                  {portalError}
                </p>
              )}
              <button
                onClick={openPortal}
                disabled={portalBusy}
                style={{
                  padding: '10px 20px', borderRadius: '8px',
                  border: `1px solid ${GOLD}55`, backgroundColor: 'transparent', color: GOLD,
                  fontFamily: EN_HEADING, fontSize: '13px', fontWeight: 500,
                  cursor: portalBusy ? 'default' : 'pointer', opacity: portalBusy ? 0.7 : 1,
                }}
              >
                {portalBusy ? '...' : tc('webCheckout.billing.managePayment')}
              </button>
            </div>
          )}

          {/* Manage subscription (legacy portal URL from /api/billing/status; not returned for Dodo — see the payment-details card) */}
          {portalUrl && (
            <div style={cardStyle()}>
              <h3 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '16px', color: PARCH, margin: '0 0 6px' }}>
                {t('manage.title')}
              </h3>
              <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}66`, margin: '0 0 14px' }}>
                {t('manage.desc')}
              </p>
              <a
                href={portalUrl}
                target="_blank"
                rel="noreferrer"
                style={{
                  display:         'inline-block',
                  padding:         '10px 20px',
                  borderRadius:    '8px',
                  border:          `1px solid ${GOLD}55`,
                  backgroundColor: 'transparent',
                  fontFamily:      EN_HEADING,
                  fontSize:        '13px',
                  fontWeight:      500,
                  color:           GOLD,
                  textDecoration:  'none',
                  transition:      'background-color 0.15s',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(0,229,195,0.1)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
              >
                {t('manage.button')}
              </a>
            </div>
          )}

          {/* Cancel */}
          {tier !== 'free' && !cancelPending &&
            (!WEB_CHECKOUT_ENABLED || isDodoSub) && (
            <div id="cancel-subscription" style={cardStyle()}>
              <h3 style={{ fontFamily: isHe ? FRANK : EN_HEADING, fontWeight: 600, fontSize: '16px', color: PARCH, margin: '0 0 6px' }}>
                {t('cancel.title')}
              </h3>
              <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: `${PARCH}66`, margin: '0 0 14px' }}>
                {t('cancel.desc')}
              </p>

              {!showCancelConfirm ? (
                <button
                  onClick={() => setShowCancelConfirm(true)}
                  style={{
                    fontFamily:      EN_HEADING,
                    fontSize:        '13px',
                    fontWeight:      500,
                    padding:         '7px 18px',
                    borderRadius:    '8px',
                    border:          `1px solid ${CLAY}55`,
                    backgroundColor: 'transparent',
                    color:           CLAY,
                    cursor:          'pointer',
                    transition:      'background-color 0.15s',
                  }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'rgba(155,122,72,0.12)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent'; }}
                >
                  {t('cancel.button')}
                </button>
              ) : (
                <div style={{
                  padding:         '16px',
                  borderRadius:    '10px',
                  backgroundColor: 'rgba(192,57,43,0.1)',
                  border:          '1px solid rgba(192,57,43,0.25)',
                  display:         'flex',
                  flexDirection:   'column',
                  gap:             '12px',
                }}>
                  <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: PARCH, margin: 0 }}>
                    {t('cancel.confirm')}
                  </p>
                  {cancelError && (
                    <p style={{ fontFamily: EN_HEADING, fontSize: '13px', color: '#f87171', margin: 0 }}>
                      {cancelError}
                    </p>
                  )}
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <button
                      onClick={() => setShowCancelConfirm(false)}
                      style={{
                        flex:            1,
                        padding:         '9px',
                        borderRadius:    '8px',
                        border:          '1px solid rgba(0,229,195,0.2)',
                        backgroundColor: 'transparent',
                        fontFamily:      EN_HEADING,
                        fontSize:        '13px',
                        color:           `${PARCH}77`,
                        cursor:          'pointer',
                      }}
                    >
                      {t('cancel.no')}
                    </button>
                    <button
                      onClick={handleCancel}
                      disabled={cancelling}
                      style={{
                        flex:            1,
                        padding:         '9px',
                        borderRadius:    '8px',
                        border:          'none',
                        backgroundColor: '#C0372A',
                        fontFamily:      isHe ? FRANK : EN_HEADING,
                        fontWeight:      600,
                        fontSize:        '13px',
                        color:           '#fff',
                        cursor:          cancelling ? 'default' : 'pointer',
                        opacity:         cancelling ? 0.7 : 1,
                      }}
                    >
                      {cancelling ? '...' : t('cancel.yes')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>
      </div>
    </>
  );
}
