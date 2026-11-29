import useGameStore from '../gameStore';
import { createBusiness } from '../../engine/businessEngine';
import { INITIAL_GAME_STATE, INITIAL_PROFILE } from '../../types/game';
import { TEMPORARY_BUSINESS_SLOT_GEM_COST } from '../../constants/rewards';
import { getEducationCompletionQuote } from '../../services/educationCompletionQuote';
import { BUSINESS_PROJECT_SLOT_2_PP_COST, BUSINESS_UPGRADE_SLOT_2_PP_COST } from '../../services/businessSlotPurchases';
import courses from '../../data/courses.json';

const retailCourse = courses.find(course => course.id === 'retail_basics')!;
const retailCost = getEducationCompletionQuote(retailCourse.id, retailCourse.duration, 0, null, false)!.cost;

jest.mock('../../utils/storage', () => ({ saveGame: jest.fn(), saveProfile: jest.fn() }));

beforeEach(() => {
  useGameStore.setState({ ...INITIAL_GAME_STATE, profile: { ...INITIAL_PROFILE, gems: 20 }, currentCourseId: 'retail_basics' });
});

test('education charges the displayed price and cannot be claimed twice', () => {
  const store = useGameStore.getState();
  expect(store.speedUpEducationWithAd('retail_basics', retailCost)).toBe(true);
  expect(useGameStore.getState().profile.gems).toBe(20 - retailCost);
  expect(useGameStore.getState().completedCourses.some(course => course.courseId === 'retail_basics')).toBe(true);
  expect(store.speedUpEducationWithAd()).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(20 - retailCost);
});

test('insufficient funds or stale confirmation cannot complete education', () => {
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: retailCost - 1 } });
  expect(useGameStore.getState().speedUpEducationWithAd()).toBe(false);
  expect(useGameStore.getState().currentCourseId).toBe('retail_basics');
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: 20 } });
  expect(useGameStore.getState().speedUpEducationWithAd('other_course', retailCost)).toBe(false);
  expect(useGameStore.getState().speedUpEducationWithAd('retail_basics', 0)).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(20);
});

test('legacy supporter instant completion is free once per day', () => {
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, adsRemoved: true, gems: 20 } });
  expect(useGameStore.getState().claimAdFreeEducationReward()).toBe(true);
  expect(useGameStore.getState().profile.gems).toBe(20);
  expect(useGameStore.getState().getAdFreeEducationRewardUsage().available).toBe(false);
});

test.each(['project', 'upgrade'] as const)('temporary %s slots charge once and reject invalid or repeated purchases', kind => {
  const biz = createBusiness('coffee_shop', 'Test', 1, 1, 1)!;
  const store = useGameStore.getState();
  const buy = kind === 'project' ? store.grantTemporaryBusinessProjectSlot : store.grantTemporaryBusinessUpgradeSlot;
  useGameStore.setState({ businesses: [biz] });
  expect(buy(biz.id)).toBe(false);
  const active = kind === 'project' ? { activeProjects: [{ resolved: false }] } : { activeUpgrade: { weeksRemaining: 3 } };
  useGameStore.setState({ businesses: [{ ...biz, ...active } as typeof biz], profile: { ...INITIAL_PROFILE, gems: 4 } });
  expect(buy(biz.id)).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(4);
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: 20 } });
  expect(buy('missing')).toBe(false);
  expect(buy(biz.id)).toBe(true);
  expect(useGameStore.getState().profile.gems).toBe(20 - TEMPORARY_BUSINESS_SLOT_GEM_COST);
  expect(buy(biz.id)).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(20 - TEMPORARY_BUSINESS_SLOT_GEM_COST);
});

test('retired reward paths cannot grant free gems or company slots to standard profiles', () => {
  const store = useGameStore.getState();
  expect(store.grantAdReward()).toBe(false);
  expect(store.grantBusinessCapacityAdUnlock()).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(20);
  expect(store.purchaseBusinessCapacitySlot()).toBe(false);
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: 20, prestigePoints: 10 } });
  expect(store.purchaseBusinessCapacitySlot()).toBe(true);
  expect(useGameStore.getState().profile).toMatchObject({ gems: 10, prestigePoints: 0, businessCapacity: 3 });
});

test('legacy supporter claims still work without duplication', () => {
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, adsRemoved: true, gems: 20 } });
  const store = useGameStore.getState();
  expect(store.grantAdReward()).toBe(true);
  expect(store.grantAdReward()).toBe(false);
  expect(store.grantBusinessCapacityAdUnlock()).toBe(true);
  expect(store.grantBusinessCapacityAdUnlock()).toBe(false);
  expect(useGameStore.getState().profile).toMatchObject({ gems: 40, businessCapacity: 3 });
});


test('education cost decreases as progress increases; stale price cannot charge', () => {
  useGameStore.setState({ courseWeeksCompleted: retailCourse.duration - 1 });
  const store = useGameStore.getState();
  expect(store.speedUpEducationWithAd('retail_basics', retailCost)).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(20);
  expect(store.speedUpEducationWithAd('retail_basics', 1)).toBe(true);
  expect(useGameStore.getState().profile.gems).toBe(19);
});

test.each(['project', 'upgrade'] as const)('permanent %s slots spend PP once and preserve Gems', kind => {
  const biz = createBusiness('coffee_shop', 'Test', 1, 1, 1)!;
  const store = useGameStore.getState();
  const buy = kind === 'project' ? store.unlockBusinessProjectSlot : store.unlockBusinessUpgradeSlot;
  const cost = kind === 'project' ? BUSINESS_PROJECT_SLOT_2_PP_COST : BUSINESS_UPGRADE_SLOT_2_PP_COST;
  useGameStore.setState({ businesses: [biz], profile: { ...INITIAL_PROFILE, gems: 20, prestigePoints: cost - 1 } });
  expect(buy(biz.id)).toBe(false);
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: 20, prestigePoints: cost * 2 } });
  expect(buy(biz.id)).toBe(true);
  expect(buy(biz.id)).toBe(false);
  expect(useGameStore.getState().profile).toMatchObject({ gems: 20, prestigePoints: cost });
});

test('stale company capacity confirmation cannot purchase a second slot', () => {
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: 100, prestigePoints: 100, businessCapacity: 2 } });
  const store = useGameStore.getState();
  expect(store.purchaseBusinessCapacitySlot(2)).toBe(true);
  expect(store.purchaseBusinessCapacitySlot(2)).toBe(false);
  expect(useGameStore.getState().profile).toMatchObject({ gems: 90, prestigePoints: 90, businessCapacity: 3 });
});


test('education confirmations from another save cannot spend Gems', () => {
  useGameStore.setState({ activeSlot: 1 });
  const store = useGameStore.getState();
  expect(store.speedUpEducationWithAd('retail_basics', retailCost, 0)).toBe(false);
  expect(useGameStore.getState().profile.gems).toBe(20);
  expect(useGameStore.getState().currentCourseId).toBe('retail_basics');
  expect(store.speedUpEducationWithAd('retail_basics', retailCost, 1)).toBe(true);
});

test('invalid Gem balance does not authorize education purchases', () => {
  useGameStore.setState({ profile: { ...INITIAL_PROFILE, gems: NaN } });
  expect(useGameStore.getState().speedUpEducationWithAd('retail_basics', retailCost)).toBe(false);
  expect(useGameStore.getState().currentCourseId).toBe('retail_basics');
});
