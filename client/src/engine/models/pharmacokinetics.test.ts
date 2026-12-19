import { describe, expect, it } from 'vitest';
import { concentrationAt, derived, simulatePK, summarize, type PKParams } from './pharmacokinetics';

const base: PKParams = {
  route: 'iv',
  dose: 400,
  interval: 8,
  halfLife: 6,
  vd: 40,
  bioavailability: 1,
  ka: 1,
  loadingFactor: 1,
  duration: 96,
  windowMin: 8,
  windowMax: 20,
};

describe('pharmacokinetics model', () => {
  it('IV bolus starts at dose / Vd', () => {
    const r = simulatePK({ ...base, duration: 8 });
    expect(r.c[0]).toBeCloseTo(10, 6);
  });

  it('concentration halves after one half-life', () => {
    const r = simulatePK({ ...base, interval: 48, duration: 24 });
    expect(concentrationAt(r, 6)).toBeCloseTo(5, 3);
    expect(concentrationAt(r, 12)).toBeCloseTo(2.5, 3);
  });

  it('steady-state peak matches the accumulation formula', () => {
    const p = { ...base, duration: 200 };
    const r = simulatePK(p);
    const { accumulation } = derived(p);
    const expectedPeak = (p.dose / p.vd) * accumulation;
    // Peak right after the last dose (pre-dose point and post-dose point share a time).
    const lastDose = Math.floor((p.duration - 1e-9) / p.interval) * p.interval;
    const idx = r.t.lastIndexOf(lastDose);
    expect(r.c[idx]).toBeCloseTo(expectedPeak, 2);
  });

  it('oral dosing peaks later and lower than IV', () => {
    const iv = simulatePK({ ...base, duration: 8 });
    const oral = simulatePK({ ...base, route: 'oral', ka: 1, duration: 8 });
    const ivPeakTime = iv.t[iv.c.indexOf(Math.max(...iv.c))];
    const oralPeakTime = oral.t[oral.c.indexOf(Math.max(...oral.c))];
    expect(oralPeakTime).toBeGreaterThan(ivPeakTime);
    expect(Math.max(...oral.c)).toBeLessThan(Math.max(...iv.c));
  });

  it('a loading dose reaches the therapeutic range sooner', () => {
    const p = { ...base, route: 'oral' as const, bioavailability: 0.9, dose: 300 };
    const plain = summarize(simulatePK(p), p);
    const loaded = summarize(simulatePK({ ...p, loadingFactor: 2 }), p);
    expect(loaded.firstInRange ?? Infinity).toBeLessThan(plain.firstInRange ?? Infinity);
  });

  it('longer half-life (kidney impairment) raises steady-state levels', () => {
    const normal = summarize(simulatePK(base), base);
    const impaired = summarize(simulatePK({ ...base, halfLife: 18 }), base);
    expect(impaired.steadyTrough).toBeGreaterThan(normal.steadyTrough);
  });
});
