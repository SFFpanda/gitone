import { describe, expect, it } from 'vitest';
import {
  GLUCOSE_TM,
  L_PER_DAY_PER_GFR,
  simulateNephron,
  spilledGlucose,
  summarize,
  type NephronParams,
} from './nephron';

const normal: NephronParams = {
  gfr: 125,
  plasmaOsm: 290,
  adh: 0.5,
  aldosterone: 0.6,
  medullaryOsm: 1200,
  loopFunction: 1,
  distalFunction: 1,
  proximalFunction: 0.67,
  plasmaGlucose: 90,
};

const seg = (p: NephronParams, name: string) => {
  const found = simulateNephron(p).find((x) => x.name === name);
  if (!found) throw new Error(`no segment ${name}`);
  return found;
};

describe('the filtered load', () => {
  it('filters 180 litres a day at a normal GFR', () => {
    expect(summarize(normal).filtered).toBeCloseTo(125 * L_PER_DAY_PER_GFR, 5);
    expect(summarize(normal).filtered).toBeCloseTo(180, 0);
  });

  it('scales with GFR', () => {
    expect(summarize({ ...normal, gfr: 60 }).filtered).toBeCloseTo(86.4, 1);
  });
});

describe('the profile down the tubule', () => {
  it('leaves the proximal tubule at plasma strength', () => {
    // The proximal tubule takes salt and water in the same proportion, so
    // it changes the volume enormously and the concentration not at all.
    const pct = seg(normal, 'Proximal tubule');
    expect(pct.osmolality).toBeCloseTo(290, 0);
    expect(pct.volume).toBeCloseTo(59.4, 0);
  });

  it('concentrates the fluid at the bend of the loop', () => {
    const bend = seg(normal, 'Loop, descending');
    expect(bend.osmolality).toBeCloseTo(1200, 0);
    expect(bend.volume).toBeLessThan(seg(normal, 'Proximal tubule').volume);
  });

  it('leaves the ascending limb weaker than plasma', () => {
    // The only segment that dilutes. Salt out, water cannot follow.
    const tal = seg(normal, 'Loop, ascending');
    expect(tal.osmolality).toBeCloseTo(100, 0);
    expect(tal.osmolality).toBeLessThan(normal.plasmaOsm);
  });

  it('does not change the volume across the ascending limb', () => {
    expect(seg(normal, 'Loop, ascending').volume).toBeCloseTo(seg(normal, 'Loop, descending').volume, 6);
    expect(seg(normal, 'Distal tubule').volume).toBeCloseTo(seg(normal, 'Loop, ascending').volume, 6);
  });

  it('only ever loses volume going down the tubule', () => {
    const path = simulateNephron(normal);
    for (let i = 1; i < path.length; i++) {
      expect(path[i].volume).toBeLessThanOrEqual(path[i - 1].volume + 1e-9);
    }
  });
});

describe('a normal day', () => {
  it('makes a litre or two of urine', () => {
    const s = summarize(normal);
    expect(s.urineVolume).toBeGreaterThan(0.8);
    expect(s.urineVolume).toBeLessThan(2.2);
  });

  it('excretes the usual load of solute', () => {
    expect(summarize(normal).soluteExcreted).toBeGreaterThan(500);
    expect(summarize(normal).soluteExcreted).toBeLessThan(1000);
  });

  it('passes well under 1% of what it filtered', () => {
    expect(summarize(normal).fractionalExcretion).toBeLessThan(0.01);
  });
});

describe('ADH', () => {
  it('concentrates the urine to the medullary gradient when maximal', () => {
    const s = summarize({ ...normal, adh: 1 });
    expect(s.urineOsmolality).toBeCloseTo(1200, -1);
    expect(s.urineVolume).toBeLessThan(0.8);
  });

  it('produces a flood of dilute urine when absent', () => {
    // Diabetes insipidus: the collecting duct stays watertight, so
    // everything delivered to it is passed.
    const s = summarize({ ...normal, adh: 0 });
    expect(s.urineVolume).toBeGreaterThan(10);
    expect(s.urineOsmolality).toBeLessThan(100);
    expect(s.concentrating).toBe('dilute');
  });

  it('moves the volume without changing the solute excreted', () => {
    // The point of ADH: it handles water, not salt.
    const dry = summarize({ ...normal, adh: 1 });
    const wet = summarize({ ...normal, adh: 0 });
    expect(wet.urineVolume / dry.urineVolume).toBeGreaterThan(10);
    expect(Math.abs(wet.soluteExcreted - dry.soluteExcreted)).toBeLessThan(200);
  });

  it('sets the sign of free water clearance', () => {
    expect(summarize({ ...normal, adh: 1 }).freeWaterClearance).toBeLessThan(0);
    expect(summarize({ ...normal, adh: 0 }).freeWaterClearance).toBeGreaterThan(0);
  });
});

