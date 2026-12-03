import { useEffect, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { getLimits } from '@gina-haya/shared';
import { useAuthStore } from '../stores/authStore';
import { useTier } from '../hooks/useTier';
import { api } from '../api/client';
import { EN_HEADING } from '../styles/fonts';
import { WEB_CHECKOUT_ENABLED } from '../config/checkout';
import { GooglePlayButton } from '../components/ui/GooglePlayButton';
import { AppAltLink } from '../components/ui/WebCheckoutExtras';
import { useUpgradeModalStore } from '../stores/upgradeModalStore';
import {
  pollBillingStatus,
  readPendingCheckout,
  clearPendingCheckout,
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
  const navigate = useNavigate();

  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelling,        setCancelling]        = useState(false);
  const [cancelledAt,       setCancelledAt]       = useState<string | null>(null);
  const [cancelError,       setCancelError]       = useState<string | null>(null);
  const [portalUrl,         setPortalUrl]         = useState<string | null>(null);
  const [pendingTier,       setPendingTier]       = useState<string | null>(null);
  const [pendingAt,         setPendingAt]         = useState<string | null>(null);

  // Website checkout state (only used while WEB_CHECKOUT_ENABLED is on)
  const [billing,      setBilling]      = useState<BillingStatus | null>(null);
  const [portalBusy,   setPortalBusy]   = useState(false);
  const [portalError,  setPortalError]  = useState<string | null>(null);

  // Polling state for post-payment tier refresh
  const [polling,      setPolling]      = useState(status === 'success');
  const [pollTimedOut, setPollTimedOut] = useState(false);
  const pollCancelled = useRef(false);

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

  useEffect(() => {
    function clearParam() {
      const url = new URL(window.location.href);
      url.searchParams.delete('status');
      window.history.replaceState({}, '', url.toString());
    }

    if (status !== 'success') {
      if (status) clearParam();
      return;
    }

    // Back from the Dodo checkout: poll /api/billing/status (every 2 s, up to ~20 s)
    // until the webhook has granted the plan that was bought.
    if (!session?.access_token) return;
    const pending = readPendingCheckout();
    const target = pending?.kind === 'subscription' ? pending.target : null;
    pollCancelled.current = false;
    pollBillingStatus(
      session.access_token,
      s => (target ? s.tier === target : s.tier !== 'free'),
      () => pollCancelled.current,
    ).then(async confirmed => {
      if (pollCancelled.current) return;
      await loadProfile();
      if (confirmed) setBilling(confirmed);
      clearPendingCheckout();
      setPolling(false);
      setPollTimedOut(!confirmed);
      clearParam();
    });

    return () => { pollCancelled.current = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  // Billing status: pending downgrade, and (website checkout on) provider,
  // renewal / end date and payment-portal availability.
  useEffect(() => {
    if (!session?.access_token || tier === 'free') return;
    api.get<BillingStatus & { portalUrl?: string | null }>('/api/billing/status', session.access_token)
      .then(data => {
        if (data.portalUrl) setPortalUrl(data.portalUrl);
        setPendingTier(data.pendingTier ?? null);
        setPendingAt(data.pendingEffectiveAt ?? null);
        setBilling(data);
      })
      .catch(() => { /* non-fatal */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token, tier]);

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
        setShowCancelConfirm(false);
      }
    } catch {
      setCancelError(t('cancel.error'));
    } finally {
      setCancelling(false);
    }
  };

  const tierFeatures = isHe ? TIER_FEATURES_HE : TIER_FEATURES_EN;
  const tierName  = isHe ? getLimits(tier).displayNameHe : t(`tierNames.${tier}`, { defaultValue: tier });
  const features  = tierFeatures[tier] ?? [];
  const nextTier  = canUpgradeTo;
  const nextName  = nextTier
    ? (isHe ? getLimits(nextTier).displayNameHe : t(`tierNames.${nextTier}`, { defaultValue: nextTier }))
    : null;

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

          {/* Status banners */}
          {polling && (
            <div style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.25)',
              backgroundColor: 'rgba(0,229,195,0.07)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           GOLD,
              display:         'flex',
              alignItems:      'center',
              gap:             '10px',
            }}>
              <span style={{ animation: 'spin 1s linear infinite', display: 'inline-block' }}>⟳</span>
              {t('status.polling')}
              <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
            </div>
          )}
          {!polling && pollTimedOut && (
            <div style={{
              ...cardStyle(),
              border:          `1px solid ${CLAY}55`,
              backgroundColor: 'rgba(155,122,72,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           `${PARCH}CC`,
            }}>
              {WEB_CHECKOUT_ENABLED ? tc('webCheckout.success.pending') : t('status.pollTimedOut')}
            </div>
          )}
          {!polling && !pollTimedOut && tier !== 'free' && status === 'success' && (
            <div style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.4)',
              backgroundColor: 'rgba(74,156,104,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           SAGE,
            }}>
              {WEB_CHECKOUT_ENABLED ? tc('webCheckout.success.confirmed', { name: tierName }) : t('status.success', { name: tierName })}
            </div>
          )}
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
          {pendingTier && pendingAt && (
            <div style={{
              ...cardStyle(),
              border:          '1px solid rgba(0,229,195,0.25)',
              backgroundColor: 'rgba(9,20,16,0.4)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           `${PARCH}CC`,
            }}>
              {t('status.downgradeScheduled', {
                name: isHe ? getLimits(pendingTier).displayNameHe : t(`tierNames.${pendingTier}`, { defaultValue: pendingTier }),
                date: new Date(pendingAt).toLocaleDateString(isHe ? 'he-IL' : 'en-US'),
              })}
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
          {cancelledAt && (
            <div style={{
              ...cardStyle(),
              border:          `1px solid ${CLAY}55`,
              backgroundColor: 'rgba(155,122,72,0.15)',
              fontFamily:      EN_HEADING,
              fontSize:        '14px',
              color:           `${PARCH}CC`,
            }}>
              {t('status.cancelledAt', {
                date: new Date(cancelledAt).toLocaleDateString(isHe ? 'he-IL' : 'en-US'),
              })}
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
          {tier !== 'free' && !cancelledAt &&
            (!WEB_CHECKOUT_ENABLED || (isDodoSub && !billing?.cancelAtPeriodEnd)) && (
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
