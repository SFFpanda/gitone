/**
 * Reading a blood gas.
 *
 * Three numbers decide almost everything: the pH says whether the blood is
 * too acid or too alkaline, the carbon dioxide says what the lungs are
 * doing about it, and the bicarbonate says what the kidneys and the
 * metabolism are doing about it. The skill is not arithmetic, it is
 * deciding which of the two is the problem and which is the answer to it.
 *
 * The compensation rules below are the standard bedside formulas. They are
 * empirical: they describe what a body typically manages, so a measured
 * value that sits outside the predicted range means a second disorder is
 * present, not that the patient has broken physiology.
 */

export interface AcidBaseParams {
  /** Arterial carbon dioxide tension, mmHg. Normal 40. */
  pco2: number;
  /** Plasma bicarbonate, mmol/L. Normal 24. */
  bicarbonate: number;
  /** Sodium, mmol/L. Normal 140. Used for the anion gap. */
  sodium: number;
  /** Chloride, mmol/L. Normal 104. */
  chloride: number;
  /** Albumin, g/dL. Normal 4.0. A low albumin hides an anion gap. */
  albumin: number;
  /** Whether the disorder has been present long enough for the kidneys to act. */
  chronic: boolean;
}

export type Primary =
  | 'normal'
  | 'metabolic acidosis'
  | 'metabolic alkalosis'
  | 'respiratory acidosis'
  | 'respiratory alkalosis';

export type Compensation = 'none expected' | 'appropriate' | 'incomplete' | 'overshooting' | 'a second disorder';

export interface AcidBaseSummary {
  ph: number;
  /** Positive is alkali excess, negative is a deficit. mmol/L. */
  baseExcess: number;
  anionGap: number;
  /** The anion gap once a low albumin has been accounted for. */
  correctedAnionGap: number;
  /** Ratio of the rise in anion gap to the fall in bicarbonate. */
  deltaRatio: number | null;
  primary: Primary;
  compensation: Compensation;
  /** What the compensating value should be, given the primary disorder. */
  expected: { label: string; low: number; high: number; actual: number } | null;
  /** One sentence naming the picture. */
  reading: string;
  /** What else the numbers hint at. */
  notes: string[];
}

/** Carbonic acid dissociation constant as a pK, at 37 °C. */
export const PK_CARBONIC = 6.1;
/** Solubility of carbon dioxide in plasma, mmol/L per mmHg. */
export const CO2_SOLUBILITY = 0.03;
export const NORMAL_PCO2 = 40;
export const NORMAL_BICARBONATE = 24;
export const NORMAL_PH = 7.4;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Henderson–Hasselbalch. The whole of acid–base chemistry in one line. */
export function phFrom(bicarbonate: number, pco2: number): number {
  return PK_CARBONIC + Math.log10(Math.max(0.1, bicarbonate) / (CO2_SOLUBILITY * Math.max(1, pco2)));
}

/** The bicarbonate that would give this pH at this carbon dioxide. */
export function bicarbonateFrom(ph: number, pco2: number): number {
  return CO2_SOLUBILITY * pco2 * 10 ** (ph - PK_CARBONIC);
}

/**
 * Base excess: how much acid or alkali would have to be added to a litre of
 * blood to bring the pH back to 7.40 at a normal carbon dioxide. It is the
 * metabolic part of the disorder with the respiratory part stripped out.
 * This is the Van Slyke equation in its usual simplified form.
 */
export function baseExcessOf(bicarbonate: number, ph: number): number {
  return 0.9287 * (bicarbonate - NORMAL_BICARBONATE + 13.77 * (ph - NORMAL_PH));
}

/** Unmeasured anions. A raised gap points at an acid the panel did not name. */
export function anionGapOf(p: AcidBaseParams): number {
  return p.sodium - (p.chloride + p.bicarbonate);
}

/**
 * A low albumin lowers the apparent gap by about 2.5 for every g/dL it is
 * down, which can hide a lactic acidosis in a sick patient completely.
 */
export function correctAnionGap(gap: number, albumin: number): number {
  return gap + 2.5 * (4 - albumin);
}

function expectedFor(p: AcidBaseParams, primary: Primary) {
  switch (primary) {
    case 'metabolic acidosis': {
      // Winter's formula.
      const mid = 1.5 * p.bicarbonate + 8;
      return { label: 'PCO₂', low: mid - 2, high: mid + 2, actual: p.pco2 };
    }
    case 'metabolic alkalosis': {
      const mid = 0.7 * p.bicarbonate + 20;
      return { label: 'PCO₂', low: mid - 5, high: mid + 5, actual: p.pco2 };
    }
    case 'respiratory acidosis': {
      // Bicarbonate rises 1 per 10 mmHg acutely, 4 per 10 once the kidney
      // has had a few days to retain it.
      const perTen = p.chronic ? 4 : 1;
      const mid = NORMAL_BICARBONATE + (perTen * (p.pco2 - NORMAL_PCO2)) / 10;
      return { label: 'HCO₃', low: mid - 2, high: mid + 2, actual: p.bicarbonate };
    }
    case 'respiratory alkalosis': {
      const perTen = p.chronic ? 5 : 2;
      const mid = NORMAL_BICARBONATE - (perTen * (NORMAL_PCO2 - p.pco2)) / 10;
      return { label: 'HCO₃', low: mid - 2, high: mid + 2, actual: p.bicarbonate };
    }
    default:
      return null;
  }
}

