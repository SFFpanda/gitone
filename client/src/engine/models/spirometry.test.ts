import { describe, expect, it } from 'vitest';
import { expiratoryFlow, simulateSpirometry, summarize, type SpirometryParams } from './spirometry';

const healthy: SpirometryParams = {
  tlc: 6.0,
  rv: 1.2,
  airwayResistance: 1,
  collapsibility: 0.25,
  recoil: 1,
  upperAirway: 1,
  effort: 1,
};

const asthma: SpirometryParams = { ...healthy, airwayResistance: 2.6, collapsibility: 0.45, rv: 2.2, tlc: 6.3 };
const copd: SpirometryParams = { ...healthy, airwayResistance: 2.2, collapsibility: 0.8, recoil: 0.5, rv: 3.4, tlc: 7.4 };
const fibrosis: SpirometryParams = { ...healthy, tlc: 3.6, rv: 0.9, recoil: 2.2 };
const stenosis: SpirometryParams = { ...healthy, upperAirway: 3.5 };

describe('a healthy loop', () => {
  it('has a normal vital capacity and ratio', () => {
    const s = summarize(healthy);
    expect(s.fvc).toBeCloseTo(4.8, 1);
    expect(s.ratio).toBeGreaterThan(0.75);
    expect(s.pattern).toBe('normal');
  });

  it('peaks early and then falls steadily', () => {
    // The effort-independent part of the breath: flow is highest just after
    // the start and declines almost linearly to zero.
    const high = expiratoryFlow(healthy, 5.5);
    const mid = expiratoryFlow(healthy, 3.5);
    const low = expiratoryFlow(healthy, 1.5);
    expect(high).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(low);
    expect(low).toBeLessThan(1.5);
  });

  it('empties in a few seconds', () => {
    const run = simulateSpirometry(healthy);
    const endOfExpiration = run.time[600];
    expect(endOfExpiration).toBeGreaterThan(2);
    expect(endOfExpiration).toBeLessThan(10);
  });
});

describe('obstruction', () => {
  it('drops the ratio below 0.70', () => {
    expect(summarize(asthma).ratio).toBeLessThan(0.7);
    expect(summarize(asthma).pattern).toBe('obstructive');
    expect(summarize(copd).pattern).toBe('obstructive');
  });

  it('scoops the expiratory limb out', () => {
    // The signature of obstruction: compared with a healthy lung, far more
    // of the flow is lost late in the breath than early in it.
    const lateLoss = expiratoryFlow(asthma, 3.0) / expiratoryFlow(healthy, 3.0);
    const earlyLoss = expiratoryFlow(asthma, 6.0) / expiratoryFlow(healthy, 6.0);
    expect(lateLoss).toBeLessThan(earlyLoss);
  });

  it('hits the small-airway measure hardest', () => {
    const h = summarize(healthy);
    const a = summarize(asthma);
    expect(a.fef2575 / h.fef2575).toBeLessThan(a.fev1 / h.fev1);
  });

  it('traps air, so residual volume climbs', () => {
    expect(summarize(copd).rvRatio).toBeGreaterThan(0.4);
    expect(summarize(healthy).rvRatio).toBeLessThan(0.35);
  });

  it('separates emphysema from asthma by collapsibility', () => {
    // Same resistance, but destroyed tissue lets the airways shut as the
    // lung empties, so the late flows are far worse.
    const floppy = summarize({ ...healthy, airwayResistance: 2, collapsibility: 0.9, recoil: 0.5 });
    const stiff = summarize({ ...healthy, airwayResistance: 2, collapsibility: 0.2 });
    expect(floppy.ratio).toBeLessThan(stiff.ratio);
  });
});

describe('restriction', () => {
  it('shrinks the loop but keeps its shape', () => {
    const s = summarize(fibrosis);
    expect(s.pattern).toBe('restrictive');
    expect(s.fvc).toBeLessThan(3.2);
    // The ratio is preserved or even high — this is what distinguishes it
    // from obstruction, and why the ratio alone is not enough.
    expect(s.ratio).toBeGreaterThan(0.8);
  });

  it('can give supranormal flows, because the stiff lung recoils harder', () => {
    expect(expiratoryFlow(fibrosis, 3.4)).toBeGreaterThan(expiratoryFlow(healthy, 3.4));
  });
});

describe('upper airway obstruction', () => {
  it('flattens both limbs against a ceiling', () => {
    const s = summarize(stenosis);
    expect(s.pattern).toBe('upper airway obstruction');
    expect(s.pef).toBeLessThan(4);
    expect(s.pif).toBeLessThan(4);
  });

  it('leaves the lung volumes untouched', () => {
    expect(summarize(stenosis).fvc).toBeCloseTo(summarize(healthy).fvc, 5);
  });
});

describe('effort', () => {
  it('lowers the peak flow', () => {
    expect(summarize({ ...healthy, effort: 0.45 }).pef).toBeLessThan(summarize(healthy).pef * 0.85);
  });

  it('barely touches FEV1, because most of the breath is effort-independent', () => {
    const lazy = summarize({ ...healthy, effort: 0.45 });
    const keen = summarize(healthy);
    expect(Math.abs(lazy.fev1 - keen.fev1)).toBeLessThan(0.25);
  });

  it('never changes the vital capacity', () => {
    expect(summarize({ ...healthy, effort: 0.35 }).fvc).toBeCloseTo(summarize(healthy).fvc, 5);
  });
});

describe('the loop', () => {
  it('returns to the start, so the curve closes', () => {
    const run = simulateSpirometry(healthy);
    expect(run.volume[0]).toBeCloseTo(0, 5);
    expect(run.volume[run.volume.length - 1]).toBeCloseTo(0, 5);
  });

  it('draws expiration above the axis and inspiration below', () => {
    const run = simulateSpirometry(healthy);
    expect(Math.max(...run.flow)).toBeGreaterThan(0);
    expect(Math.min(...run.flow)).toBeLessThan(0);
  });
});
