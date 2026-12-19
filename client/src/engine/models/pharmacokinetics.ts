/**
 * One-compartment pharmacokinetic model with repeated dosing.
 *
 * State: [gut amount (mg), body amount (mg)]
 *   Oral:  d(gut)/dt  = -ka · gut
 *          d(body)/dt =  ka · gut − ke · body
 *   IV:    the dose goes straight into the body compartment.
 * Concentration in plasma: C = body / Vd   (mg/L)
 * Elimination rate constant: ke = ln 2 / t½
 */
import { integrate } from '../solver';

export type Route = 'oral' | 'iv';

export interface PKParams {
  route: Route;
  /** Maintenance dose, mg */
  dose: number;
  /** Dosing interval, hours */
  interval: number;
  /** Elimination half-life, hours */
  halfLife: number;
  /** Volume of distribution, litres */
  vd: number;
  /** Fraction of an oral dose that reaches the blood (0–1) */
  bioavailability: number;
  /** Oral absorption rate constant, 1/hour */
  ka: number;
  /** First dose = dose × loadingFactor (1 means no loading dose) */
  loadingFactor: number;
  /** Total simulated time, hours */
  duration: number;
  /** Therapeutic range, mg/L; above max counts as toxic */
  windowMin: number;
  windowMax: number;
}

export interface PKResult {
  t: number[];
  c: number[];
}

export interface PKDerived {
  ke: number;
  clearance: number;
  accumulation: number;
  avgSteadyState: number;
  timeToSteadyState: number;
}

export interface PKSummary {
  peak: number;
  steadyPeak: number;
  steadyTrough: number;
  percentInRange: number;
  percentToxic: number;
  firstInRange: number | null;
}

export const eliminationRate = (halfLife: number) => Math.LN2 / halfLife;

export function derived(p: PKParams): PKDerived {
  const ke = eliminationRate(p.halfLife);
  const clearance = ke * p.vd;
  const f = p.route === 'oral' ? p.bioavailability : 1;
  return {
    ke,
    clearance,
    accumulation: 1 / (1 - Math.exp(-ke * p.interval)),
    avgSteadyState: (f * p.dose) / (clearance * p.interval),
    timeToSteadyState: 5 * p.halfLife,
  };
}

export function simulatePK(p: PKParams, dt = 0.05): PKResult {
  const ke = eliminationRate(p.halfLife);
  const ka = p.ka;
  const f = (_t: number, y: number[]) =>
    p.route === 'oral' ? [-ka * y[0], ka * y[0] - ke * y[1]] : [0, -ke * y[1]];

  const t: number[] = [];
  const c: number[] = [];
  let state = [0, 0];

  for (let k = 0; k * p.interval < p.duration; k++) {
    const start = k * p.interval;
    const end = Math.min(start + p.interval, p.duration);
    const amount = k === 0 ? p.dose * p.loadingFactor : p.dose;
    state =
      p.route === 'oral'
        ? [state[0] + amount * p.bioavailability, state[1]]
        : [state[0], state[1] + amount];

    const seg = integrate(f, state, start, end, dt);
    seg.t.forEach((ti, i) => {
      t.push(ti);
      c.push(seg.y[i][1] / p.vd);
    });
    state = seg.y[seg.y.length - 1];
  }
  return { t, c };
}

/** Linear interpolation of concentration at time `at`. */
export function concentrationAt(r: PKResult, at: number): number {
  const { t, c } = r;
  if (at <= t[0]) return c[0];
  if (at >= t[t.length - 1]) return c[c.length - 1];
  let lo = 0;
  let hi = t.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (t[mid] <= at) lo = mid;
    else hi = mid;
  }
  const span = t[hi] - t[lo];
  return span === 0 ? c[hi] : c[lo] + ((c[hi] - c[lo]) * (at - t[lo])) / span;
}

export function summarize(r: PKResult, p: PKParams): PKSummary {
  const { t, c } = r;
  let inRange = 0;
  let toxic = 0;
  let firstInRange: number | null = null;
  for (let i = 1; i < t.length; i++) {
    const h = t[i] - t[i - 1];
    const mid = (c[i] + c[i - 1]) / 2;
    if (mid >= p.windowMin && mid <= p.windowMax) inRange += h;
    if (mid > p.windowMax) toxic += h;
    if (firstInRange === null && c[i] >= p.windowMin) firstInRange = t[i];
  }
  const total = t[t.length - 1] - t[0] || 1;

  // The last full dosing interval approximates steady state.
  const lastDose = Math.floor((p.duration - 1e-9) / p.interval) * p.interval;
  const from = Math.max(0, lastDose - p.interval);
  const to = from + p.interval;
  let steadyPeak = 0;
  let steadyTrough = Infinity;
  for (let i = 0; i < t.length; i++) {
    if (t[i] > from && t[i] <= to) {
      steadyPeak = Math.max(steadyPeak, c[i]);
      steadyTrough = Math.min(steadyTrough, c[i]);
    }
  }
  if (!Number.isFinite(steadyTrough)) steadyTrough = 0;

  return {
    peak: Math.max(...c),
    steadyPeak,
    steadyTrough,
    percentInRange: (100 * inRange) / total,
    percentToxic: (100 * toxic) / total,
    firstInRange,
  };
}
