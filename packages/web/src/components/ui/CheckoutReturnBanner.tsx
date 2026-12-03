import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../stores/authStore';
import { EN_HEADING } from '../../styles/fonts';
import { useCheckoutErrorText } from './WebCheckoutExtras';
import {
  readCheckoutReturn,
  clearCheckoutReturnParams,
  waitForCheckoutResult,
  readPendingCheckout,
  clearPendingCheckout,
  startPackCheckout,
  startSubscriptionCheckout,
} from '../../utils/webCheckout';

const GOLD  = '#00e5c3';
const SAGE  = '#4A9C68';
const PARCH = '#b0cfbf';
const RED   = '#f87171';

type Phase =
  | { phase: 'checking'; processing: boolean }
  | { phase: 'succeeded'; kind: 'subscription' | 'pack' | null }
  | { phase: 'failed'; reason: 'failed' | 'cancelled' }
  | { phase: 'unconfirmed'; paid: boolean };

interface Props {
  /** Runs once the purchase is confirmed (reload profile / credits / status). */
  onSucceeded:  () => Promise<void> | void;
  /** Success line for the purchase kind (null = unknown). */
  successText:  (kind: 'subscription' | 'pack' | null) => string;
  /** Where "try again" goes when the checkout cannot be restarted directly. */
  fallbackPath: string;
  style?:       CSSProperties;
}

/**
 * Back from the Dodo hosted checkout (?payment_id=…): asks the API for the REAL
 * payment status and shows success only for a payment that succeeded AND is
 * recorded in our DB; a clear failure with "try again" for failed / cancelled;
 * keeps polling while it is processing. Renders nothing on a normal visit.
 */
export function CheckoutReturnBanner({ onSucceeded, successText, fallbackPath, style }: Props) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const errorText = useCheckoutErrorText();
  const [searchParams] = useSearchParams();
  const { session } = useAuthStore();
  const [ret] = useState(() => readCheckoutReturn(searchParams));
  const [state, setState] = useState<Phase | null>(ret ? { phase: 'checking', processing: false } : null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const onSucceededRef = useRef(onSucceeded);
  onSucceededRef.current = onSucceeded;

  useEffect(() => {
    const token = session?.access_token;
    if (!ret || !token) return;
    let cancelled = false;
    setState({ phase: 'checking', processing: false });
    waitForCheckoutResult(token, ret, () => cancelled, paid => {
      if (!cancelled) setState({ phase: 'checking', processing: !paid });
    }).then(async outcome => {
      if (cancelled) return;
      clearCheckoutReturnParams();
      if (outcome.result === 'succeeded') {
        await onSucceededRef.current();
        clearPendingCheckout();
        setState({ phase: 'succeeded', kind: outcome.kind });
      } else if (outcome.result === 'failed') {
        setState({ phase: 'failed', reason: outcome.reason }); // pending checkout kept for "try again"
      } else {
        setState({ phase: 'unconfirmed', paid: outcome.paid });
      }
    });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.access_token]);

  if (!state || !session) return null;

  const retry = async () => {
    const token = session?.access_token;
    if (!token || retrying) return;
    const pending = readPendingCheckout();
    if (!pending) { navigate(fallbackPath); return; }
    setRetrying(true);
    setRetryError(null);
    const result = pending.kind === 'pack'
      ? await startPackCheckout(token, pending.target)
      : await startSubscriptionCheckout(token, pending.target, pending.interval ?? 'monthly');
    if (result.type === 'redirect') return; // leaving for the checkout page
    setRetrying(false);
    if (result.type === 'error') setRetryError(errorText(result.code, result.message));
    else navigate(fallbackPath);
  };

  const box = (border: string, bg: string, color: string): CSSProperties => ({
    border, backgroundColor: bg, color,
    borderRadius: '12px', padding: '14px 20px',
    fontFamily: EN_HEADING, fontSize: '14px', lineHeight: 1.6,
    ...style,
  });

  if (state.phase === 'checking') {
    return (
      <div role="status" style={{ ...box('1px solid rgba(0,229,195,0.25)', 'rgba(0,229,195,0.07)', GOLD), display: 'flex', alignItems: 'center', gap: '10px' }}>
        <span style={{ animation: 'checkout-spin 1s linear infinite', display: 'inline-block' }}>⟳</span>
        {state.processing ? t('webCheckout.result.processing') : t('webCheckout.success.polling')}
        <style>{`@keyframes checkout-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (state.phase === 'succeeded') {
    return (
      <div role="status" style={box('1px solid rgba(0,229,195,0.4)', 'rgba(74,156,104,0.15)', SAGE)}>
        {successText(state.kind)}
      </div>
    );
  }

  if (state.phase === 'failed') {
    return (
      <div role="alert" style={{ ...box('1px solid rgba(248,113,113,0.4)', 'rgba(192,57,43,0.12)', PARCH), display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <strong style={{ color: RED, fontSize: '15px' }}>{t('webCheckout.result.failedTitle')}</strong>
        <span>{state.reason === 'cancelled' ? t('webCheckout.result.cancelled') : t('webCheckout.result.failed')}</span>
        {retryError && <span style={{ color: RED, fontSize: '13px' }}>{retryError}</span>}
        <div>
          <button
            onClick={retry}
            disabled={retrying}
            style={{
              padding: '9px 22px', borderRadius: '8px', border: 'none',
              backgroundColor: GOLD, color: '#050d0a',
              fontFamily: EN_HEADING, fontSize: '14px', fontWeight: 600,
              cursor: retrying ? 'default' : 'pointer', opacity: retrying ? 0.7 : 1,
            }}
          >
            {retrying ? t('webCheckout.redirecting') : t('webCheckout.result.tryAgain')}
          </button>
        </div>
      </div>
    );
  }

  // Unconfirmed: paid but not recorded yet, or still processing when time ran out.
  const pendingKind = readPendingCheckout()?.kind;
  return (
    <div role="status" style={box('1px solid rgba(155,122,72,0.35)', 'rgba(155,122,72,0.15)', `${PARCH}CC`)}>
      {state.paid
        ? (pendingKind === 'pack' ? t('webCheckout.success.packPending') : t('webCheckout.success.pending'))
        : t('webCheckout.result.notConfirmed')}
    </div>
  );
}
