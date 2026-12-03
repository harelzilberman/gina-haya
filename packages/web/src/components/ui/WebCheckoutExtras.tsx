import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { GOOGLE_PLAY_URL } from '@gina-haya/shared';
import { EN_HEADING } from '../../styles/fonts';
import type { CheckoutErrorCode } from '../../utils/webCheckout';

const MUTED = 'rgba(176,207,191,0.6)';
const LINK  = '#00e5c3';

/**
 * Small secondary "Or get it in the app" link to Google Play, shown next to the
 * website Subscribe / Buy buttons while web checkout is on.
 */
export function AppAltLink({ style }: { style?: CSSProperties }) {
  const { t } = useTranslation('common');
  return (
    <a
      href={GOOGLE_PLAY_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={t('playCheckout.ariaLabel')}
      style={{
        display: 'inline-block',
        fontFamily: EN_HEADING,
        fontSize: '12px',
        color: LINK,
        textDecoration: 'underline',
        textUnderlineOffset: '2px',
        ...style,
      }}
    >
      {t('webCheckout.orInApp')}
    </a>
  );
}

/** "Payment is processed securely by Dodo Payments…" line for under checkout buttons. */
export function ProviderNote({ style }: { style?: CSSProperties }) {
  const { t } = useTranslation('common');
  return (
    <p style={{
      fontFamily: EN_HEADING,
      fontSize: '11px',
      lineHeight: 1.5,
      color: MUTED,
      margin: 0,
      textAlign: 'center',
      ...style,
    }}>
      {t('webCheckout.providerNote')}
    </p>
  );
}

/** Provider note + app link, stacked and centred. */
export function CheckoutFooter({ style }: { style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', marginTop: '10px', ...style }}>
      <ProviderNote />
      <AppAltLink />
    </div>
  );
}

/**
 * Translated text for a checkout error. A generic error that came with the
 * API's / payment provider's own reason shows that reason.
 */
export function useCheckoutErrorText() {
  const { t } = useTranslation('common');
  return (code: CheckoutErrorCode, message?: string) =>
    code === 'has_play_subscription' ? t('webCheckout.errors.hasPlaySubscription')
    : code === 'unavailable'         ? t('webCheckout.errors.unavailable')
    : code === 'already_on_plan'     ? t('webCheckout.errors.alreadyOnPlan')
    : message                        ? t('webCheckout.errors.withReason', { reason: message })
    :                                  t('webCheckout.errors.generic');
}
