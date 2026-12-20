import { describe, expect, it } from 'vitest';
import {
  FT3_RANGE,
  FT4_RANGE,
  NORMAL_FT3,
  NORMAL_FT4,
  NORMAL_TSH,
  T4_HALFLIFE,
  TSH_RANGE,
  equilibrate,
  healthyAxis,
  simulateThyroid,
  standardParams,
  stepThyroid,
  summarize,
  tshSecretion,
  type ThyroidParams,
} from './thyroid';

const inRange = (x: number, [lo, hi]: [number, number]) => x >= lo && x <= hi;

describe('the healthy axis', () => {
  it('sits still where it starts', () => {
    const s = summarize(standardParams);
    expect(s.tsh).toBeCloseTo(NORMAL_TSH, 1);
    expect(s.freeT4).toBeCloseTo(NORMAL_FT4, 0);
    expect(s.freeT3).toBeCloseTo(NORMAL_FT3, 1);
    expect(s.diagnosis).toBe('euthyroid');
  });

  it('puts all three hormones inside their reference ranges', () => {
    const s = summarize(standardParams);
    expect(inRange(s.tsh, TSH_RANGE)).toBe(true);
    expect(inRange(s.freeT4, FT4_RANGE)).toBe(true);
    expect(inRange(s.freeT3, FT3_RANGE)).toBe(true);
  });

  it('returns to the same place from anywhere', () => {
    const fromLow = equilibrate(standardParams, { tsh: 80, freeT4: 1, freeT3: 0.5 });
    const fromHigh = equilibrate(standardParams, { tsh: 0.01, freeT4: 60, freeT3: 20 });
    expect(fromLow.freeT4).toBeCloseTo(fromHigh.freeT4, 1);
    expect(fromLow.tsh).toBeCloseTo(fromHigh.tsh, 1);
  });
});

describe('the feedback curve', () => {
  it('falls steeply as T4 rises', () => {
    expect(tshSecretion(8, 1)).toBeGreaterThan(tshSecretion(16, 1));
    expect(tshSecretion(16, 1)).toBeGreaterThan(tshSecretion(32, 1));
  });

  it('raises TSH about tenfold when T4 halves', () => {
    // This is the relation that makes TSH the sensitive test, and it is
    // why a tenfold TSH can sit next to a barely-moved T4.
    const ratio = tshSecretion(8, 1) / tshSecretion(16, 1);
    expect(ratio).toBeGreaterThan(7);
    expect(ratio).toBeLessThan(20);
  });

  it('cannot rise at all without a pituitary', () => {
    expect(tshSecretion(1, 0)).toBe(0);
  });
});

describe('an underactive thyroid', () => {
  it('raises TSH and drops T4 when the gland is destroyed', () => {
    const s = summarize({ ...standardParams, thyroidCapacity: 0.15 });
    expect(s.diagnosis).toBe('primary hypothyroidism');
    expect(s.tsh).toBeGreaterThan(20);
    expect(s.freeT4).toBeLessThan(FT4_RANGE[0]);
  });

  it('shows a raised TSH before T4 has left its range', () => {
    // Subclinical hypothyroidism is not a mild TSH problem. It is the
    // pituitary working harder to keep T4 where it is.
    const s = summarize({ ...standardParams, thyroidCapacity: 0.4 });
    expect(s.diagnosis).toBe('subclinical hypothyroidism');
    expect(s.tsh).toBeGreaterThan(TSH_RANGE[1]);
    expect(inRange(s.freeT4, FT4_RANGE)).toBe(true);
  });

  it('gets worse as more of the gland is lost', () => {
    const mild = summarize({ ...standardParams, thyroidCapacity: 0.6 });
    const severe = summarize({ ...standardParams, thyroidCapacity: 0.1 });
    expect(severe.tsh).toBeGreaterThan(mild.tsh);
    expect(severe.freeT4).toBeLessThan(mild.freeT4);
  });

  it('cannot make hormone without iodine, however hard it is driven', () => {
    const s = summarize({ ...standardParams, iodine: 0.05 });
    expect(s.freeT4).toBeLessThan(FT4_RANGE[0]);
    expect(s.tsh).toBeGreaterThan(10);
    expect(s.notes.join(' ')).toMatch(/iodine/i);
  });
});

