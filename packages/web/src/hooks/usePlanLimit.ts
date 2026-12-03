import { getLimits, tierDisplayName } from '@gina-haya/shared';
import { useAuthStore } from '../stores/authStore';

export interface PlanLimits {
  maxGardens: number | null;
  maxPlantsPerGarden: number | null;
  maxTrackers: number | null;
  maxChupChuPerMonth: number | null;
  encyclopediaAccess: boolean;
}

// Badge color per tier. Names come from the ONE shared helper (tierDisplayName).
const TIER_COLOR: Record<string, string> = {
  free:         '#9CA3AF',
  gardener_pro: '#00e5c3',
  advanced:     '#56B87A',
  professional: '#60A5FA',
  owner:        '#FFD700',
};

export function getTierDisplay(tier: string): { he: string; en: string; color: string } {
  const key = tier in TIER_COLOR ? tier : 'free';
  return { he: tierDisplayName(key, 'he'), en: tierDisplayName(key, 'en'), color: TIER_COLOR[key] };
}

/** @deprecated Import getTierDisplay() instead */
export const TIER_DISPLAY: Record<string, { he: string; en: string; color: string }> = new Proxy(
  {} as Record<string, { he: string; en: string; color: string }>,
  { get: (_t, key: string) => getTierDisplay(key) },
);

export function usePlanLimit() {
  const { profile } = useAuthStore();
  const tier = profile?.subscription_tier ?? 'free';
  const sharedLimits = getLimits(tier);
  const display = getTierDisplay(tier);

  const limits: PlanLimits = {
    maxGardens:         sharedLimits.maxGardens,
    maxPlantsPerGarden: sharedLimits.maxPlantsPerGarden,
    maxTrackers:        sharedLimits.maxTrackers,
    maxChupChuPerMonth: sharedLimits.maxChupChuPerMonth,
    encyclopediaAccess: sharedLimits.encyclopediaAccess,
  };

  return {
    tier,
    limits,
    display,
    isAtTrackerLimit:  (count: number) => limits.maxTrackers !== null && count >= limits.maxTrackers,
    isAtGardenLimit:   (count: number) => limits.maxGardens !== null && count >= limits.maxGardens,
    isAtPlantLimit:    (count: number) => limits.maxPlantsPerGarden !== null && count >= limits.maxPlantsPerGarden,
    canAccessEncyclopedia: limits.encyclopediaAccess,
  };
}
