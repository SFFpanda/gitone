import { describe, expect, it } from 'vitest';
import {
  DETECTION_LIMIT,
  simulateImmune,
  standardParams,
  summarize,
  type ImmuneParams,
} from './immune';

const primary = standardParams;
const secondary: ImmuneParams = { ...primary, priorMemory: 2.1 };
const vaccinated: ImmuneParams = { ...primary, priorMemory: 3 };

describe('a primary infection', () => {
  it('runs its course in about a week', () => {
    const s = summarize(primary);
    expect(s.outcome).toBe('cleared');
    expect(s.clearedOn).toBeGreaterThan(4);
    expect(s.clearedOn).toBeLessThan(10);
  });

  it('lets the pathogen multiply far above the dose before anything stops it', () => {
    const s = summarize(primary);
    expect(s.peakPathogen).toBeGreaterThan(primary.inoculum * 100);
    expect(s.peakDay).toBeGreaterThan(2);
  });

  it('takes days to make antibody, which is the lag that makes you ill', () => {
    const s = summarize(primary);
    expect(s.antibodyOn).toBeGreaterThan(1.5);
    expect(s.peakAntibody).toBeGreaterThan(300);
  });

  it('leaves memory behind', () => {
    expect(summarize(primary).finalMemory).toBeGreaterThan(1);
  });

  it('peaks in pathogen before it peaks in antibody', () => {
    const trace = simulateImmune(primary);
    const peakPathogenAt = trace.reduce((a, b) => (b.pathogen > a.pathogen ? b : a)).t;
    const peakAntibodyAt = trace.reduce((a, b) => (b.antibody > a.antibody ? b : a)).t;
    expect(peakAntibodyAt).toBeGreaterThan(peakPathogenAt);
  });
});

describe('a secondary infection', () => {
  it('is faster, smaller and less unpleasant', () => {
    // The textbook figure: this is the entire argument for vaccination.
    const first = summarize(primary);
    const second = summarize(secondary);
    expect(second.peakPathogen).toBeLessThan(first.peakPathogen / 10);
    expect(second.clearedOn).toBeLessThan(first.clearedOn / 1.5);
    expect(second.illnessBurden).toBeLessThan(first.illnessBurden / 2);
  });

  it('reaches a higher antibody titre, sooner', () => {
    const first = summarize(primary);
    const second = summarize(secondary);
    expect(second.peakAntibody).toBeGreaterThan(first.peakAntibody);
    expect(second.antibodyOn).toBeLessThan(first.antibodyOn);
  });

  it('is already ahead on day five, by more than an order of magnitude', () => {
    const at = (p: ImmuneParams) => simulateImmune(p).find((x) => x.t >= 5)!.antibody;
    expect(at(secondary)).toBeGreaterThan(at(primary) * 10);
  });

  it('is what vaccination buys, without the illness', () => {
    const v = summarize(vaccinated);
    expect(v.illnessBurden).toBeLessThan(summarize(primary).illnessBurden / 3);
    expect(v.outcome).toBe('cleared');
  });
});

describe('when the response fails', () => {
  it('cannot clear anything without T cell help', () => {
    // Advanced HIV: the innate system alone holds a line but never wins.
    const s = summarize({ ...primary, tCellHelp: 0.15 });
    expect(s.outcome).toBe('chronic');
    expect(s.peakAntibody).toBeLessThan(1);
    expect(s.illnessBurden).toBeGreaterThan(summarize(primary).illnessBurden * 4);
  });

  it('clears late when the adaptive response is slow', () => {
    const s = summarize({ ...primary, adaptiveSpeed: 0.35 });
    expect(s.clearedOn).toBeGreaterThan(summarize(primary).clearedOn * 2);
    expect(s.illnessBurden).toBeGreaterThan(summarize(primary).illnessBurden * 2);
  });

  it('lets a weak innate system give the pathogen a bigger head start', () => {
    const weak = summarize({ ...primary, innateStrength: 0.3 });
    expect(weak.peakPathogen).toBeGreaterThan(summarize(primary).peakPathogen);
  });

  it('cannot finish the job on innate immunity alone', () => {
    // Innate immunity slows a pathogen; without lymphocytes it holds a
    // line indefinitely rather than winning. Turn it up far enough and it
    // can clear a small dose, but only at twice the cost in illness.
    const alone = summarize({ ...primary, adaptiveSpeed: 0.02, tCellHelp: 0.02 });
    expect(alone.outcome).toBe('chronic');
    expect(Number.isNaN(alone.clearedOn)).toBe(true);

    const strong = summarize({ ...primary, innateStrength: 3, adaptiveSpeed: 0.02, tCellHelp: 0.02 });
    expect(strong.outcome).toBe('cleared');
    expect(strong.illnessBurden).toBeGreaterThan(summarize(primary).illnessBurden * 1.8);
  });
});

describe('the trace itself', () => {
  it('starts at the inoculum with no antibody in a naive host', () => {
    const trace = simulateImmune(primary);
    expect(trace[0].pathogen).toBeCloseTo(primary.inoculum, 0);
    expect(trace[0].antibody).toBeCloseTo(0, 6);
    expect(trace[0].memory).toBeCloseTo(0, 6);
  });

  it('starts with antibody already present in a primed host', () => {
    expect(simulateImmune(secondary)[0].memory).toBeGreaterThan(0);
    expect(summarize(secondary).antibodyOn).toBeCloseTo(0, 1);
  });

  it('covers the days asked for', () => {
    const trace = simulateImmune({ ...primary, days: 20 });
    expect(trace[trace.length - 1].t).toBeCloseTo(20, 0);
  });

  it('never goes negative, never goes non-finite, never exceeds carrying capacity', () => {
    let bad = 0;
    for (const growthRate of [0.8, 2.2, 5]) {
      for (const priorMemory of [0, 1.5, 4]) {
        for (const tCellHelp of [0.05, 1, 2]) {
          for (const x of simulateImmune({ ...primary, growthRate, priorMemory, tCellHelp, days: 30 })) {
            for (const v of [x.pathogen, x.innate, x.effector, x.memory, x.antibody, x.symptoms]) {
              if (!Number.isFinite(v) || v < 0) bad++;
            }
            if (x.pathogen > 1.0001e6) bad++;
            if (x.symptoms > 1.0001) bad++;
          }
        }
      }
    }
    expect(bad).toBe(0);
  });

  it('agrees with the summary about when the pathogen was cleared', () => {
    const s = summarize(primary);
    const trace = simulateImmune(primary);
    const at = trace.find((x) => x.t >= s.clearedOn)!;
    expect(at.pathogen).toBeLessThan(DETECTION_LIMIT * 1.5);
  });
});