describe('an overactive thyroid', () => {
  it('suppresses TSH to nothing in Graves', () => {
    const s = summarize({ ...standardParams, tshReceptorAntibody: 1.2 });
    expect(s.diagnosis).toBe('primary hyperthyroidism');
    expect(s.tsh).toBeLessThan(0.1);
    expect(s.freeT4).toBeGreaterThan(FT4_RANGE[1]);
    expect(s.freeT3).toBeGreaterThan(FT3_RANGE[1]);
  });

  it('ignores the pituitary entirely, because the antibody does the driving', () => {
    const withPituitary = summarize({ ...standardParams, tshReceptorAntibody: 1.2 });
    const without = summarize({ ...standardParams, tshReceptorAntibody: 1.2, pituitaryFunction: 0 });
    expect(Math.abs(withPituitary.freeT4 - without.freeT4)).toBeLessThan(1);
  });

  it('raises the T3 to T4 ratio, because a driven gland favours T3', () => {
    expect(summarize({ ...standardParams, tshReceptorAntibody: 1.2 }).t3t4Ratio).toBeGreaterThan(
      summarize(standardParams).t3t4Ratio,
    );
  });

  it('is brought back into range by an antithyroid drug', () => {
    const treated = summarize({ ...standardParams, tshReceptorAntibody: 1.2, antithyroid: 0.75 });
    expect(inRange(treated.freeT4, FT4_RANGE)).toBe(true);
  });
});

describe('the traps', () => {
  it('leaves TSH low in pituitary failure, where a raised one would be expected', () => {
    // Reading the TSH alone here gives exactly the wrong answer. This is
    // the reason central hypothyroidism is missed.
    const s = summarize({ ...standardParams, pituitaryFunction: 0.02 });
    expect(s.diagnosis).toBe('central hypothyroidism');
    expect(s.freeT4).toBeLessThan(FT4_RANGE[0]);
    expect(s.tsh).toBeLessThan(TSH_RANGE[1]);
  });

  it('drops T3 alone in serious illness', () => {
    const s = summarize({ ...standardParams, deiodinase: 0.4 });
    expect(s.diagnosis).toBe('non-thyroidal illness');
    expect(s.freeT3).toBeLessThan(FT3_RANGE[0]);
    expect(s.freeT4).toBeCloseTo(NORMAL_FT4, 0);
    expect(inRange(s.tsh, TSH_RANGE)).toBe(true);
  });

  it('distinguishes too much levothyroxine from a naturally overactive gland', () => {
    const dosed = summarize({ ...standardParams, thyroidCapacity: 0.02, levothyroxine: 300 });
    expect(dosed.diagnosis).toBe('overtreated');
  });
});

describe('levothyroxine', () => {
  const noGland: ThyroidParams = { ...standardParams, thyroidCapacity: 0.02 };

  it('restores a patient with no gland at a full replacement dose', () => {
    const s = summarize({ ...noGland, levothyroxine: 112 });
    expect(inRange(s.freeT4, FT4_RANGE)).toBe(true);
    expect(inRange(s.tsh, TSH_RANGE)).toBe(true);
  });

  it('leaves TSH high if the dose is too small', () => {
    expect(summarize({ ...noGland, levothyroxine: 50 }).tsh).toBeGreaterThan(TSH_RANGE[1]);
  });

  it('suppresses TSH if the dose is too large', () => {
    expect(summarize({ ...noGland, levothyroxine: 200 }).tsh).toBeLessThan(TSH_RANGE[0]);
  });

  it('leaves T3 lower than a working gland would', () => {
    // Levothyroxine is T4 only, so all the T3 has to be converted. This
    // is why some patients on a perfect TSH still feel wrong.
    const replaced = summarize({ ...noGland, levothyroxine: 112 });
    const natural = summarize(standardParams);
    expect(replaced.freeT3).toBeLessThan(natural.freeT3);
  });
});

