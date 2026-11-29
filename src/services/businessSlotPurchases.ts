import type { OwnedBusiness, PlayerProfile } from '../types/game';

export const BUSINESS_PROJECT_SLOT_2_PP_COST = 25;
export const BUSINESS_UPGRADE_SLOT_2_PP_COST = 50;
export const TEMPORARY_BUSINESS_SLOT_GEM_COST = 5;

export function getPermanentBusinessSlotCost(kind: 'project' | 'upgrade'): number {
  return kind === 'project' ? BUSINESS_PROJECT_SLOT_2_PP_COST : BUSINESS_UPGRADE_SLOT_2_PP_COST;
}

/** Existing permanent unlocks remain valid, regardless of their original payment currency. */
export function purchasePermanentBusinessSlot(profile: PlayerProfile, business: OwnedBusiness, kind: 'project' | 'upgrade'): { profile: PlayerProfile; business: OwnedBusiness } | null {
  const cost = getPermanentBusinessSlotCost(kind);
  const balance = profile.prestigePoints ?? 0;
  if (!Number.isFinite(balance) || balance < cost) return null;
  if (kind === 'project' ? business.projectSlot2Unlocked : business.upgradeSlot2Unlocked) return null;
  return {
    profile: { ...profile, prestigePoints: balance - cost },
    business: kind === 'project'
      ? { ...business, projectSlot2Unlocked: true, temporaryProjectSlot2: false }
      : { ...business, upgradeSlot2Unlocked: true, temporaryUpgradeSlot2: false },
  };
}
