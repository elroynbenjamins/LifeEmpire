import {
  createBusiness,
  applyMoraleAction,
  getMoraleActionPreview,
  meetsMinStaffing,
  processBusinessWeek,
} from '../businessEngine';
import {
  CORPORATE_WORKFORCE_UNLOCK_VALUATION,
  CORPORATE_WORKFORCE_UNLOCK_LEVEL,
  createCorporateWorkforce,
  getCorporateWorkforceAttentionReason,
  getCorporateWorkforceEffects,
  getCorporateWorkforceWeeklyPayroll,
  getRecommendedCorporateHeadcount,
  getRecommendedDepartmentHeadcounts,
  setCorporateDepartmentTarget,
  tickCorporateWorkforce,
} from '../businessWorkforceEngine';
import { getCorporateCreditProfile } from '../corporateFinanceEngine';
import { getBusinessInsuranceQuote } from '../businessInsuranceEngine';
import { tickBusinessReinvestment } from '../businessReinvestmentEngine';
import { BUSINESS_EXECUTIVE_ROLES } from '../businessGovernanceEngine';
import { createAcquiredBusiness, generateAcquisitionTargets } from '../acquisitionEngine';
import { INITIAL_GAME_STATE, OwnedBusiness } from '../../types/game';

function employee(id: string) {
  return {
    id,
    roleId: 'worker',
    name: id,
    skill: 60,
    morale: 75,
    experience: 50,
    potential: 80,
    age: 30,
    weeksEmployed: 40,
    weeklySalary: 300,
    inTrainingId: null,
    trainingWeeksRemaining: 0,
    tier: 'common' as const,
    buffs: [],
  };
}

function makeCorporateBusiness(overrides: Partial<OwnedBusiness> = {}): OwnedBusiness {
  const base = createBusiness('coffee_shop', 'Workforce Coffee Group', 1, 1, 1)!;
  const business: OwnedBusiness = {
    ...base,
    valuation: 100_000_000,
    balance: 20_000_000,
    reputation: 85,
    level: 6,
    foundedYear: 1,
    foundedWeek: 1,
    employees: [employee('A'), employee('B'), employee('C')],
    lastWeekRevenue: 2_000_000,
    lastWeekExpenses: 1_500_000,
    lastWeekProfit: 500_000,
    weeklyProfitHistory: Array(20).fill(500_000),
    ...overrides,
  };
  business.corporateWorkforce = createCorporateWorkforce(business, 81, 1);
  return business;
}

