import type { PlanTier } from '../types/cognitive';

export type FeatureKey =
  | 'dailyMix'
  | 'allTenGames'
  | 'iqLab'
  | 'advancedPsychometrics'
  | 'pdfSnapshot'
  | 'multiProfileAdmin'
  | 'jsonBackup'
  | 'visualIntroDemos';

export type FeatureFlagMap = Record<FeatureKey, boolean>;

/**
 * Future-ready feature flag registry.
 * Currently 100% free with every feature unlocked for all plans (zero paywalls or lock UI).
 */
export function getFeatureFlags(_plan: PlanTier = 'free'): FeatureFlagMap {
  return {
    dailyMix: true,
    allTenGames: true,
    iqLab: true,
    advancedPsychometrics: true,
    pdfSnapshot: true,
    multiProfileAdmin: true,
    jsonBackup: true,
    visualIntroDemos: true,
  };
}

export function hasFeature(plan: PlanTier | undefined, feature: FeatureKey): boolean {
  return getFeatureFlags(plan ?? 'free')[feature];
}
