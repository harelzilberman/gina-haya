import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTrackerStore, type CheckinResult, type TrackerTask } from '../stores/trackerStore';
import { useGardenStore } from '../stores/gardenStore';
import { TrackerCard } from '../components/tracker/TrackerCard';
import { NewTrackerModal } from '../components/tracker/NewTrackerModal';
import { PhotoUpload } from '../components/tracker/PhotoUpload';
import { AnalysisResult } from '../components/tracker/AnalysisResult';
import { TaskApprovalModal } from '../components/tracker/TaskApprovalModal';
import { UpgradeBanner } from '../components/upgrade/UpgradeBanner';
import { usePlanLimit } from '../hooks/usePlanLimit';
import { EN_HEADING } from '../styles/fonts';
import { WEB_CHECKOUT_ENABLED } from '../config/checkout';
import { GooglePlayButton } from '../components/ui/GooglePlayButton';
import { AppAltLink } from '../components/ui/WebCheckoutExtras';
import { TIER_PRICING } from '@gina-haya/shared';

const GP_PRICE = TIER_PRICING.gardener_pro.monthly;

const EARTH = '#050d0a';
const GOLD  = '#00e5c3';
const PARCH = '#b0cfbf';
const FRANK = '"Frank Ruhl Libre", Georgia, serif';

