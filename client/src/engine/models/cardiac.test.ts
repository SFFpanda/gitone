import { describe, expect, it } from 'vitest';
import {
  activation,
  ecgAt,
  phaseAt,
  simulateCardiac,
  summarize,
  type CardiacParams,
} from './cardiac';

const normal: CardiacParams = {
  heartRate: 75,
  emax: 2.3,
  emin: 0.065,
  v0: 0,
  preload: 8,
  svr: 1.1,
  compliance: 1.3,
  aorticValve: 0.005,
  mitralValve: 0.005,
};

const run = (p: Partial<CardiacParams> = {}) => {
  const params = { ...normal, ...p };
  const r = simulateCardiac(params);
  return { r, s: summarize(r, params) };
};

describe('activation curve', () => {
  it('starts and ends near zero and peaks around one in mid-systole', () => {
    const T = 0.8;
    expect(activation(0, T)).toBeCloseTo(0, 2);
    expect(activation(T * 0.99, T)).toBeLessThan(0.05);
    const peak = Math.max(...Array.from({ length: 200 }, (_, i) => activation((i / 200) * T, T)));
    expect(peak).toBeGreaterThan(0.95);
    expect(peak).toBeLessThan(1.05);
  });
});

describe('cardiac cycle model', () => {
  it('produces textbook values for a healthy adult', () => {
    const { s } = run();
    expect(s.edv).toBeGreaterThan(100);
    expect(s.edv).toBeLessThan(140);
    expect(s.esv).toBeGreaterThan(35);
    expect(s.esv).toBeLessThan(65);
    expect(s.strokeVolume).toBeGreaterThan(60);
    expect(s.strokeVolume).toBeLessThan(80);
    expect(s.ejectionFraction).toBeGreaterThan(50);
    expect(s.ejectionFraction).toBeLessThan(70);
    expect(s.cardiacOutput).toBeGreaterThan(4);
    expect(s.cardiacOutput).toBeLessThan(6.5);
    expect(s.systolic).toBeGreaterThan(105);
    expect(s.systolic).toBeLessThan(135);
    expect(s.diastolic).toBeGreaterThan(65);
    expect(s.diastolic).toBeLessThan(90);
    // Normal left ventricular stroke work is about 1 joule per beat.
    expect(s.strokeWork).toBeGreaterThan(0.7);
    expect(s.strokeWork).toBeLessThan(1.3);
  });

  it('passes through all four phases of the cycle', () => {
    const { r } = run();
    const phases = new Set(r.t.map((_, i) => phaseAt(r, i)));
    expect(phases).toContain('filling');
    expect(phases).toContain('isovolumetric contraction');
    expect(phases).toContain('ejection');
    expect(phases).toContain('isovolumetric relaxation');
  });

  it('spends roughly two thirds of the cycle in diastole at rest', () => {
    const { r } = run();
    const diastole = r.t.filter((_, i) => {
      const ph = phaseAt(r, i);
      return ph === 'filling' || ph === 'isovolumetric relaxation';
    }).length;
    const fraction = diastole / r.t.length;
    expect(fraction).toBeGreaterThan(0.55);
    expect(fraction).toBeLessThan(0.72);
  });

  it('keeps volume constant during the isovolumetric phases', () => {
    const { r } = run();
    const vols = r.t
      .map((_, i) => ({ ph: phaseAt(r, i), v: r.volume[i] }))
      .filter((x) => x.ph === 'isovolumetric contraction')
      .map((x) => x.v);
    expect(Math.max(...vols) - Math.min(...vols)).toBeLessThan(1);
  });

  it('loses contractility in systolic heart failure: low EF, high ESV', () => {
    const { s } = run({ emax: 0.85 });
    const base = run().s;
    expect(s.ejectionFraction).toBeLessThan(40);
    expect(s.esv).toBeGreaterThan(base.esv);
    expect(s.cardiacOutput).toBeLessThan(base.cardiacOutput);
  });

  it('shows a stiff ventricle filling poorly despite a high filling pressure', () => {
    const { s } = run({ emin: 0.25, preload: 18 });
    const base = run().s;
    expect(s.edv).toBeLessThan(base.edv);
    // Ejection fraction is preserved: this is the hallmark of diastolic failure.
    expect(s.ejectionFraction).toBeGreaterThan(50);
  });

  it('raises blood pressure and lowers stroke volume when afterload rises', () => {
    const base = run().s;
    const { s } = run({ svr: 1.55, compliance: 0.7 });
    expect(s.systolic).toBeGreaterThan(base.systolic);
    expect(s.strokeVolume).toBeLessThan(base.strokeVolume);
  });

  it('creates a large pressure gradient across a stenotic aortic valve', () => {
    const { s } = run({ aorticValve: 0.13 });
    expect(s.valveGradient).toBeGreaterThan(40); // severe aortic stenosis
    expect(s.peakLvPressure).toBeGreaterThan(s.systolic + 25);
  });

  it('follows the Frank–Starling relationship: more preload, more stroke volume', () => {
    const volumes = [4, 8, 12, 16].map((preload) => run({ preload }).s.strokeVolume);
    for (let i = 1; i < volumes.length; i++) {
      expect(volumes[i]).toBeGreaterThan(volumes[i - 1]);
    }
  });

  it('fills less per beat when the heart races, but moves more blood per minute', () => {
    const slow = run({ heartRate: 60 }).s;
    const fast = run({ heartRate: 150 }).s;
    expect(fast.strokeVolume).toBeLessThan(slow.strokeVolume);
    expect(fast.cardiacOutput).toBeGreaterThan(slow.cardiacOutput);
  });

  it('keeps aortic pressure above venous pressure throughout the cycle', () => {
    const { r } = run();
    expect(Math.min(...r.pAo)).toBeGreaterThan(20);
  });

  it('never lets ventricular pressure exceed aortic pressure without flow', () => {
    const { r } = run();
    for (let i = 0; i < r.t.length; i++) {
      if (r.pLv[i] > r.pAo[i] + 0.5) expect(r.flow[i]).toBeGreaterThan(0);
    }
  });
});

describe('synthetic ECG', () => {
  const T = 0.8;
  const trace = Array.from({ length: 800 }, (_, i) => ({ t: (i / 800) * T, v: ecgAt((i / 800) * T, T) }));

  it('puts the R wave at the start of ventricular systole, before the pressure rise', () => {
    const r = trace.reduce((a, b) => (b.v > a.v ? b : a));
    expect(r.t / T).toBeLessThan(0.03);
    expect(r.v).toBeCloseTo(1, 1);
  });

  it('shows the P wave late in the cycle, belonging to the next beat', () => {
    const late = trace.filter((x) => x.t / T > 0.7 && x.t / T < 0.95);
    const p = late.reduce((a, b) => (b.v > a.v ? b : a));
    expect(p.v).toBeGreaterThan(0.1);
  });

  it('places the T wave during systole, after the R wave and before filling', () => {
    const mid = trace.filter((x) => x.t / T > 0.15 && x.t / T < 0.5);
    const tw = mid.reduce((a, b) => (b.v > a.v ? b : a));
    expect(tw.t / T).toBeGreaterThan(0.25);
    expect(tw.t / T).toBeLessThan(0.36);
    expect(tw.v).toBeGreaterThan(0.25);
  });

  it('returns to the baseline between waves', () => {
    expect(Math.abs(ecgAt(0.55 * T, T))).toBeLessThan(0.02);
  });
});
