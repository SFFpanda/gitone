import { describe, expect, it } from 'vitest';
import {
  findThreshold,
  restingState,
  simulateHH,
  summarize,
  V_REST,
  type HHParams,
} from './hodgkinHuxley';

const base: HHParams = {
  stimAmp: 10,
  stimDur: 1,
  stimStart: 5,
  pulses: 1,
  pulseGap: 15,
  naBlock: 0,
  kBlock: 0,
  temp: 6.3,
  duration: 50,
};

describe('Hodgkin–Huxley model', () => {
  it('rests near −65 mV with no stimulus', () => {
    const r = simulateHH({ ...base, stimAmp: 0 });
    expect(r.v[0]).toBeCloseTo(V_REST, 6);
    // Still at rest at the end: the steady state is genuinely steady.
    expect(r.v[r.v.length - 1]).toBeCloseTo(V_REST, 1);
    expect(summarize(r).spikes).toBe(0);
  });

  it('has textbook resting gate values (m low, h high, n low)', () => {
    const [, m, h, n] = restingState();
    expect(m).toBeCloseTo(0.053, 2);
    expect(h).toBeCloseTo(0.596, 2);
    expect(n).toBeCloseTo(0.318, 2);
  });

  it('fires one action potential that overshoots 0 mV', () => {
    const s = summarize(simulateHH(base));
    expect(s.spikes).toBe(1);
    expect(s.peak).toBeGreaterThan(20);
    expect(s.peak).toBeLessThan(60); // below the sodium reversal potential
  });

  it('shows after-hyperpolarization below the resting potential', () => {
    const s = summarize(simulateHH(base));
    expect(s.afterHyperpolarization).not.toBeNull();
    expect(s.afterHyperpolarization!).toBeLessThan(V_REST);
  });

  it('is all-or-none: just under threshold is silent, just over fires', () => {
    const threshold = findThreshold(base);
    expect(threshold).not.toBeNull();
    const below = summarize(simulateHH({ ...base, stimAmp: threshold! - 0.5 }));
    const above = summarize(simulateHH({ ...base, stimAmp: threshold! + 0.5 }));
    expect(below.spikes).toBe(0);
    expect(above.spikes).toBe(1);
    // All-or-none: a 4× stimulus barely changes the spike height, and the
    // extra few mV come from the stimulus current itself, not a bigger spike.
    const huge = summarize(simulateHH({ ...base, stimAmp: threshold! * 4 }));
    expect(Math.abs(huge.peak - above.peak)).toBeLessThan(6);
  });

  it('blocking sodium (TTX or lidocaine) abolishes the spike', () => {
    const s = summarize(simulateHH({ ...base, stimAmp: 20, naBlock: 0.9 }));
    expect(s.spikes).toBe(0);
  });

  it('blocking potassium (TEA) widens the spike', () => {
    const normal = summarize(simulateHH(base));
    const tea = summarize(simulateHH({ ...base, kBlock: 0.8 }));
    expect(tea.spikeWidth!).toBeGreaterThan(normal.spikeWidth!);
  });

  it('a second pulse inside the refractory period fails to fire', () => {
    const paired = (gap: number) =>
      summarize(simulateHH({ ...base, stimAmp: 12, pulses: 2, pulseGap: gap, duration: 60 })).spikes;
    expect(paired(3)).toBe(1); // still refractory
    expect(paired(25)).toBe(2); // recovered
  });

  it('warming speeds the spike up', () => {
    const cold = summarize(simulateHH({ ...base, temp: 6.3 }));
    const warm = summarize(simulateHH({ ...base, temp: 18 }));
    expect(warm.spikeWidth!).toBeLessThan(cold.spikeWidth!);
  });

  it('a long suprathreshold current fires repeatedly', () => {
    const s = summarize(simulateHH({ ...base, stimAmp: 15, stimDur: 40, duration: 60 }));
    expect(s.spikes).toBeGreaterThan(2);
  });
});
