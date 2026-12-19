import { describe, expect, it } from 'vitest';
import { integrate } from './solver';

describe('RK4 solver', () => {
  it('solves exponential decay close to the exact answer', () => {
    const k = 0.3;
    const r = integrate((_t, y) => [-k * y[0]], [100], 0, 10, 0.1);
    const exact = 100 * Math.exp(-k * 10);
    expect(r.y[r.y.length - 1][0]).toBeCloseTo(exact, 6);
  });

  it('ends exactly at t1 even when dt does not divide the span', () => {
    const r = integrate((_t, y) => [y[0]], [1], 0, 1, 0.3);
    expect(r.t[r.t.length - 1]).toBeCloseTo(1, 12);
    expect(r.y[r.y.length - 1][0]).toBeCloseTo(Math.E, 3);
  });

  it('handles a two-variable system (simple harmonic motion)', () => {
    const r = integrate((_t, [x, v]) => [v, -x], [1, 0], 0, Math.PI, 0.01);
    expect(r.y[r.y.length - 1][0]).toBeCloseTo(-1, 6);
  });
});