describe('the medullary gradient', () => {
  it('cannot be exceeded however much ADH there is', () => {
    const s = summarize({ ...normal, adh: 1, medullaryOsm: 600 });
    expect(s.urineOsmolality).toBeLessThanOrEqual(601);
  });

  it('is destroyed by a loop that is not working', () => {
    // A loop diuretic does not merely stop the kidney using the gradient:
    // it stops the kidney building one. That is why it is so powerful.
    const s = summarize({ ...normal, loopFunction: 0.2 });
    expect(s.effectiveMedullaryOsm).toBeLessThan(600);
  });
});

describe('diuretics', () => {
  it('gives a brisk diuresis with a loop diuretic', () => {
    const s = summarize({ ...normal, loopFunction: 0.65 });
    expect(s.urineVolume).toBeGreaterThan(3);
    expect(s.urineVolume).toBeLessThan(10);
  });

  it('gives a milder one with a thiazide', () => {
    // The distal tubule only handles what the loop has left, so blocking
    // it can never do as much.
    const loop = summarize({ ...normal, loopFunction: 0.65 });
    const thiazide = summarize({ ...normal, distalFunction: 0.3 });
    expect(thiazide.urineVolume).toBeGreaterThan(summarize(normal).urineVolume);
    expect(thiazide.urineVolume).toBeLessThan(loop.urineVolume);
  });

  it('loses salt as well as water', () => {
    expect(summarize({ ...normal, loopFunction: 0.65 }).soluteExcreted).toBeGreaterThan(
      summarize(normal).soluteExcreted * 2,
    );
  });
});

describe('glucose', () => {
  it('spills nothing at a normal blood sugar', () => {
    expect(spilledGlucose(normal).gramsPerDay).toBe(0);
  });

  it('starts spilling at about 200 mg/dL', () => {
    expect(spilledGlucose({ ...normal, plasmaGlucose: 190 }).gramsPerDay).toBe(0);
    expect(spilledGlucose({ ...normal, plasmaGlucose: 230 }).gramsPerDay).toBeGreaterThan(0);
    // The threshold is the transport maximum divided by the filtration rate.
    expect((GLUCOSE_TM / normal.gfr) * 100).toBeCloseTo(200, 0);
  });

  it('spills sooner when the GFR is higher, as in pregnancy', () => {
    const highGfr = spilledGlucose({ ...normal, gfr: 170, plasmaGlucose: 170 });
    const normalGfr = spilledGlucose({ ...normal, plasmaGlucose: 170 });
    expect(normalGfr.gramsPerDay).toBe(0);
    expect(highGfr.gramsPerDay).toBeGreaterThan(0);
  });

  it('drags water with it all the way down the tubule', () => {
    const s = summarize({ ...normal, plasmaGlucose: 500 });
    expect(s.urineVolume).toBeGreaterThan(3);
    expect(s.glucoseLost).toBeGreaterThan(100);
  });

  it('stops the ascending limb diluting the fluid', () => {
    // Salt can be pumped out; glucose cannot. So the fluid never gets
    // weak, and the kidney loses its grip on water.
    const withGlucose = seg({ ...normal, plasmaGlucose: 500 }, 'Loop, ascending').osmolality;
    const without = seg(normal, 'Loop, ascending').osmolality;
    expect(without).toBeCloseTo(100, 0);
    expect(withGlucose).toBeGreaterThan(without * 1.4);
  });
});

describe('aldosterone', () => {
  it('reclaims the last of the salt', () => {
    const with_ = summarize({ ...normal, aldosterone: 1 });
    const without = summarize({ ...normal, aldosterone: 0 });
    expect(without.soluteExcreted).toBeGreaterThan(with_.soluteExcreted);
  });

  it('matters far less than ADH does for the volume', () => {
    const aldoSwing = Math.abs(
      summarize({ ...normal, aldosterone: 1 }).urineVolume - summarize({ ...normal, aldosterone: 0 }).urineVolume,
    );
    const adhSwing = Math.abs(
      summarize({ ...normal, adh: 1 }).urineVolume - summarize({ ...normal, adh: 0 }).urineVolume,
    );
    expect(adhSwing).toBeGreaterThan(aldoSwing * 10);
  });
});

describe('robustness', () => {
  it('never returns a negative or non-finite volume', () => {
    for (const adh of [0, 0.5, 1]) {
      for (const loopFunction of [0, 0.5, 1]) {
        for (const plasmaGlucose of [90, 300, 900]) {
          for (const gfr of [10, 125, 200]) {
            const s = summarize({ ...normal, adh, loopFunction, plasmaGlucose, gfr });
            expect(Number.isFinite(s.urineVolume)).toBe(true);
            expect(s.urineVolume).toBeGreaterThanOrEqual(0);
            expect(Number.isFinite(s.urineOsmolality)).toBe(true);
            expect(s.urineVolume).toBeLessThanOrEqual(s.filtered);
          }
        }
      }
    }
  });
});