describe('how long it takes', () => {
  it('needs about six weeks for T4 to settle after a dose change', () => {
    // The clinical rule comes straight out of the one-week half-life:
    // five half-lives is thirty-five days.
    const noGland: ThyroidParams = { ...standardParams, thyroidCapacity: 0.02 };
    const start = equilibrate(noGland);
    const s = summarize({ ...noGland, levothyroxine: 112 }, start);
    expect(s.timeToSteady).toBeGreaterThan(3 * T4_HALFLIFE);
    expect(s.timeToSteady).toBeLessThan(8 * T4_HALFLIFE);
  });

  it('moves TSH long after T4 has stopped moving', () => {
    const noGland: ThyroidParams = { ...standardParams, thyroidCapacity: 0.02 };
    const start = equilibrate(noGland);
    const trace = simulateThyroid({ ...noGland, levothyroxine: 112 }, 60, start);
    const atWeek1 = trace.find((x) => x.t >= 7)!;
    const atWeek6 = trace.find((x) => x.t >= 42)!;
    // Measuring at a week would badly mislead you about the dose.
    expect(atWeek1.tsh).toBeGreaterThan(atWeek6.tsh * 3);
  });

  it('moves TSH before T4 when the gland fails', () => {
    const trace = simulateThyroid({ ...standardParams, thyroidCapacity: 0.15 }, 60, healthyAxis());
    const atWeek1 = trace.find((x) => x.t >= 7)!;
    const start = trace[0];
    const tshMoved = atWeek1.tsh / start.tsh;
    const t4Moved = start.freeT4 / atWeek1.freeT4;
    expect(tshMoved).toBeGreaterThan(t4Moved);
  });
});

describe('the integration', () => {
  it('agrees across step sizes', () => {
    const p: ThyroidParams = { ...standardParams, thyroidCapacity: 0.3 };
    const run = (dt: number) => {
      let s = healthyAxis();
      for (let i = 0; i < Math.round(60 / dt); i++) s = stepThyroid(s, p, dt);
      return s.freeT4;
    };
    expect(run(0.005)).toBeCloseTo(run(0.02), 1);
  });

  it('never goes negative or non-finite', () => {
    for (const thyroidCapacity of [0, 1, 3]) {
      for (const levothyroxine of [0, 400]) {
        for (const tshReceptorAntibody of [0, 2]) {
          const s = summarize({ ...standardParams, thyroidCapacity, levothyroxine, tshReceptorAntibody });
          for (const v of [s.tsh, s.freeT4, s.freeT3]) {
            expect(Number.isFinite(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });
});

describe('naming the pattern', () => {
  it('calls a low TSH with a low T4 central hypothyroidism, not hyperthyroidism', () => {
    // The trap. A failing pituitary cannot raise a TSH, so the pattern is
    // a low-ish TSH beside a frankly low T4 — the opposite of the mild
    // hyperthyroidism a low TSH would normally suggest. Getting the order
    // of these branches wrong labels the patient with the opposite of
    // what they have.
    const s = summarize({ ...standardParams, pituitaryFunction: 0.02 });
    expect(s.freeT4).toBeLessThan(FT4_RANGE[0]);
    expect(s.tsh).toBeLessThan(TSH_RANGE[1]);
    expect(s.diagnosis).toBe('central hypothyroidism');
  });

  it('still calls a low TSH with a normal T4 subclinical hyperthyroidism', () => {
    const s = summarize({ ...standardParams, tshReceptorAntibody: 0.5 });
    expect(s.tsh).toBeLessThan(TSH_RANGE[0]);
    expect(s.freeT4).toBeLessThanOrEqual(FT4_RANGE[1]);
    expect(s.diagnosis).toBe('subclinical hyperthyroidism');
  });

  it('calls a high TSH with a low T4 primary hypothyroidism, whatever else is true', () => {
    expect(summarize({ ...standardParams, thyroidCapacity: 0.15 }).diagnosis).toBe('primary hypothyroidism');
  });
});