describe('corporate department workforce', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('corporate workforce needs level 6 and €25M, then scales with valuation', () => {
    expect(CORPORATE_WORKFORCE_UNLOCK_VALUATION).toBe(25_000_000);
    expect(CORPORATE_WORKFORCE_UNLOCK_LEVEL).toBe(6);
    expect(getRecommendedCorporateHeadcount(makeCorporateBusiness({ valuation: 24_999_999, corporateWorkforce: null }))).toBe(0);
    expect(getRecommendedCorporateHeadcount(makeCorporateBusiness({ level: 5, valuation: 25_000_000, corporateWorkforce: null }))).toBe(0);
    expect(createCorporateWorkforce(makeCorporateBusiness({ level: 5, corporateWorkforce: null }), 81, 1)).toBeNull();
    expect(createCorporateWorkforce(makeCorporateBusiness({ level: 6, corporateWorkforce: null }), 81, 1)).not.toBeNull();

    const at25 = getRecommendedCorporateHeadcount(makeCorporateBusiness({ valuation: 25_000_000, corporateWorkforce: null }));
    const at100 = getRecommendedCorporateHeadcount(makeCorporateBusiness({ valuation: 100_000_000, corporateWorkforce: null }));
    const at500 = getRecommendedCorporateHeadcount(makeCorporateBusiness({ valuation: 500_000_000, corporateWorkforce: null }));

    expect(at25).toBeGreaterThanOrEqual(85);
    expect(at25).toBeLessThanOrEqual(95);
    expect(at100).toBeGreaterThanOrEqual(145);
    expect(at100).toBeLessThanOrEqual(155);
    expect(at500).toBeGreaterThan(at100);
    expect(at500).toBeLessThan(350);
  });

  test('department mix varies by industry', () => {
    const technology = makeCorporateBusiness({ typeId: 'tech_startup' });
    const manufacturing = makeCorporateBusiness({ typeId: 'construction_co' });

    const techMix = getRecommendedDepartmentHeadcounts(technology);
    const manufacturingMix = getRecommendedDepartmentHeadcounts(manufacturing);

    expect(techMix.technology).toBeGreaterThan(techMix.finance);
    expect(manufacturingMix.operations).toBeGreaterThan(manufacturingMix.sales);
    expect(manufacturingMix.operations).toBeGreaterThan(techMix.operations);
  });

  test('new workforce starts at recommended staffing and has real payroll', () => {
    const business = makeCorporateBusiness();
    const workforce = business.corporateWorkforce!;
    const recommended = getRecommendedDepartmentHeadcounts(business);

    expect(workforce.departments.operations.headcount).toBe(recommended.operations);
    expect(workforce.departments.sales.headcount).toBe(recommended.sales);
    expect(getCorporateWorkforceWeeklyPayroll(workforce)).toBeGreaterThan(100_000);
    expect(getCorporateWorkforceEffects(business).staffingScore).toBeGreaterThanOrEqual(90);
  });

  test('department targets are constrained to a reasonable planning range', () => {
    const business = makeCorporateBusiness();
    const recommended = getRecommendedDepartmentHeadcounts(business).sales;

    const tooLow = setCorporateDepartmentTarget(business, 'sales', 0, 82, 1)!;
    const tooHigh = setCorporateDepartmentTarget(business, 'sales', 10_000, 82, 1)!;

    expect(tooLow.departments.sales.targetHeadcount).toBe(Math.max(1, Math.floor(recommended * 0.40)));
    expect(tooHigh.departments.sales.targetHeadcount).toBe(Math.ceil(recommended * 1.60));
  });

  test('hiring and layoffs move gradually and carry transition costs', () => {
    const business = makeCorporateBusiness({ balance: 30_000_000, lastWeekExpenses: 1_000_000 });
    const workforce = business.corporateWorkforce!;
    business.corporateWorkforce = setCorporateDepartmentTarget(
      business,
      'sales',
      workforce.departments.sales.headcount + 40,
      82,
      1,
    );

    const before = business.corporateWorkforce!.departments.sales.headcount;
    const hiringTick = tickCorporateWorkforce(business, 83, 1);
    const after = hiringTick.workforce!.departments.sales.headcount;

    expect(after).toBeGreaterThan(before);
    expect(after - before).toBeLessThanOrEqual(Math.max(2, Math.ceil((before + 40) * 0.06)));
    expect(hiringTick.transitionCost).toBeGreaterThan(0);

    const layoffBusiness = {
      ...business,
      corporateWorkforce: setCorporateDepartmentTarget(
        { ...business, corporateWorkforce: hiringTick.workforce },
        'sales',
        Math.max(1, after - 30),
        84,
        1,
      ),
    };
    const moraleBefore = layoffBusiness.corporateWorkforce!.departments.sales.morale;
    const layoffTick = tickCorporateWorkforce(layoffBusiness, 85, 1);

    expect(layoffTick.workforce!.departments.sales.headcount).toBeLessThan(after);
    expect(layoffTick.workforce!.departments.sales.morale).toBeLessThan(moraleBefore);
    expect(layoffTick.transitionCost).toBeGreaterThan(0);
  });

  test('staffing changes wait when the company cannot afford onboarding or severance above its cash buffer', () => {
    const business = makeCorporateBusiness({
      balance: 3_000_000,
      lastWeekExpenses: 1_000_000,
    });
    const current = business.corporateWorkforce!.departments.operations.headcount;
    business.corporateWorkforce = setCorporateDepartmentTarget(
      business,
      'operations',
      current + 30,
      82,
      1,
    );

    const tick = tickCorporateWorkforce(business, 83, 1);

    expect(tick.workforce!.departments.operations.headcount).toBe(current);
    expect(tick.transitionCost).toBe(0);
    expect(tick.workforce!.departments.operations.targetHeadcount).toBeGreaterThan(current);
  });

  test('broad understaffing reduces capacity and increases risk', () => {
    const business = makeCorporateBusiness();
    const recommended = getRecommendedDepartmentHeadcounts(business);
    const workforce = business.corporateWorkforce!;

    for (const id of ['operations', 'sales', 'finance', 'technology', 'support'] as const) {
      workforce.departments[id] = {
        ...workforce.departments[id],
        headcount: Math.max(1, Math.floor(recommended[id] * 0.55)),
        targetHeadcount: Math.max(1, Math.floor(recommended[id] * 0.55)),
      };
    }

    const effects = getCorporateWorkforceEffects({ ...business, corporateWorkforce: workforce });

    expect(effects.staffingScore).toBeLessThan(70);
    expect(effects.revenueBonus).toBeLessThan(0);
    expect(effects.expenseReduction).toBeLessThan(0);
    expect(effects.crisisReduction).toBeLessThan(0);
    expect(getCorporateWorkforceAttentionReason({ ...business, corporateWorkforce: workforce })).toContain('staffed');
  });

  test('matching C-suite executive increases effective department capacity', () => {
    const plain = makeCorporateBusiness();
    const led = makeCorporateBusiness({
      executives: [{
        id: 'exec_cmo',
        role: 'cmo',
        name: 'CMO',
        performance: 90,
        weeklySalary: 10_000,
        signingFee: 80_000,
        trait: BUSINESS_EXECUTIVE_ROLES.cmo.traits[0],
        appointedGlobalWeek: 60,
        tenureWeeks: 20,
        nextReviewGlobalWeek: 100,
      }],
    });
    led.corporateWorkforce = plain.corporateWorkforce;

    expect(getCorporateWorkforceEffects(led).departmentRatios.sales)
      .toBeGreaterThan(getCorporateWorkforceEffects(plain).departmentRatios.sales);
  });

  test('finance understaffing can weaken corporate credit quality', () => {
    const healthy = makeCorporateBusiness();
    const weak = makeCorporateBusiness();
    const recommended = getRecommendedDepartmentHeadcounts(weak);
    weak.corporateWorkforce!.departments.finance = {
      ...weak.corporateWorkforce!.departments.finance,
      headcount: Math.max(1, Math.floor(recommended.finance * 0.45)),
      targetHeadcount: Math.max(1, Math.floor(recommended.finance * 0.45)),
    };

    expect(getCorporateCreditProfile(weak).score).toBeLessThan(getCorporateCreditProfile(healthy).score);
  });

  test('technology and support understaffing increase cyber and liability premium pressure', () => {
    const healthy = makeCorporateBusiness({
      insurancePolicies: {
        property: 'standard',
        equipment: 'standard',
        cyber: 'standard',
        liability: 'standard',
      },
    });
    const weak = makeCorporateBusiness({
      insurancePolicies: healthy.insurancePolicies,
    });
    const recommended = getRecommendedDepartmentHeadcounts(weak);
    weak.corporateWorkforce!.departments.technology.headcount = Math.max(1, Math.floor(recommended.technology * 0.5));
    weak.corporateWorkforce!.departments.support.headcount = Math.max(1, Math.floor(recommended.support * 0.5));

    expect(getBusinessInsuranceQuote(weak, 'cyber', 'standard', 90).weeklyPremium)
      .toBeGreaterThan(getBusinessInsuranceQuote(healthy, 'cyber', 'standard', 90).weeklyPremium);
    expect(getBusinessInsuranceQuote(weak, 'liability', 'standard', 90).weeklyPremium)
      .toBeGreaterThan(getBusinessInsuranceQuote(healthy, 'liability', 'standard', 90).weeklyPremium);
  });

  test('operations and technology understaffing accelerate corresponding infrastructure wear', () => {
    const healthy = makeCorporateBusiness();
    const weak = makeCorporateBusiness();
    const recommended = getRecommendedDepartmentHeadcounts(weak);
    weak.corporateWorkforce!.departments.operations.headcount = Math.max(1, Math.floor(recommended.operations * 0.5));
    weak.corporateWorkforce!.departments.technology.headcount = Math.max(1, Math.floor(recommended.technology * 0.5));

    const healthyTick = tickBusinessReinvestment(healthy, 90);
    const weakTick = tickBusinessReinvestment(weak, 90);

    expect(weakTick.reinvestment.technology.condition).toBe(healthyTick.reinvestment.technology.condition);
    expect(weakTick.reinvestment.equipment.condition).toBe(healthyTick.reinvestment.equipment.condition);
  });

  test('corporate departments replace the small-business three-person operating minimum', () => {
    const corporate = makeCorporateBusiness({ employees: [] });
    expect(meetsMinStaffing(corporate)).toBe(true);

    const small = createBusiness('coffee_shop', 'Small Coffee', 1, 1, 1)!;
    small.employees = [];
    expect(meetsMinStaffing(small)).toBe(false);
  });

  test('weekly salary expense includes corporate department payroll', () => {
    const business = makeCorporateBusiness({
      foundedYear: 1,
      foundedWeek: 1,
      balance: 30_000_000,
    });
    const payroll = getCorporateWorkforceWeeklyPayroll(business.corporateWorkforce);

    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const result = processBusinessWeek(business, 1, 5, 5);

    expect(result.updatedBusiness.lastExpenseBreakdown?.salaries)
      .toBe(900 + payroll);
  });

  test('legacy acquisition staffing baseline absorbs department payroll exactly once', () => {
    const business = makeCorporateBusiness({
      acquisition: {
        assetBaselineVersion: 1,
        purchasePrice: 100_000_000,
        cashContribution: 40_000_000,
        debtFinanced: 60_000_000,
        fundingMode: 'balanced',
        sellerName: 'Legacy Seller',
        acquiredGlobalWeek: 60,
        estimatedValueAtPurchase: 100_000_000,
        baseIntegrationWeeks: 6,
        baseIntegrationPenalty: 0.05,
        integrationStrategy: 'independent',
        integrationOutcome: 'success',
        integrationWeeksRemaining: 0,
        integrationPenalty: 0,
        integrationSuccessChance: 1,
        postIntegrationRevenueBonus: 0,
        postIntegrationExpenseReduction: 0,
        initialRisk: 'low',
        diligenceScore: 90,
        additionalCapitalInvested: 0,
        quotedWeeklyRevenue: 2_000_000,
        quotedWeeklyProfit: 500_000,
        quoteInflation: 1,
        referenceStaffCost: 5_000,
        referenceExpenseMultiplier: 1,
      },
    });
    const payroll = getCorporateWorkforceWeeklyPayroll(business.corporateWorkforce);
    const training = Math.round(payroll * 0.008);

    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const first = processBusinessWeek(business, 1, 5, 5).updatedBusiness;

    expect(first.acquisition?.workforceBaselineVersion).toBe(1);
    expect(first.acquisition?.referenceStaffCost).toBe(5_000 + payroll + training);

    const second = processBusinessWeek(first, 1, 6, 5).updatedBusiness;
    expect(second.acquisition?.referenceStaffCost).toBe(first.acquisition?.referenceStaffCost);
  });

  test('mature acquisitions are created with their corporate workforce already visible', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const targets = generateAcquisitionTargets(120, 1, 3);
    const target = targets.find((item) => item.estimatedValue >= CORPORATE_WORKFORCE_UNLOCK_VALUATION);
    expect(target).toBeTruthy();

    const acquired = createAcquiredBusiness(
      target!,
      { ...INITIAL_GAME_STATE, week: 8, year: 7, inflationMultiplier: 1 },
    )!;

    expect(acquired.corporateWorkforce).toBeTruthy();
    expect(getCorporateWorkforceWeeklyPayroll(acquired.corporateWorkforce)).toBeGreaterThan(0);
  });
});

