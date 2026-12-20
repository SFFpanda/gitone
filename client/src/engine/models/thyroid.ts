/**
 * The hypothalamic–pituitary–thyroid axis.
 *
 * Three hormones in a negative feedback loop, and the thing that makes it
 * worth simulating rather than drawing is the timescale. TSH turns over in
 * about an hour, T3 in a day, and T4 in a week — so the signal the clinic
 * measures is fast and the hormone it is reporting on is slow. Change a
 * dose today and the TSH you measure next week is still answering a
 * question you asked a fortnight ago. That single fact explains most of
 * how thyroid disease is actually managed, and no steady-state equation
 * can show it.
 *
 * The feedback is steep on purpose. A halving of free T4 raises TSH about
 * tenfold, which is why TSH is the sensitive test and why a patient can
 * have a frankly abnormal TSH while their thyroid hormones are still
 * inside the reference range.
 */

export interface ThyroidParams {
  /**
   * How much thyroid tissue there is and how well it works, 0–2.
   * Hashimoto's destroys it; a goitre or Graves' gland has more of it.
   */
  thyroidCapacity: number;
  /** Pituitary function, 0–1.5. Low in pituitary failure, which is rare but exam-worthy. */
  pituitaryFunction: number;
  /** Dietary iodine, 0–2 with 1 being sufficient. Without it the gland cannot build hormone. */
  iodine: number;
  /** Peripheral conversion of T4 to T3, 0–2. Falls in serious illness and with some drugs. */
  deiodinase: number;
  /** Carbimazole or propylthiouracil, 0–1 as a fraction of synthesis blocked. */
  antithyroid: number;
  /**
   * TSH-receptor antibody, 0–2. Drives the gland directly, ignoring the
   * pituitary, which is what makes Graves' disease different from every
   * other cause of an overactive thyroid.
   */
  tshReceptorAntibody: number;
  /** Levothyroxine taken by mouth, µg/day. A full replacement dose is about 100–125. */
  levothyroxine: number;
}

export interface ThyroidState {
  tsh: number;
  /** Free T4, pmol/L. Reference range about 9–25. */
  freeT4: number;
  /** Free T3, pmol/L. Reference range about 3.5–6.5. */
  freeT3: number;
}

export interface ThyroidPoint extends ThyroidState {
  /** Days since the change was made. */
  t: number;
}

export type Diagnosis =
  | 'euthyroid'
  | 'primary hypothyroidism'
  | 'subclinical hypothyroidism'
  | 'primary hyperthyroidism'
  | 'subclinical hyperthyroidism'
  | 'central hypothyroidism'
  | 'overtreated'
  | 'non-thyroidal illness';

export interface ThyroidSummary extends ThyroidState {
  diagnosis: Diagnosis;
  /** Days for free T4 to come within 5% of its new steady value. */
  timeToSteady: number;
  /** T3 divided by T4, which rises when the gland is being driven hard. */
  t3t4Ratio: number;
  reading: string;
  notes: string[];
}

// --- reference values
export const NORMAL_TSH = 1.5;
export const NORMAL_FT4 = 16;
export const NORMAL_FT3 = 5;
export const TSH_RANGE: [number, number] = [0.4, 4.0];
export const FT4_RANGE: [number, number] = [9, 25];
export const FT3_RANGE: [number, number] = [3.5, 6.5];

// --- time constants, in days
/** TSH turns over in about an hour. */
export const TSH_HALFLIFE = 1 / 24;
/** T4 is bound to protein and lasts about a week. */
export const T4_HALFLIFE = 7;
/** T3 is far less bound, and lasts about a day. */
export const T3_HALFLIFE = 1;

/** Steepness of the pituitary's response to T4. Four gives the tenfold-per-halving relation. */
export const FEEDBACK_HILL = 4;
/** Maximum TSH the pituitary can put out with no feedback at all, mU/L. */
export const TSH_MAX = 90;
/**
 * The free T4 at which the pituitary is half shut off, pmol/L.
 * Well below the normal level, because at a normal T4 the pituitary is
 * already most of the way off — which is what makes TSH so sensitive.
 * Solved so that a free T4 of 16 holds TSH at 1.5.
 */
export const FT4_HALF_SUPPRESSION = 5.77;
/** TSH at which the gland is half maximally driven, mU/L. */
export const TSH_KM = 2.2;
/** Free T4 produced per day by a normal gland at full drive, pmol/L/day. */
export const T4_CAPACITY = 3.91;
/** How hard a unit of TSH-receptor antibody drives the gland, relative to full TSH drive. */
export const ANTIBODY_DRIVE = 1;
/** Free T4 added per day per µg of levothyroxine. Solved so 112 µg gives a free T4 of 17. */
export const T4_PER_MICROGRAM = 0.01503;
/** T3 made per unit of T4 cleared, by peripheral conversion. About 80% of the total. */
export const CONVERSION = 1.75;
/** T3 the gland secretes directly, per unit of T4 it makes. About 20% of the total. */
export const DIRECT_T3 = 0.352;

