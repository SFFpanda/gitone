import { describe, expect, it } from 'vitest';
import {
  poiseuilleFlow,
  summarize,
  simulateFlow,
  viscosityOf,
  TURBULENT_THRESHOLD,
  type FlowParams,
} from './bloodFlow';

const normal: FlowParams = {
  radius: 1.5,
  length: 10,
  pressureDrop: 10,
  hematocrit: 45,
  parallelVessels: 1,
  seriesSegments: 1,
};

describe('viscosity', () => {
  it('matches plasma with no cells in it', () => {
    expect(viscosityOf(0)).toBeCloseTo(1.2, 1);
  });

  it('is about 4 cP at a normal haematocrit, like whole blood', () => {
    const mu = viscosityOf(45);
    expect(mu).toBeGreaterThan(3.3);
    expect(mu).toBeLessThan(4.3);
  });

  it('climbs steeply in polycythaemia', () => {
    // This is why a haematocrit of 65 is dangerous even though the blood
    // carries more oxygen per millilitre: it stops flowing properly.
    expect(viscosityOf(65) / viscosityOf(45)).toBeGreaterThan(1.5);
  });
});

describe("Poiseuille's law", () => {
  it('gives the fourth power of radius', () => {
    const narrow = poiseuilleFlow(normal, 1);
    const wide = poiseuilleFlow(normal, 2);
    // Twice the radius, sixteen times the flow.
    expect(wide / narrow).toBeCloseTo(16, 1);
  });

  it('is linear in pressure drop', () => {
    const a = summarize(normal).flow;
    const b = summarize({ ...normal, pressureDrop: 20 }).flow;
    expect(b / a).toBeCloseTo(2, 2);
  });

  it('is inversely proportional to length', () => {
    const a = summarize(normal).flow;
    const b = summarize({ ...normal, length: 20 }).flow;
    expect(b / a).toBeCloseTo(0.5, 2);
  });

  it('halves the flow when the blood is twice as thick', () => {
    const thin = summarize({ ...normal, hematocrit: 0 });
    const thick = summarize({ ...normal, hematocrit: 45 });
    expect(thin.flow / thick.flow).toBeCloseTo(thick.viscosity / thin.viscosity, 1);
  });

  it('loses nearly half its flow to a 10% narrowing', () => {
    // The clinically important consequence of the fourth power: a lesion
    // you can barely see on an angiogram already matters.
    const open = poiseuilleFlow(normal, 1.5);
    const narrowed = poiseuilleFlow(normal, 1.5 * 0.9);
    expect(narrowed / open).toBeCloseTo(0.9 ** 4, 3);
    expect(narrowed / open).toBeLessThan(0.67);
  });
});

describe('networks', () => {
  it('adds resistance in series', () => {
    const one = summarize(normal);
    const three = summarize({ ...normal, seriesSegments: 3 });
    expect(three.resistance / one.resistance).toBeCloseTo(3, 3);
  });

  it('divides resistance in parallel', () => {
    const one = summarize(normal);
    const four = summarize({ ...normal, parallelVessels: 4 });
    expect(four.resistance / one.resistance).toBeCloseTo(0.25, 3);
    expect(four.flow / one.flow).toBeCloseTo(4, 2);
  });

  it('is why the capillary bed has a low resistance despite tiny vessels', () => {
    // Billions of very narrow tubes in parallel carry more than one wide one.
    const single = summarize({ ...normal, radius: 1.5, parallelVessels: 1 });
    const bed = summarize({ ...normal, radius: 0.3, parallelVessels: 10000 });
    expect(bed.flow).toBeGreaterThan(single.flow);
  });
});

describe('turbulence', () => {
  it('stays laminar in a normal vessel', () => {
    const s = summarize(normal);
    expect(s.reynolds).toBeLessThan(TURBULENT_THRESHOLD);
    expect(s.turbulent).toBe(false);
  });

  it('turns turbulent in a wide, fast vessel', () => {
    const s = summarize({ ...normal, radius: 4, pressureDrop: 40 });
    expect(s.reynolds).toBeGreaterThan(TURBULENT_THRESHOLD);
    expect(s.turbulent).toBe(true);
  });
});

describe('the sweep', () => {
  it('returns a monotonically rising curve', () => {
    const curve = simulateFlow(normal);
    for (let i = 1; i < curve.flow.length; i++) {
      expect(curve.flow[i]).toBeGreaterThanOrEqual(curve.flow[i - 1]);
    }
  });

  it('agrees with the point calculation at the chosen radius', () => {
    const curve = simulateFlow(normal);
    const i = curve.radius.findIndex((r) => r >= normal.radius);
    const direct = summarize(normal).flow;
    expect(curve.flow[i]).toBeCloseTo(direct, 0);
  });
});