export function TrackerPage() {
  const { t, i18n } = useTranslation('tracker');
  const isHe = i18n.language === 'he';
  const navigate = useNavigate();
  const { trackers, isLoading, loadTrackers, updateTrackerName } = useTrackerStore();
  const { loadGardens } = useGardenStore();
  const { tier, limits } = usePlanLimit();

  const [showNewTracker, setShowNewTracker] = useState(false);
  const [photoUploadTrackerId, setPhotoUploadTrackerId] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<CheckinResult | null>(null);
  const [analysisAutoIdentified, setAnalysisAutoIdentified] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<{ trackerId: string; tasks: TrackerTask[] } | null>(null);

  const maxTrackers = limits.maxTrackers;
  const trackerCount = trackers.length;
  const atLimit = maxTrackers !== null && trackerCount >= maxTrackers;

  useEffect(() => {
    loadTrackers();
    loadGardens();
  }, []);

  function handleAnalysisComplete(result: CheckinResult) {
    setPhotoUploadTrackerId(null);
    setAnalysisAutoIdentified(false);
    setAnalysisResult(result);
  }

  const photoTracker = photoUploadTrackerId
    ? trackers.find(tr => tr.id === photoUploadTrackerId)
    : null;

  const trackerCountLabel = maxTrackers !== null
    ? (atLimit
        ? t('trackerCountUpgrade', { count: trackerCount, max: maxTrackers })
        : t('trackerCount', { count: trackerCount, max: maxTrackers }))
    : t('trackerCountUnlimited', { count: trackerCount });

  return (
    <div
      dir={isHe ? 'rtl' : 'ltr'}
      style={{
        minHeight: '100vh',
        backgroundColor: EARTH,
        padding: '32px 24px 80px',
        fontFamily: EN_HEADING,
      }}
    >
      <div style={{ maxWidth: '900px', margin: '0 auto' }}>

        {/* Page header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '28px',
          flexWrap: 'wrap',
          gap: '12px',
        }}>
          <div>
            <h1 style={{ fontFamily: FRANK, fontSize: '32px', color: GOLD, margin: '0 0 6px' }}>
              {t('title')}
            </h1>
            <p style={{ fontFamily: EN_HEADING, fontSize: '14px', color: 'rgba(176,207,191,0.55)', margin: 0 }}>
              {t('subtitle')}
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
            {/* Tier indicator */}
            <p style={{ fontFamily: EN_HEADING, fontSize: '12px', color: 'rgba(176,207,191,0.45)', margin: 0 }}>
              {trackerCountLabel}
            </p>

            {/* Add tracker button or upgrade CTA */}
            {atLimit && !WEB_CHECKOUT_ENABLED ? (
              <GooglePlayButton compact />
            ) : atLimit ? (
              <button
                onClick={() => navigate('/pricing')}
                style={{
                  fontFamily: FRANK, fontSize: '15px', fontWeight: 700,
                  color: EARTH, backgroundColor: GOLD,
                  border: 'none', borderRadius: '8px',
                  padding: '10px 20px', cursor: 'pointer',
                  transition: 'filter 0.2s', whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.1)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.filter = 'none'; }}
              >
                {isHe ? 'שדרג למעקבים נוספים 🌿' : 'Upgrade for more trackers 🌿'}
              </button>
            ) : (
              <button
                onClick={() => setShowNewTracker(true)}
                style={{
                  fontFamily: FRANK, fontSize: '15px', fontWeight: 700,
                  color: EARTH, backgroundColor: GOLD,
                  border: 'none', borderRadius: '8px',
                  padding: '10px 20px', cursor: 'pointer',
                  transition: 'filter 0.2s', whiteSpace: 'nowrap',
                }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.1)'; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.filter = 'none'; }}
              >
                {t('addButton')}
              </button>
            )}
          </div>
        </div>

        {/* Usage banner */}
        {maxTrackers !== null && (
          <UpgradeBanner
            type="trackers"
            current={trackerCount}
            limit={maxTrackers}
            tier={tier}
          />
        )}

        {/* Content */}
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <div style={{ fontSize: '48px', marginBottom: '16px' }} className="animate-pulse">🌱</div>
            <p style={{ fontFamily: EN_HEADING, fontSize: '14px', color: 'rgba(176,207,191,0.45)' }}>
              {t('loading')}
            </p>
          </div>
        ) : trackers.length === 0 ? (
          /* Empty state */
          <div style={{
            textAlign: 'center',
            padding: '80px 24px',
            border: '1px dashed rgba(0,229,195,0.2)',
            borderRadius: '16px',
            backgroundColor: 'rgba(9,20,16,0.3)',
          }}>
            <div style={{ fontSize: '64px', marginBottom: '20px' }}>🌱</div>
            <h2 style={{ fontFamily: FRANK, fontSize: '22px', color: GOLD, marginBottom: '12px' }}>
              {t('empty.title')}
            </h2>
            <p style={{ fontFamily: EN_HEADING, fontSize: '15px', color: 'rgba(176,207,191,0.6)', marginBottom: '28px', lineHeight: 1.7, maxWidth: '400px', margin: '0 auto 28px' }}>
              {t('empty.desc')}
            </p>
            <button
              onClick={() => setShowNewTracker(true)}
              style={{
                fontFamily: FRANK, fontSize: '16px', fontWeight: 700,
                color: EARTH, backgroundColor: GOLD,
                border: 'none', borderRadius: '8px',
                padding: '12px 28px', cursor: 'pointer',
                transition: 'filter 0.2s',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.1)'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.filter = 'none'; }}
            >
              {t('empty.cta')}
            </button>
          </div>
        ) : (
          <>
            {/* Tracker grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
              gap: '16px',
              marginBottom: atLimit ? '24px' : 0,
            }}>
              {trackers.map(tracker => (
                <TrackerCard
                  key={tracker.id}
                  tracker={tracker}
                  onAddCheckin={(id) => setPhotoUploadTrackerId(id)}
                  onDeleted={() => {/* optimistic update already done in store */}}
                />
              ))}
            </div>

            {/* Upsell card when at tracker limit */}
            {atLimit && (
              <div style={{
                textAlign: 'center', padding: '32px 24px',
                border: '1px dashed rgba(0,229,195,0.25)',
                borderRadius: '16px',
                backgroundColor: 'rgba(9,20,16,0.3)',
              }}>
                <img
                  src="/chupchu_thinking.png"
                  alt=""
                  width={80}
                  style={{ marginBottom: '16px', opacity: 0.9 }}
                  onError={e => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
                />
                <h3 style={{ fontFamily: FRANK, fontSize: '18px', color: GOLD, margin: '0 0 10px' }}>
                  {isHe ? 'רוצה לעקוב אחר עוד צמחים?' : 'Want to track more plants?'}
                </h3>
                <p style={{ fontFamily: EN_HEADING, fontSize: '14px', color: `${PARCH}99`, margin: '0 0 20px', lineHeight: 1.6 }}>
                  {isHe
                    ? `שדרג את התכנית כדי לעקוב אחר צמחים נוספים — החל מ-₪${GP_PRICE} לחודש`
                    : `Upgrade your plan to track more plants — from ₪${GP_PRICE}/mo`}
                </p>
                {!WEB_CHECKOUT_ENABLED ? (
                  <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '12px' }}>
                    <GooglePlayButton />
                  </div>
                ) : (
                <button
                  onClick={() => navigate('/pricing')}
                  style={{
                    fontFamily: FRANK, fontSize: '15px', fontWeight: 700,
                    color: EARTH, backgroundColor: GOLD,
                    border: 'none', borderRadius: '8px',
                    padding: '11px 28px', cursor: 'pointer',
                    transition: 'filter 0.2s', marginBottom: '12px',
                    display: 'block', margin: '0 auto 12px',
                  }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.filter = 'brightness(1.1)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.filter = 'none'; }}
                >
                  {isHe ? 'שדרג עכשיו 🌿' : 'Upgrade now 🌿'}
                </button>
                )}
                {WEB_CHECKOUT_ENABLED && (
                  <div style={{ marginBottom: '12px' }}><AppAltLink /></div>
                )}
                <p style={{ fontFamily: EN_HEADING, fontSize: '12px', color: `${PARCH}60`, margin: 0 }}>
                  {isHe
                    ? (<>או <a href="/shop" style={{ color: GOLD }}>רכוש חבילת מעקבים בחנות — החל מ-₪12</a></>)
                    : (<>or <a href="/shop" style={{ color: GOLD }}>buy a tracker pack in the shop — from ₪12</a></>)}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Modals */}
      {showNewTracker && (
        <NewTrackerModal
          onClose={() => setShowNewTracker(false)}
          onCreated={(result, wasAutoIdentified) => {
          setShowNewTracker(false);
          setAnalysisAutoIdentified(wasAutoIdentified);
          setAnalysisResult(result);
        }}
        />
      )}

      {photoUploadTrackerId && photoTracker && (
        <PhotoUpload
          trackerId={photoUploadTrackerId}
          plantNameHe={photoTracker.plant_name_he}
          onClose={() => setPhotoUploadTrackerId(null)}
          onComplete={handleAnalysisComplete}
        />
      )}

      {analysisResult && (
        <AnalysisResult
          analysis={analysisResult.analysis}
          growingPlan={analysisResult.growingPlan}
          checkinDate={analysisResult.checkin.checkin_date}
          suggestedTasksCount={analysisResult.suggested_tasks?.length ?? 0}
          wasAutoIdentified={analysisAutoIdentified}
          onConfirmIdentification={async (nameHe, nameEn) => {
            try {
              await updateTrackerName(analysisResult.checkin.tracker_id, nameHe, nameEn);
            } catch {
              // silently ignore — user can rename later
            }
          }}
          onReviewTasks={() => {
            const tasks = analysisResult.suggested_tasks;
            const trackerId = analysisResult.checkin.tracker_id;
            setAnalysisResult(null);
            setAnalysisAutoIdentified(false);
            if (tasks && tasks.length > 0) setPendingApproval({ trackerId, tasks });
            else loadTrackers();
          }}
          onClose={() => { setAnalysisResult(null); setAnalysisAutoIdentified(false); loadTrackers(); }}
        />
      )}

      {pendingApproval && (
        <TaskApprovalModal
          trackerId={pendingApproval.trackerId}
          tasks={pendingApproval.tasks}
          onClose={() => { setPendingApproval(null); loadTrackers(); }}
        />
      )}
    </div>
  );
}
