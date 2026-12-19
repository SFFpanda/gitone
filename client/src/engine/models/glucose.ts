/**
 * Glucose–insulin regulation: Bergman's minimal model with a meal and an
 * optional insulin injection.
 *
 * State: [G, X, I, S1, S2]
 *   G  plasma glucose, mg/dL
 *   X  insulin action in the remote compartment, 1/min
 *   I  plasma insulin, µU/mL
 *   S1, S2  subcutaneous insulin depots, units
 *
 *   dG/dt  = −(p1 + X)·G + p1·Gb + Ra_meal(t)/V
 *   dX/dt  = −p2·X + p3·(I − Ib)
 *   dI/dt  = γ·max(0, G − h) − n·(I − Ib) + Ra_insulin(t)
 *   dS1/dt = −ka·S1 (+ dose at the injection time)
 *   dS2/dt =  ka·S1 − ka·S2
 *
 * p1 is glucose effectiveness: glucose clearing itself without insulin.
 * p3 is insulin sensitivity: it collapses in type 2 diabetes.
 * γ is beta-cell responsiveness: it is zero in type 1 diabetes.
 */
import { rk4Step } from '../solver';

export interface GlucoseParams {
  /** Body weight, kg. Sets the glucose distribution volume. */
  weight: number;
  /** Fasting glucose, mg/dL */
  basalGlucose: number;
  /** Fasting insulin, µU/mL */
  basalInsulin: number;
  /** Glucose effectiveness p1, 1/min. Normal 0.028. */
  glucoseEffectiveness: number;
  /** Insulin sensitivity, as a multiple of normal. 1 is healthy. */
  insulinSensitivity: number;
  /** Beta-cell responsiveness, as a multiple of normal. 0 is type 1. */
  betaCell: number;
  /** Carbohydrate in the meal, grams. 0 for a fasting study. */
  mealCarbs: number;
  /** When the meal is eaten, minutes */
  mealTime: number;
  /** Rapid-acting insulin dose, units. 0 for none. */
  insulinDose: number;
  /** When the insulin is injected, minutes */
  insulinTime: number;
  /** Total simulated time, minutes */
  duration: number;
}

export interface GlucoseResult {
  t: number[];
  glucose: number[];
  insulin: number[];
  /** Insulin action in the remote compartment */
  action: number[];
  /** Rate of glucose appearing from the gut, mg/min */
  mealRate: number[];
}

export interface GlucoseSummary {
  peakGlucose: number;
  peakTime: number;
  peakInsulin: number;
  finalGlucose: number;
  /** Area under the glucose curve above baseline, mg·min/dL */
  glucoseAuc: number;
  /** Minutes spent above 180 mg/dL, the usual target ceiling */
  minutesHigh: number;
  /** Minutes spent below 70 mg/dL */
  minutesLow: number;
  /** Minutes inside 70–180 mg/dL */
  percentInRange: number;
  /** Minutes to come back under 140 mg/dL after the meal, or null */
  returnToNormal: number | null;
  lowestGlucose: number;
}

/** Normal Bergman constants. */
export const P2 = 0.025;
export const P3_NORMAL = 1.3e-5;
export const GAMMA_NORMAL = 0.12;
/** Insulin clearance, 1/min */
export const N_CLEARANCE = 0.14;
/** Glucose threshold for beta-cell secretion, mg/dL */
export const SECRETION_THRESHOLD = 90;
/** Subcutaneous insulin absorption rate, 1/min (rapid-acting) */
export const KA_INSULIN = 0.03;
/**
 * Fraction of a meal's carbohydrate that reaches the systemic circulation.
 * Well below 1 because the liver takes up much of it on first pass.
 */
export const MEAL_BIOAVAILABILITY = 0.55;
/** Gut absorption rate constant, 1/min */
export const KA_MEAL = 0.03;
/**
 * Plasma insulin, in µU/mL, produced per unit reaching the circulation in a
 * 70 kg adult. Calibrated so one unit raises plasma insulin by about
 * 10 µU/mL at its peak.
 */
export const INSULIN_PER_UNIT = 8900;

