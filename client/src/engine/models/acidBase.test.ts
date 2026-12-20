import { describe, expect, it } from 'vitest';
import {
  anionGapOf,
  baseExcessOf,
  bicarbonateFrom,
  correctAnionGap,
  isobar,
  phFrom,
  summarize,
  NORMAL_PH,
  type AcidBaseParams,
} from './acidBase';

const normal: AcidBaseParams = {
  pco2: 40,
  bicarbonate: 24,
  sodium: 140,
  chloride: 104,
  albumin: 4,
  chronic: false,
};

const gapOf = (sodium: number, chloride: number, bicarbonate: number) =>
  anionGapOf({ ...normal, sodium, chloride, bicarbonate });

describe('Henderson–Hasselbalch', () => {
  it('gives 7.40 for normal blood', () => {
    expect(phFrom(24, 40)).toBeCloseTo(NORMAL_PH, 2);
  });

  it('inverts cleanly', () => {
    expect(bicarbonateFrom(phFrom(24, 40), 40)).toBeCloseTo(24, 6);
    expect(bicarbonateFrom(phFrom(31, 60), 60)).toBeCloseTo(31, 6);
  });

  it('falls when CO₂ rises at constant bicarbonate', () => {
    expect(phFrom(24, 80)).toBeLessThan(phFrom(24, 40));
  });

  it('holds pH steady when both move together', () => {
    // The ratio is what sets the pH, not either number alone. This is the
    // whole reason compensation works.
    expect(phFrom(48, 80)).toBeCloseTo(phFrom(24, 40), 6);
  });
});

describe('base excess', () => {
  it('is zero in normal blood', () => {
    expect(baseExcessOf(24, 7.4)).toBeCloseTo(0, 0);
  });

  it('is strongly negative in a metabolic acidosis', () => {
    expect(baseExcessOf(8, phFrom(8, 22))).toBeLessThan(-14);
  });

  it('barely moves in a purely respiratory problem', () => {
    // Base excess is designed to see through the CO₂, so an acute
    // respiratory acidosis should leave it near zero.
    expect(Math.abs(baseExcessOf(27, phFrom(27, 70)))).toBeLessThan(3);
  });
});

describe('the anion gap', () => {
  it('is about 12 normally', () => {
    expect(gapOf(140, 104, 24)).toBeCloseTo(12, 0);
  });

  it('opens up when an unmeasured acid is added', () => {
    expect(gapOf(140, 100, 8)).toBeGreaterThan(25);
  });

  it('stays normal when bicarbonate is swapped for chloride', () => {
    // Diarrhoea and renal tubular acidosis lose bicarbonate and retain
    // chloride, so the gap does not move: same acidosis, different cause.
    expect(gapOf(140, 116, 12)).toBeCloseTo(12, 0);
  });

  it('is hidden by a low albumin until it is corrected', () => {
    const measured = gapOf(140, 110, 16);
    expect(measured).toBeLessThan(16);
    expect(correctAnionGap(measured, 1.5)).toBeGreaterThan(measured + 5);
  });
});

describe('naming the disorder', () => {
  it('calls normal blood normal', () => {
    const s = summarize(normal);
    expect(s.primary).toBe('normal');
    expect(s.ph).toBeCloseTo(7.4, 2);
  });

  it('recognises diabetic ketoacidosis with a proper respiratory answer', () => {
    const s = summarize({ ...normal, pco2: 22, bicarbonate: 8, chloride: 96 });
    expect(s.primary).toBe('metabolic acidosis');
    expect(s.compensation).toBe('appropriate');
    expect(s.anionGap).toBeGreaterThan(30);
  });

  it("catches a second disorder when Winter's formula is not satisfied", () => {
    // Same acidosis, but the patient is not breathing fast enough — there
    // is a respiratory acidosis on top, and the model must say so rather
    // than call it compensated.
    const s = summarize({ ...normal, pco2: 40, bicarbonate: 10, chloride: 100 });
    expect(s.primary).toBe('metabolic acidosis');
    expect(s.compensation).toBe('a second disorder');
  });

  it('separates chronic from acute CO₂ retention', () => {
    const acute = summarize({ ...normal, pco2: 70, bicarbonate: 27 });
    const chronic = summarize({ ...normal, pco2: 70, bicarbonate: 34, chloride: 96, chronic: true });
    expect(acute.primary).toBe('respiratory acidosis');
    expect(chronic.primary).toBe('respiratory acidosis');
    // The kidney has had days to work, so the chronic patient's pH is far
    // closer to normal at exactly the same CO₂.
    expect(chronic.ph).toBeGreaterThan(acute.ph + 0.08);
  });

  it('recognises hyperventilation', () => {
    const s = summarize({ ...normal, pco2: 25, bicarbonate: 22 });
    expect(s.primary).toBe('respiratory alkalosis');
    expect(s.ph).toBeGreaterThan(7.45);
  });

  it('recognises the vomiting patient', () => {
    const s = summarize({ ...normal, pco2: 48, bicarbonate: 38, chloride: 88 });
    expect(s.primary).toBe('metabolic alkalosis');
    expect(s.baseExcess).toBeGreaterThan(10);
  });

  it('warns when a low albumin is hiding a raised gap', () => {
    const s = summarize({ ...normal, bicarbonate: 16, chloride: 110, albumin: 1.5 });
    expect(s.anionGap).toBeLessThan(16);
    expect(s.correctedAnionGap).toBeGreaterThan(s.anionGap + 5);
    expect(s.notes.join(' ')).toMatch(/albumin/i);
  });
});

describe('the Davenport diagram', () => {
  it('draws an isobar on which pH and bicarbonate move together', () => {
    const line = isobar(40);
    expect(line.ph.length).toBe(line.bicarbonate.length);
    for (let i = 1; i < line.ph.length; i++) {
      expect(line.bicarbonate[i]).toBeGreaterThan(line.bicarbonate[i - 1]);
      expect(line.ph[i]).toBeGreaterThan(line.ph[i - 1]);
    }
  });

  it('puts a higher isobar above a lower one at the same pH', () => {
    // At any given pH, a patient with more CO₂ must have more bicarbonate.
    const low = isobar(20);
    const high = isobar(80);
    const target = 7.4;
    const at = (l: { ph: number[]; bicarbonate: number[] }) => {
      const i = l.ph.findIndex((x) => x >= target);
      return l.bicarbonate[Math.max(0, i)];
    };
    expect(at(high)).toBeGreaterThan(at(low));
  });
});
