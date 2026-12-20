import { describe, expect, it } from 'vitest';
import {
  firingRate,
  simulateBaroreflex,
  standardParams,
  summarize,
  FIRING_AT_SETPOINT,
  RESTING_MAP,
  type BaroParams,
} from './baroreflex';

const quiet: BaroParams = { ...standardParams, challenge: 'step', severity: 0 };

describe('the sensor', () => {
  it('fires at its reference rate at the set point', () => {
    expect(firingRate(RESTING_MAP)).toBeCloseTo(FIRING_AT_SETPOINT, 5);
  });

  it('fires faster as pressure rises', () => {
    expect(firingRate(120)).toBeGreaterThan(firingRate(93));
    expect(firingRate(60)).toBeLessThan(firingRate(93));
  });

  it('saturates at both ends, so it cannot report extremes', () => {
    // A patient in deep shock has already lost the signal: the receptors
    // are silent and cannot report that things are getting worse.
    expect(firingRate(30)).toBeLessThan(5);
    expect(firingRate(200)).toBeGreaterThan(78);
  });

  it('slides with the set point, as it does in chronic hypertension', () => {
    expect(firingRate(140, 140)).toBeCloseTo(FIRING_AT_SETPOINT, 5);
    // The same patient now reads a normal pressure as too low.
    expect(firingRate(93, 140)).toBeLessThan(FIRING_AT_SETPOINT);
  });
});

describe('at rest', () => {
  it('sits still at the set point', () => {
    const s = summarize(quiet);
    expect(s.settled).toBeCloseTo(RESTING_MAP, 0);
    expect(s.oscillating).toBe(false);
  });

  it('holds a resting heart rate', () => {
    const trace = simulateBaroreflex(quiet);
    expect(trace[trace.length - 1].heartRate).toBeCloseTo(72, 0);
  });
});

describe('haemorrhage', () => {
  it('falls much further with the reflex switched off', () => {
    const on = summarize({ ...standardParams, reflexOn: true });
    const off = summarize({ ...standardParams, reflexOn: false });
    expect(off.settled).toBeLessThan(on.settled - 10);
  });

  it('defends the pressure with a tachycardia', () => {
    const s = summarize(standardParams);
    expect(s.correction).toBeGreaterThan(0.6);
    expect(s.peakHeartRate).toBeGreaterThan(78);
  });

  it('cannot keep up with a large enough bleed', () => {
    const small = summarize({ ...standardParams, severity: 0.3 });
    const large = summarize({ ...standardParams, severity: 0.95 });
    expect(large.settled).toBeLessThan(small.settled);
  });

  it('hides the loss: the pressure looks nearly normal while output does not', () => {
    // The teaching point of the whole simulator. Blood pressure is the
    // last thing to fall, so a normal pressure is not reassurance.
    const trace = simulateBaroreflex(standardParams);
    const end = trace[trace.length - 1];
    expect(end.map).toBeGreaterThan(85);
    expect(end.cardiacOutput).toBeLessThan(4.6);
  });
});

describe('standing up', () => {
  it('dips and then recovers', () => {
    const s = summarize({ ...standardParams, challenge: 'standing', severity: 0.6 });
    expect(s.nadir).toBeLessThan(s.settled - 8);
    expect(s.recoveryTime).toBeGreaterThan(0);
    expect(s.recoveryTime).toBeLessThan(30);
  });

  it('leaves an old or neuropathic patient hypotensive', () => {
    const young = summarize({ ...standardParams, challenge: 'standing', severity: 0.6, gain: 1 });
    const old = summarize({ ...standardParams, challenge: 'standing', severity: 0.6, gain: 0.25 });
    expect(old.settled).toBeLessThan(young.settled - 4);
    expect(old.correction).toBeLessThan(young.correction);
  });
});

describe('stability', () => {
  it('settles with a normal gain and a short delay', () => {
    expect(summarize({ ...standardParams, challenge: 'step', severity: 0.5 }).oscillating).toBe(false);
  });

  it('oscillates when the gain is high and the delay is long', () => {
    // The control-systems lesson: a negative feedback loop with enough
    // gain and enough phase lag stops stabilising and starts ringing.
    const s = summarize({ ...standardParams, challenge: 'step', severity: 0.5, gain: 4, delay: 4, tau: 2 });
    expect(s.oscillating).toBe(true);
  });

  it('rings harder the higher the gain, at the same delay', () => {
    const swingAt = (gain: number) =>
      summarize({ ...standardParams, challenge: 'step', severity: 0.5, gain, delay: 4, tau: 2 }).swing;
    expect(swingAt(0.2)).toBeLessThan(swingAt(1));
    expect(swingAt(1)).toBeLessThan(swingAt(4));
  });

  it('is calmed again by dropping the gain far enough', () => {
    const tame = summarize({ ...standardParams, challenge: 'step', severity: 0.5, gain: 0.2, delay: 4, tau: 2 });
    expect(tame.oscillating).toBe(false);
  });

  it('is stable at a high gain once the delay is short', () => {
    // Gain alone is not the villain: it is gain combined with lag.
    const s = summarize({ ...standardParams, challenge: 'step', severity: 0.5, gain: 4, delay: 0.3, tau: 6 });
    expect(s.oscillating).toBe(false);
  });
});

describe('the trace', () => {
  it('runs for the full duration at the requested resolution', () => {
    const trace = simulateBaroreflex(standardParams, 60, 0.02);
    expect(trace.length).toBe(3001);
    expect(trace[trace.length - 1].t).toBeCloseTo(60, 5);
  });

  it('never produces a negative or absurd pressure', () => {
    for (const challenge of ['haemorrhage', 'standing', 'valsalva', 'step'] as const) {
      for (const x of simulateBaroreflex({ ...standardParams, challenge, severity: 1 })) {
        expect(x.map).toBeGreaterThan(0);
        expect(x.map).toBeLessThan(250);
        expect(Number.isFinite(x.map)).toBe(true);
      }
    }
  });
});
