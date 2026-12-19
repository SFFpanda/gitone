import { describe, expect, it } from 'vitest';
import { mealAppearance, simulateGlucose, summarize, type GlucoseParams } from './glucose';

const healthy: GlucoseParams = {
  weight: 70,
  basalGlucose: 90,
  basalInsulin: 10,
  glucoseEffectiveness: 0.028,
  insulinSensitivity: 1,
  betaCell: 1,
  mealCarbs: 75,
  mealTime: 30,
  insulinDose: 0,
  insulinTime: 30,
  duration: 300,
};

const run = (p: Partial<GlucoseParams> = {}) => {
  const params = { ...healthy, ...p };
  const r = simulateGlucose(params);
  return { r, s: summarize(r, params), params };
};

describe('meal absorption', () => {
  it('is zero before the meal and returns to zero afterwards', () => {
    expect(mealAppearance(10, healthy)).toBe(0);
    expect(mealAppearance(30, healthy)).toBe(0);
    expect(mealAppearance(400, healthy)).toBeLessThan(10);
  });

  it('scales with the size of the meal', () => {
    const small = mealAppearance(60, { ...healthy, mealCarbs: 30 });
    const large = mealAppearance(60, { ...healthy, mealCarbs: 90 });
    expect(large / small).toBeCloseTo(3, 5);
  });
});

describe('glucose–insulin model', () => {
  it('stays flat with no meal and no insulin', () => {
    const { s } = run({ mealCarbs: 0 });
    expect(s.peakGlucose).toBeCloseTo(healthy.basalGlucose, 5);
    expect(s.finalGlucose).toBeCloseTo(healthy.basalGlucose, 5);
  });

  it('gives a normal oral glucose tolerance response in a healthy adult', () => {
    const { s } = run();
    // A 75 g load should peak between 140 and 180 and be back under 140
    // within two hours, which is the diagnostic threshold.
    expect(s.peakGlucose).toBeGreaterThan(135);
    expect(s.peakGlucose).toBeLessThan(185);
    expect(s.returnToNormal).not.toBeNull();
    expect(s.returnToNormal!).toBeLessThan(120);
    expect(s.finalGlucose).toBeCloseTo(healthy.basalGlucose, 0);
    // Insulin should rise several-fold, then settle back.
    expect(s.peakInsulin).toBeGreaterThan(50);
    expect(s.peakInsulin).toBeLessThan(110);
  });

  it('never drops a healthy person into hypoglycaemia after a meal', () => {
    const { s } = run();
    expect(s.lowestGlucose).toBeGreaterThan(70);
    expect(s.minutesLow).toBe(0);
  });

  it('leaves type 1 diabetes hyperglycaemic with no insulin response', () => {
    const { s } = run({ betaCell: 0, basalGlucose: 180 });
    expect(s.peakInsulin).toBeCloseTo(healthy.basalInsulin, 1);
    expect(s.peakGlucose).toBeGreaterThan(250);
    expect(s.returnToNormal).toBeNull();
  });

  it('brings type 1 glucose down once insulin is injected', () => {
    const untreated = run({ betaCell: 0, basalGlucose: 180 }).s;
    const treated = run({ betaCell: 0, basalGlucose: 180, insulinDose: 8 }).s;
    expect(treated.peakGlucose).toBeLessThan(untreated.peakGlucose);
    expect(treated.finalGlucose).toBeLessThan(untreated.finalGlucose);
    expect(treated.peakInsulin).toBeGreaterThan(untreated.peakInsulin);
  });

  it('raises insulin but clears glucose slowly in type 2 diabetes', () => {
    const base = run().s;
    const { s } = run({ insulinSensitivity: 0.25, betaCell: 0.5, basalGlucose: 130 });
    expect(s.peakGlucose).toBeGreaterThan(base.peakGlucose);
    expect(s.returnToNormal ?? 999).toBeGreaterThan(base.returnToNormal!);
    // The pancreas is still working, so insulin is not low.
    expect(s.peakInsulin).toBeGreaterThan(30);
  });

  it('causes hypoglycaemia when too much insulin is given', () => {
    const { s } = run({ insulinDose: 15 });
    expect(s.lowestGlucose).toBeLessThan(70);
    expect(s.minutesLow).toBeGreaterThan(30);
  });

  it('raises the peak with a bigger meal', () => {
    const peaks = [30, 75, 150].map((mealCarbs) => run({ mealCarbs }).s.peakGlucose);
    expect(peaks[1]).toBeGreaterThan(peaks[0]);
    expect(peaks[2]).toBeGreaterThan(peaks[1]);
  });

  it('clears a meal more slowly as insulin sensitivity falls', () => {
    const sensitive = run({ insulinSensitivity: 1 }).s;
    const resistant = run({ insulinSensitivity: 0.3 }).s;
    expect(resistant.peakGlucose).toBeGreaterThan(sensitive.peakGlucose);
    expect(resistant.glucoseAuc).toBeGreaterThan(sensitive.glucoseAuc);
  });
});
