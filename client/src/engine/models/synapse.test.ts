import { describe, expect, it } from 'vitest';
import {
  THRESHOLD,
  occupancyOf,
  simulateSynapse,
  standardParams,
  summarize,
  twitchFrom,
  type SynapseParams,
} from './synapse';

const healthy = standardParams;
const myasthenia: SynapseParams = { ...healthy, receptorDensity: 0.28 };
const lambertEaton: SynapseParams = { ...healthy, calciumEntry: 0.3 };
const botulinum: SynapseParams = { ...healthy, releaseMachinery: 0.08 };

describe('a healthy junction', () => {
  it('has a safety factor of about four', () => {
    // The margin is the point: a normal endplate potential is several
    // times what is needed, and nothing fails until that margin is gone.
    const s = summarize(healthy);
    expect(s.safetyFactor).toBeGreaterThan(3);
    expect(s.safetyFactor).toBeLessThan(5);
    expect(s.firstEpp).toBeGreaterThan(THRESHOLD * 3);
  });

  it('fires on every impulse of the train', () => {
    expect(summarize(healthy).firedCount).toBe(healthy.impulses);
  });

  it('does not fade', () => {
    expect(summarize(healthy).trainOfFourRatio).toBeGreaterThan(0.95);
    expect(summarize(healthy).pattern).toBe('normal');
  });

  it('still runs its vesicle store down, it just does not matter', () => {
    // This is the heart of it. A healthy junction depletes as much as a
    // sick one; it simply has the margin to absorb it.
    const s = summarize(healthy);
    expect(s.fourthEpp).toBeLessThan(s.firstEpp * 0.9);
    expect(s.fourthEpp).toBeGreaterThan(THRESHOLD);
  });
});

describe('myasthenia gravis', () => {
  it('fades, from the same rundown a healthy junction shrugs off', () => {
    const sick = summarize(myasthenia);
    const well = summarize(healthy);
    const rundown = (s: { firstEpp: number; fourthEpp: number }) => s.fourthEpp / s.firstEpp;
    // Identical electrical rundown...
    expect(rundown(sick)).toBeCloseTo(rundown(well), 1);
    // ...and a completely different muscle.
    expect(sick.trainOfFourRatio).toBeLessThan(0.7);
    expect(well.trainOfFourRatio).toBeGreaterThan(0.95);
    expect(sick.pattern).toBe('fade');
  });

  it('has almost no safety factor left', () => {
    expect(summarize(myasthenia).safetyFactor).toBeLessThan(1.5);
  });

  it('is helped by an anticholinesterase', () => {
    const treated = summarize({ ...myasthenia, esterase: 0.3 });
    expect(treated.firstEpp).toBeGreaterThan(summarize(myasthenia).firstEpp);
    expect(treated.trainOfFourRatio).toBeGreaterThan(summarize(myasthenia).trainOfFourRatio);
  });
});

describe('Lambert–Eaton', () => {
  it('starts weak', () => {
    expect(summarize(lambertEaton).firstEpp).toBeLessThan(summarize(healthy).firstEpp / 2);
  });

  it('warms up at high frequency, which is how it is told from myasthenia', () => {
    const fast = summarize({ ...lambertEaton, frequency: 50, impulses: 20 });
    expect(fast.pattern).toBe('facilitation');
    expect(fast.trainOfFourRatio).toBeGreaterThan(1.15);
  });

  it('is the opposite of myasthenia at high frequency', () => {
    const le = summarize({ ...lambertEaton, frequency: 50, impulses: 20 });
    const mg = summarize({ ...myasthenia, frequency: 50, impulses: 20 });
    expect(le.trainOfFourRatio).toBeGreaterThan(mg.trainOfFourRatio);
  });
});

describe('the drugs', () => {
  it('blocks the muscle with curare', () => {
    expect(summarize({ ...healthy, competitiveBlocker: 6 }).pattern).toBe('block');
  });

  it('reverses curare with an anticholinesterase, because the block is competitive', () => {
    const blocked = summarize({ ...healthy, competitiveBlocker: 2.5 });
    const reversed = summarize({ ...healthy, competitiveBlocker: 2.5, esterase: 0.2 });
    expect(reversed.firstEpp).toBeGreaterThan(blocked.firstEpp * 1.3);
  });

  it('does not reverse botulinum, because there is nothing left to release', () => {
    // The clinical distinction that matters: one blocks the receptor and
    // can be out-competed; the other destroys the release machinery.
    const blocked = summarize(botulinum);
    const attempted = summarize({ ...botulinum, esterase: 0.2 });
    expect(blocked.pattern).toBe('block');
    expect(attempted.pattern).toBe('block');
    expect(attempted.firedCount).toBe(0);
  });

  it('eventually blocks through desensitisation when the esterase is poisoned', () => {
    // A nerve agent first floods the junction and then paralyses it,
    // because receptors held open stop responding.
    const agent = summarize({ ...healthy, esterase: 0.03, frequency: 20, impulses: 60 });
    expect(agent.firstEpp).toBeGreaterThan(summarize(healthy).firstEpp);
    expect(agent.firedCount).toBeLessThan(15);
  });
});

describe('the pieces', () => {
  it('needs more transmitter to reach the same occupancy when a blocker is present', () => {
    expect(occupancyOf(30, 2)).toBeLessThan(occupancyOf(30, 0));
    // Competitive, so it can always be beaten by enough transmitter.
    expect(occupancyOf(100000, 2)).toBeGreaterThan(0.95);
  });

  it('turns an endplate potential into the share of fibres that fire', () => {
    expect(twitchFrom(THRESHOLD)).toBeCloseTo(0.5, 2);
    expect(twitchFrom(THRESHOLD * 3)).toBeGreaterThan(0.99);
    expect(twitchFrom(THRESHOLD * 0.3)).toBeLessThan(0.03);
  });

  it('accumulates calcium through a fast train', () => {
    const trace = simulateSynapse({ ...healthy, frequency: 50, impulses: 10 });
    const early = trace.find((x) => x.t >= 20)!;
    const late = trace.find((x) => x.t >= 180)!;
    expect(late.calcium).toBeGreaterThan(early.calcium);
  });

  it('runs the vesicle pool down and refills it', () => {
    const trace = simulateSynapse({ ...healthy, frequency: 50, impulses: 10 });
    const lowest = Math.min(...trace.map((x) => x.pool));
    expect(lowest).toBeLessThan(0.9);
    expect(trace[trace.length - 1].pool).toBeGreaterThan(lowest);
  });

  it('never produces a negative or non-finite endplate potential', () => {
    // Assert once per sweep rather than once per sample: a train at 1 Hz is
    // a hundred thousand steps, and an expect() each would take minutes.
    let bad = 0;
    for (const receptorDensity of [0, 1, 2]) {
      for (const esterase of [0.02, 1, 3]) {
        for (const frequency of [1, 50, 200]) {
          for (const x of simulateSynapse({ ...healthy, receptorDensity, esterase, frequency, impulses: 8 })) {
            if (!Number.isFinite(x.epp) || x.epp < 0 || x.occupancy > 1 || x.occupancy < 0) bad++;
          }
        }
      }
    }
    expect(bad).toBe(0);
  });
});