/** Glucose distribution volume in dL: about 1.6 dL per kg. */
export const glucoseVolume = (weight: number) => 1.6 * weight;

/**
 * Rate of glucose appearing from a meal, mg/min. A gamma curve that starts
 * at the meal, peaks after about 1/k minutes and tails off.
 */
export function mealAppearance(t: number, p: GlucoseParams): number {
  const since = t - p.mealTime;
  if (since <= 0 || p.mealCarbs <= 0) return 0;
  const total = p.mealCarbs * 1000 * MEAL_BIOAVAILABILITY;
  return total * KA_MEAL ** 2 * since * Math.exp(-KA_MEAL * since);
}

export function simulateGlucose(p: GlucoseParams, dt = 0.5): GlucoseResult {
  const v = glucoseVolume(p.weight);
  const p3 = P3_NORMAL * p.insulinSensitivity;
  const gamma = GAMMA_NORMAL * p.betaCell;

  const f = (t: number, [g, x, i, s1, s2]: number[]) => {
    // Insulin arriving from the subcutaneous depot, scaled for body size.
    const appearance = (KA_INSULIN * s2 * INSULIN_PER_UNIT) / p.weight;
    return [
      -(p.glucoseEffectiveness + x) * g + p.glucoseEffectiveness * p.basalGlucose + mealAppearance(t, p) / v,
      -P2 * x + p3 * (i - p.basalInsulin),
      gamma * Math.max(0, g - SECRETION_THRESHOLD) - N_CLEARANCE * (i - p.basalInsulin) + appearance,
      -KA_INSULIN * s1,
      KA_INSULIN * s1 - KA_INSULIN * s2,
    ];
  };

  const out: GlucoseResult = { t: [], glucose: [], insulin: [], action: [], mealRate: [] };
  let y = [p.basalGlucose, 0, p.basalInsulin, 0, 0];
  let t = 0;
  let injected = p.insulinDose <= 0;

  const push = () => {
    out.t.push(t);
    out.glucose.push(y[0]);
    out.insulin.push(y[2]);
    out.action.push(y[1]);
    out.mealRate.push(mealAppearance(t, p));
  };

  push();
  const sampleEvery = Math.max(1, Math.round(1 / dt));
  for (let step = 1; t < p.duration; step++) {
    if (!injected && t >= p.insulinTime) {
      y = [y[0], y[1], y[2], y[3] + p.insulinDose, y[4]];
      injected = true;
    }
    y = rk4Step(f, t, y, Math.min(dt, p.duration - t));
    t += Math.min(dt, p.duration - t);
    if (step % sampleEvery === 0 || t >= p.duration) push();
  }
  return out;
}

export function summarize(r: GlucoseResult, p: GlucoseParams): GlucoseSummary {
  const peakGlucose = Math.max(...r.glucose);
  const peakTime = r.t[r.glucose.indexOf(peakGlucose)];
  let auc = 0;
  let high = 0;
  let low = 0;
  let inRange = 0;

  for (let i = 1; i < r.t.length; i++) {
    const h = r.t[i] - r.t[i - 1];
    const mid = (r.glucose[i] + r.glucose[i - 1]) / 2;
    auc += Math.max(0, mid - p.basalGlucose) * h;
    if (mid > 180) high += h;
    else if (mid < 70) low += h;
    else inRange += h;
  }

  let returnToNormal: number | null = null;
  const afterPeak = r.t.findIndex((t) => t > peakTime);
  if (afterPeak > 0) {
    for (let i = afterPeak; i < r.t.length; i++) {
      if (r.glucose[i] < 140) {
        returnToNormal = r.t[i] - p.mealTime;
        break;
      }
    }
  }

  const total = r.t[r.t.length - 1] - r.t[0] || 1;
  return {
    peakGlucose,
    peakTime,
    peakInsulin: Math.max(...r.insulin),
    finalGlucose: r.glucose[r.glucose.length - 1],
    glucoseAuc: auc,
    minutesHigh: high,
    minutesLow: low,
    percentInRange: (100 * inRange) / total,
    returnToNormal,
    lowestGlucose: Math.min(...r.glucose),
  };
}
