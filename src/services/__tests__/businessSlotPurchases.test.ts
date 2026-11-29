import { INITIAL_PROFILE, type OwnedBusiness } from '../../types/game';
import { purchasePermanentBusinessSlot } from '../businessSlotPurchases';

const business = { id: 'company', temporaryProjectSlot2: true, temporaryUpgradeSlot2: true } as OwnedBusiness;
const profile = { ...INITIAL_PROFILE, prestigePoints: 100, gems: 30 };

describe('permanent business slot purchases', () => {
  test('project unlock spends 25 PP, preserves Gems and the other slot', () => {
    const result = purchasePermanentBusinessSlot(profile, business, 'project')!;
    expect(result.profile.prestigePoints).toBe(75);
    expect(result.profile.gems).toBe(30);
    expect(result.business.projectSlot2Unlocked).toBe(true);
    expect(result.business.temporaryProjectSlot2).toBe(false);
    expect(result.business.temporaryUpgradeSlot2).toBe(true);
    expect(profile.prestigePoints).toBe(100);
  });

  test('upgrade unlock spends 50 PP and does not alter project access', () => {
    const result = purchasePermanentBusinessSlot(profile, business, 'upgrade')!;
    expect(result.profile.prestigePoints).toBe(50);
    expect(result.business.upgradeSlot2Unlocked).toBe(true);
    expect(result.business.temporaryUpgradeSlot2).toBe(false);
    expect(result.business.temporaryProjectSlot2).toBe(true);
  });

  test('insufficient or invalid PP cannot charge Gems or unlock a slot', () => {
    expect(purchasePermanentBusinessSlot({ ...profile, prestigePoints: 24 }, business, 'project')).toBeNull();
    expect(purchasePermanentBusinessSlot({ ...profile, prestigePoints: NaN }, business, 'upgrade')).toBeNull();
  });

  test('existing permanent unlocks and repeat purchases are never charged again', () => {
    expect(purchasePermanentBusinessSlot(profile, { ...business, projectSlot2Unlocked: true }, 'project')).toBeNull();
    const bought = purchasePermanentBusinessSlot(profile, business, 'upgrade')!;
    expect(purchasePermanentBusinessSlot(bought.profile, bought.business, 'upgrade')).toBeNull();
  });
});