const decay = (halflife: number) => Math.LN2 / halflife;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * What the pituitary puts out, given the T4 it can see.
 * Steeply inhibited, so TSH is the first thing to move.
 */
export function tshSecretion(freeT4: number, pituitaryFunction: number): number {
  const ratio = Math.max(0, freeT4) / FT4_HALF_SUPPRESSION;
  return TSH_MAX * clamp(pituitaryFunction, 0, 2) * (1 / (1 + ratio ** FEEDBACK_HILL));
}

/** How hard the gland is being driven, counting antibody as well as TSH. */
export function glandDrive(tsh: number, p: ThyroidParams): number {
  const fromTsh = tsh / (tsh + TSH_KM);
  return fromTsh + p.tshReceptorAntibody * ANTIBODY_DRIVE;
}

/** Free T4 made per day. */
export function t4Production(tsh: number, p: ThyroidParams): number {
  const iodine = clamp(p.iodine, 0, 2);
  // Iodine is a substrate, so it saturates: twice as much does no good,
  // but half as much matters a great deal.
  const iodineFactor = iodine / (iodine + 0.25) / (1 / 1.25);
  return (
    T4_CAPACITY *
    clamp(p.thyroidCapacity, 0, 3) *
    iodineFactor *
    glandDrive(tsh, p) *
    (1 - clamp(p.antithyroid, 0, 1))
  );
}

export function healthyAxis(): ThyroidState {
  return { tsh: NORMAL_TSH, freeT4: NORMAL_FT4, freeT3: NORMAL_FT3 };
}

export const standardParams: ThyroidParams = {
  thyroidCapacity: 1,
  pituitaryFunction: 1,
  iodine: 1,
  deiodinase: 1,
  antithyroid: 0,
  tshReceptorAntibody: 0,
  levothyroxine: 0,
};

/** One step of the axis, forward Euler. dt is in days and should be small. */
export function stepThyroid(state: ThyroidState, p: ThyroidParams, dt: number): ThyroidState {
  const target = tshSecretion(state.freeT4, p.pituitaryFunction);
  // TSH is so much faster than the hormones it controls that it simply
  // tracks its target; integrating it keeps the model honest at small dt.
  const tsh = state.tsh + (target - state.tsh) * decay(TSH_HALFLIFE) * dt;

  const madeT4 = t4Production(state.tsh, p) + clamp(p.levothyroxine, 0, 400) * T4_PER_MICROGRAM;
  const freeT4 = Math.max(0, state.freeT4 + (madeT4 - decay(T4_HALFLIFE) * state.freeT4) * dt);

  // T3 comes from two places: converted out in the tissues, and secreted
  // straight from the gland. A gland under heavy drive makes relatively
  // more T3, which is why the ratio rises in Graves' disease.
  const converted = CONVERSION * clamp(p.deiodinase, 0, 3) * state.freeT4 * decay(T4_HALFLIFE);
  // A gland under hard drive secretes relatively more T3 than T4, which is
  // why the ratio creeps up in Graves' disease and in iodine deficiency.
  const drive = glandDrive(state.tsh, p);
  const direct = DIRECT_T3 * t4Production(state.tsh, p) * (1 + 0.6 * drive);
  const freeT3 = Math.max(0, state.freeT3 + (converted + direct - decay(T3_HALFLIFE) * state.freeT3) * dt);

  return { tsh, freeT4, freeT3 };
}

/** Settle the axis, for a patient who has been like this for months. */
export function equilibrate(p: ThyroidParams, from: ThyroidState = healthyAxis()): ThyroidState {
  let s = { ...from };
  for (let i = 0; i < 40000; i++) s = stepThyroid(s, p, 0.01);
  return s;
}

/**
 * Follow the axis forward from wherever it starts. Used to show what
 * happens in the weeks after a dose is changed.
 */
export function simulateThyroid(p: ThyroidParams, days = 120, from?: ThyroidState): ThyroidPoint[] {
  const dt = 0.01;
  let s = from ? { ...from } : healthyAxis();
  const out: ThyroidPoint[] = [];
  const every = Math.round(0.25 / dt);
  for (let i = 0; i <= Math.round(days / dt); i++) {
    if (i % every === 0) out.push({ t: i * dt, ...s });
    s = stepThyroid(s, p, dt);
  }
  return out;
}

