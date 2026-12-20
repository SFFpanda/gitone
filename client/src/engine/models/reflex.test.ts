import { describe, expect, it } from 'vitest';
import {
  standardParams,
  summarize,
  traceReflex,
  twitchCurve,
  type ReflexParams,
} from './reflex';

const normal = standardParams;

describe('a normal knee jerk', () => {
  it('comes back in about 25 milliseconds', () => {
    // Two conduction legs of roughly 0.6 m, one synapse, then the muscle.
    const s = summarize(normal);
    expect(s.latency).toBeGreaterThan(18);
    expect(s.latency).toBeLessThan(32);
  });

  it('is graded two out of four', () => {
    expect(summarize(normal).grade).toBe(2);
    expect(summarize(normal).amplitude).toBeCloseTo(1, 1);
  });

  it('passes through six stations, none of them blocked', () => {
    const stations = traceReflex(normal);
    expect(stations).toHaveLength(6);
    expect(stations.some((x) => x.blocked)).toBe(false);
    expect(stations[0].arrivesAt).toBe(0);
    // Time never runs backwards along the arc, and the muscle is last.
    for (let i = 1; i < stations.length; i++) {
      expect(stations[i].arrivesAt).toBeGreaterThanOrEqual(stations[i - 1].arrivesAt);
    }
    expect(stations[5].arrivesAt).toBeGreaterThan(20);
  });

  it('localises nothing, because there is nothing to localise', () => {
    expect(summarize(normal).lesionAt).toBe(null);
  });

  it('does not run on after the tap', () => {
    expect(summarize(normal).clonus).toBe(false);
  });
});

describe('where the arc breaks', () => {
  const cases: [string, Partial<ReflexParams>, string][] = [
    ['a dead sensory nerve', { afferentConduction: 0 }, 'Ia afferent'],
    ['a dead motor nerve', { efferentConduction: 0 }, 'Motor axon'],
    ['no spindle', { spindleSensitivity: 0 }, 'Muscle spindle'],
    ['no motor neurons', { motorNeuronPool: 0 }, 'Motor neuron'],
    ['no muscle', { muscle: 0 }, 'Muscle'],
  ];

  for (const [name, patch, station] of cases) {
    it(`finds ${name} at the right station`, () => {
      const s = summarize({ ...normal, ...patch });
      expect(s.grade).toBe(0);
      expect(s.lesionAt).toBe(station);
      expect(s.localises).toBeTruthy();
    });
  }

  it('reports no latency at all when nothing comes back', () => {
    // A broken arc has no latency; reporting a number would be a lie.
    expect(Number.isNaN(summarize({ ...normal, afferentConduction: 0 }).latency)).toBe(true);
  });
});

describe('the clinical patterns', () => {
  it('makes the reflex brisk and clonic when descending inhibition is lost', () => {
    // An upper motor neuron lesion releases the cord: hyperreflexia.
    const umn = summarize({ ...normal, descendingInhibition: 0 });
    expect(umn.amplitude).toBeGreaterThan(2.5);
    expect(umn.grade).toBe(4);
    expect(umn.clonus).toBe(true);
  });

  it('damps the reflex when the anterior horn cells are lost', () => {
    const lmn = summarize({ ...normal, motorNeuronPool: 0.12 });
    expect(lmn.grade).toBe(1);
    expect(lmn.gradeLabel).toContain('educed');
  });

  it('damps it for a myopathy too, which is why the reflex cannot tell them apart', () => {
    const myopathy = summarize({ ...normal, muscle: 0.3 });
    expect(myopathy.grade).toBe(1);
  });

  it('slows conduction without abolishing the reflex in demyelination', () => {
    const slow = summarize({ ...normal, afferentConduction: 0.3 });
    expect(slow.latency).toBeGreaterThan(summarize(normal).latency * 1.5);
    expect(slow.grade).toBeGreaterThan(0);
  });
});

describe('reinforcement', () => {
  it('lifts a weak reflex across the grading boundary', () => {
    // The Jendrassik manoeuvre is why a reflex is never called absent on
    // one attempt: a gentle tap plus clenched teeth is a normal reflex.
    const weak = summarize({ ...normal, tapStrength: 0.3 });
    const reinforced = summarize({ ...normal, tapStrength: 0.3, jendrassik: true });
    expect(weak.grade).toBe(1);
    expect(reinforced.amplitude).toBeGreaterThan(weak.amplitude);
    expect(reinforced.grade).toBe(2);
  });

  it('does not push a normal reflex into the brisk range', () => {
    expect(summarize({ ...normal, jendrassik: true }).grade).toBe(2);
  });

  it('cannot rescue a broken arc', () => {
    expect(summarize({ ...normal, afferentConduction: 0, jendrassik: true }).grade).toBe(0);
  });
});

describe('the twitch', () => {
  it('stays flat until the signal has had time to travel', () => {
    const curve = twitchCurve(normal);
    const latency = summarize(normal).latency;
    const before = curve.force.filter((_, i) => curve.t[i] < latency - 2);
    expect(Math.max(...before)).toBeLessThan(0.02);
  });

  it('rises and falls back', () => {
    const curve = twitchCurve(normal);
    const peak = Math.max(...curve.force);
    expect(peak).toBeGreaterThan(0.5);
    expect(curve.force[curve.force.length - 1]).toBeLessThan(peak * 0.35);
  });

  it('is flat throughout when the arc is broken', () => {
    const curve = twitchCurve({ ...normal, efferentConduction: 0 });
    expect(Math.max(...curve.force)).toBeLessThan(0.02);
  });

  it('is finite everywhere, across the whole parameter space', () => {
    let bad = 0;
    for (const descendingInhibition of [0, 0.5, 1]) {
      for (const tapStrength of [0.05, 0.5, 1]) {
        for (const muscle of [0, 0.5, 1.5]) {
          const curve = twitchCurve({ ...normal, descendingInhibition, tapStrength, muscle });
          for (const f of curve.force) if (!Number.isFinite(f) || f < 0) bad++;
          for (const t of curve.t) if (!Number.isFinite(t)) bad++;
        }
      }
    }
    expect(bad).toBe(0);
  });
});