export function summarize(p: AcidBaseParams): AcidBaseSummary {
  const ph = phFrom(p.bicarbonate, p.pco2);
  const baseExcess = baseExcessOf(p.bicarbonate, ph);
  const anionGap = anionGapOf(p);
  const correctedAnionGap = correctAnionGap(anionGap, p.albumin);

  // --- which disorder is the primary one
  // The pH points at the primary disorder: the body never overcompensates
  // past neutral, so whichever direction the pH has gone names the culprit.
  let primary: Primary = 'normal';
  const acidaemic = ph < 7.38;
  const alkalaemic = ph > 7.42;

  if (acidaemic) {
    primary = p.bicarbonate < NORMAL_BICARBONATE - 1 && p.pco2 <= NORMAL_PCO2 + 4
      ? 'metabolic acidosis'
      : p.pco2 > NORMAL_PCO2 + 1
        ? 'respiratory acidosis'
        : 'metabolic acidosis';
  } else if (alkalaemic) {
    primary = p.bicarbonate > NORMAL_BICARBONATE + 1 && p.pco2 >= NORMAL_PCO2 - 4
      ? 'metabolic alkalosis'
      : p.pco2 < NORMAL_PCO2 - 1
        ? 'respiratory alkalosis'
        : 'metabolic alkalosis';
  } else if (Math.abs(p.pco2 - NORMAL_PCO2) > 6 || Math.abs(p.bicarbonate - NORMAL_BICARBONATE) > 3) {
    // A normal pH with abnormal parts is either full compensation of a
    // chronic problem, or two disorders cancelling each other out.
    primary = p.pco2 > NORMAL_PCO2 ? 'respiratory acidosis' : p.pco2 < NORMAL_PCO2 ? 'respiratory alkalosis' : 'normal';
  }

  const expected = expectedFor(p, primary);

  let compensation: Compensation = 'none expected';
  if (expected) {
    const { low, high, actual } = expected;
    const compensatesDown =
      primary === 'metabolic acidosis' || primary === 'respiratory alkalosis';
    if (actual >= low && actual <= high) compensation = 'appropriate';
    else if (compensatesDown ? actual > high : actual < low) compensation = 'incomplete';
    else compensation = 'overshooting';

    // A compensation that has gone past what any body manages is a second
    // disorder wearing the first one's clothes.
    const miss = actual < low ? low - actual : actual - high;
    if (compensation !== 'appropriate' && miss > 6) compensation = 'a second disorder';
  }

  // --- the delta ratio: does the fall in bicarbonate match the rise in gap?
  let deltaRatio: number | null = null;
  if (primary === 'metabolic acidosis' && correctedAnionGap > 12) {
    const deltaGap = correctedAnionGap - 12;
    const deltaBicarb = NORMAL_BICARBONATE - p.bicarbonate;
    deltaRatio = deltaBicarb > 0.5 ? deltaGap / deltaBicarb : null;
  }

  const notes: string[] = [];
  if (primary === 'metabolic acidosis') {
    if (correctedAnionGap > 12) {
      notes.push(
        'The anion gap is raised, so an acid the panel does not measure is present: lactate, ketones, a toxin or renal failure.',
      );
    } else {
      notes.push(
        'The anion gap is normal, so the bicarbonate has been lost rather than consumed: diarrhoea, or a renal tubular acidosis.',
      );
    }
  }
  if (deltaRatio !== null) {
    if (deltaRatio < 0.8) {
      notes.push('The delta ratio is under 0.8: a normal-gap acidosis is present as well as the gap one.');
    } else if (deltaRatio > 2) {
      notes.push('The delta ratio is over 2: a metabolic alkalosis is hiding underneath, or the acidosis is chronic.');
    }
  }
  if (Math.abs(anionGap - correctedAnionGap) > 2.4) {
    notes.push(
      `Albumin is ${p.albumin.toFixed(1)} g/dL, so the measured gap of ${anionGap.toFixed(0)} is really ${correctedAnionGap.toFixed(0)}. A low albumin hides a gap.`,
    );
  }
  if (primary === 'respiratory acidosis' && !p.chronic && p.bicarbonate > 30) {
    notes.push('That much bicarbonate takes days to retain. This has been going on longer than the history suggests.');
  }
  if (ph < 7.1 || ph > 7.6) notes.push('This pH is incompatible with staying well for long. Treat the cause now.');

  const phWord = acidaemic ? 'Acidaemic' : alkalaemic ? 'Alkalaemic' : 'pH is normal';
  const reading =
    primary === 'normal'
      ? 'A normal blood gas.'
      : `${phWord}. ${primary[0].toUpperCase()}${primary.slice(1)}, compensation ${compensation}.`;

  return {
    ph: clamp(ph, 6.4, 8),
    baseExcess,
    anionGap,
    correctedAnionGap,
    deltaRatio,
    primary,
    compensation,
    expected,
    reading,
    notes,
  };
}

/**
 * A Davenport diagram: bicarbonate against pH, with one curve for each
 * carbon dioxide tension. Every blood gas is a single point on this plot,
 * and the four disorders are the four directions you can move away from
 * the middle of it.
 */
export function isobar(pco2: number, points = 60): { ph: number[]; bicarbonate: number[] } {
  const ph: number[] = [];
  const bicarbonate: number[] = [];
  for (let i = 0; i <= points; i++) {
    const x = 7.0 + (i / points) * 0.7;
    ph.push(x);
    bicarbonate.push(bicarbonateFrom(x, pco2));
  }
  return { ph, bicarbonate };
}

/** The carbon dioxide tensions drawn as isobars on the diagram. */
export const ISOBARS = [20, 30, 40, 60, 80];