export function summarize(p: ThyroidParams, from?: ThyroidState): ThyroidSummary {
  const trace = simulateThyroid(p, 400, from);
  const final = trace[trace.length - 1];

  // How long until free T4 is within 5% of where it ends up.
  const band = Math.abs(final.freeT4) * 0.05;
  let timeToSteady = 0;
  for (let i = trace.length - 1; i >= 0; i--) {
    if (Math.abs(trace[i].freeT4 - final.freeT4) > band) {
      timeToSteady = trace[i].t;
      break;
    }
  }

  const highTsh = final.tsh > TSH_RANGE[1];
  const lowTsh = final.tsh < TSH_RANGE[0];
  const lowT4 = final.freeT4 < FT4_RANGE[0];
  const highT4 = final.freeT4 > FT4_RANGE[1];

  // Order matters, and the trap is central hypothyroidism: a low TSH with
  // a LOW T4 is a failing pituitary, not a mild hyperthyroidism. It has to
  // be caught before the low-TSH branch, or the label comes out as the
  // opposite of the truth.
  let diagnosis: Diagnosis = 'euthyroid';
  if (highTsh && lowT4) diagnosis = 'primary hypothyroidism';
  else if (highTsh) diagnosis = 'subclinical hypothyroidism';
  else if (lowT4) diagnosis = 'central hypothyroidism';
  else if (lowTsh && highT4) diagnosis = p.levothyroxine > 0 ? 'overtreated' : 'primary hyperthyroidism';
  else if (lowTsh) diagnosis = 'subclinical hyperthyroidism';
  if (p.deiodinase < 0.55 && !highTsh && !lowTsh) diagnosis = 'non-thyroidal illness';

  const notes: string[] = [];
  if (diagnosis === 'subclinical hypothyroidism') {
    notes.push(
      'The TSH is above range while free T4 is still inside it. That is not a mild abnormality of TSH — it is the pituitary working harder to keep T4 where it is, and it is the earliest sign there is.',
    );
  }
  if (p.tshReceptorAntibody > 0.2) {
    notes.push(
      'The antibody drives the gland directly, so the pituitary has no say. TSH is suppressed to nothing and stays there, which is why it cannot be used to follow treatment in Graves\u2019 disease for months.',
    );
  }
  if (p.pituitaryFunction < 0.5) {
    notes.push(
      'With a failing pituitary the TSH is low or normal while T4 is low. Reading the TSH alone here gives exactly the wrong answer, which is the reason central hypothyroidism gets missed.',
    );
  }
  if (p.iodine < 0.4) {
    notes.push(
      'Without iodine the gland cannot build hormone however hard it is driven. TSH climbs, the gland grows under that drive, and the result is a goitre in a hypothyroid patient.',
    );
  }
  if (p.deiodinase < 0.55) {
    notes.push(
      'Conversion of T4 to T3 is impaired, so T3 is low while T4 and TSH are near normal. In a seriously ill patient this is usually the illness rather than the thyroid, and treating it does not help.',
    );
  }
  if (p.levothyroxine > 0 && timeToSteady > 20) {
    notes.push(
      `Free T4 takes ${timeToSteady.toFixed(0)} days to settle on this dose. That is why the blood test after a dose change is booked six weeks out: do it sooner and you are measuring the old dose.`,
    );
  }

  const reading = {
    euthyroid: 'Everything is inside its reference range. The axis is doing its job.',
    'primary hypothyroidism': 'An underactive thyroid. T4 is low and the pituitary is shouting about it.',
    'subclinical hypothyroidism': 'The gland is struggling but keeping up. A raised TSH is the price of a normal T4.',
    'primary hyperthyroidism': 'An overactive thyroid. T4 is high and TSH has been switched right off.',
    'subclinical hyperthyroidism': 'TSH is suppressed while the hormones are still in range — the earliest sign of an overactive gland, or of slightly too much levothyroxine.',
    'central hypothyroidism': 'T4 is low and TSH has not risen to meet it. The fault is above the thyroid, in the pituitary.',
    overtreated: 'Too much levothyroxine. The hormones are above range and TSH is suppressed, which over years costs bone and rhythm.',
    'non-thyroidal illness': 'Low T3 with a near-normal TSH and T4. This is the pattern of serious illness rather than of thyroid disease.',
  }[diagnosis];

  return {
    tsh: final.tsh,
    freeT4: final.freeT4,
    freeT3: final.freeT3,
    diagnosis,
    timeToSteady,
    t3t4Ratio: final.freeT3 / Math.max(1e-6, final.freeT4),
    reading,
    notes,
  };
}