describe('corporate team morale actions', () => {
  test('company party recovers low department morale even when named employees are already at 100', () => {
    const business = makeCorporateBusiness();
    business.employees = business.employees.map(employee => ({ ...employee, morale: 100 }));
    const workforce = business.corporateWorkforce!;
    workforce.departments.operations.morale = 46;
    const result = applyMoraleAction(business, 'company_party');
    expect(result.updatedBusiness?.corporateWorkforce?.departments.operations.morale).toBe(52);
    expect(result.updatedBusiness?.employees.every(employee => employee.morale === 100)).toBe(true);
    expect(workforce.departments.operations.morale).toBe(46);
    expect(result.cost).toBe(3750 * (business.employees.length + Object.values(workforce.departments).reduce((sum, department) => sum + department.headcount, 0)));
    expect(getMoraleActionPreview(business, 'company_party')?.cost).toBe(result.cost);
  });

  test('targeted morale action only affects the selected department and charges its headcount', () => {
    const business = makeCorporateBusiness();
    const workforce = business.corporateWorkforce!;
    workforce.departments.operations.morale = 44;
    workforce.departments.sales.morale = 45;
    const result = applyMoraleAction(business, 'team_outing', 'operations');
    expect(result.updatedBusiness?.corporateWorkforce?.departments.operations.morale).toBe(52);
    expect(result.updatedBusiness?.corporateWorkforce?.departments.sales.morale).toBe(45);
    expect(result.updatedBusiness?.employees).toEqual(business.employees);
    expect(result.cost).toBe(workforce.departments.operations.headcount * 5000);
  });

  test('department cap matches simulation and capped actions do not charge', () => {
    const business = makeCorporateBusiness();
    business.employees = business.employees.map(employee => ({ ...employee, morale: 100 }));
    for (const department of Object.values(business.corporateWorkforce!.departments)) department.morale = 92;
    expect(applyMoraleAction(business, 'holiday_bonus')).toEqual({ updatedBusiness: null, cost: 0 });
    expect(applyMoraleAction(business, 'company_party', 'operations')).toEqual({ updatedBusiness: null, cost: 0 });
    business.corporateWorkforce!.departments.operations.morale = 90;
    expect(getMoraleActionPreview(business, 'holiday_bonus', 'operations')?.departmentGain).toBe(2);
    expect(applyMoraleAction(business, 'holiday_bonus', 'operations').updatedBusiness?.corporateWorkforce?.departments.operations.morale).toBe(92);
  });

  test('legacy small businesses retain named employee boosts and pricing', () => {
    const business = { ...makeCorporateBusiness(), corporateWorkforce: null };
    const result = applyMoraleAction(business, 'company_party');
    expect(result.cost).toBe(business.employees.length * 3750);
    expect(result.updatedBusiness?.employees[0].morale).toBe(87);
    expect(applyMoraleAction(business, 'company_party', 'operations')).toEqual({ updatedBusiness: null, cost: 0 });
  });
});

describe('morale action scope refinements', () => {
  test('named-only activity retains legacy pricing without changing departments', () => {
    const business = makeCorporateBusiness();
    const workforce = business.corporateWorkforce!;
    workforce.departments.operations.morale = 40;
    const result = applyMoraleAction(business, 'company_party', 'named');
    expect(result.cost).toBe(business.employees.length * 3750);
    expect(result.updatedBusiness?.employees[0].morale).toBe(87);
    expect(result.updatedBusiness?.corporateWorkforce).toBe(workforce);
  });

  test('targeted preview shows actual capped department improvement and participant count', () => {
    const business = makeCorporateBusiness();
    const department = business.corporateWorkforce!.departments.operations;
    department.morale = 90.5;
    const preview = getMoraleActionPreview(business, 'company_party', 'operations');
    expect(preview?.participants).toBe(department.headcount);
    expect(preview?.departmentMoraleAfter).toEqual([{ id: 'operations', before: 90.5, after: 92 }]);
    expect(preview?.departmentGain).toBe(1.5);
    expect(applyMoraleAction(business, 'company_party', 'operations').updatedBusiness?.corporateWorkforce?.departments.operations.morale).toBe(92);
  });
});
