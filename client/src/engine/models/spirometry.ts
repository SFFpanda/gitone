/**
 * Flow–volume loops.
 *
 * A spirometer measures two things at once: how much air a chest holds, and
 * how fast it can be moved. Those two failures look completely different on
 * a loop and are treated completely differently, which is why the shape of
 * the curve matters more than any single number printed under it.
 *
 * The expiratory limb is built from the physiology rather than drawn: once
 * a patient blows hard enough, the flow stops depending on effort at all
 * and is set by the elastic recoil of the lung divided by the resistance of
 * the airways upstream of the point where they collapse. Recoil falls as
 * the lung empties, so the flow falls with it, and in obstruction the
 * airways narrow further as the lung empties, which is what scoops the
 * curve out into its characteristic concave shape.
 */

export interface SpirometryParams {
  /** Total lung capacity, L. Normal about 6.0 for an adult man. */
  tlc: number;
  /** Residual volume, L: what is left after a full breath out. Normal 1.2. */
  rv: number;
  /** Airway narrowing, 1 = normal. Asthma and COPD raise it. */
  airwayResistance: number;
  /**
   * How much the airways collapse as the lung empties, 0–1.
   * Emphysema destroys the tissue that holds them open, so this is what
   * separates it from asthma at the same resistance.
   */
  collapsibility: number;
  /** Elastic recoil, 1 = normal. Fibrosis raises it; emphysema destroys it. */
  recoil: number;
  /** Narrowing of the trachea or larynx, 1 = normal. Flattens both limbs. */
  upperAirway: number;
  /** How hard the patient blows, 0.3–1. Poor effort lowers the peak only. */
  effort: number;
}

export interface Loop {
  /** Volume exhaled from TLC, L. */
  volume: number[];
  /** Flow, L/s. Positive is expiratory, negative is inspiratory. */
  flow: number[];
}

export interface SpirometrySummary {
  /** Forced vital capacity, L. */
  fvc: number;
  /** Volume blown out in the first second, L. */
  fev1: number;
  /** FEV1 as a fraction of FVC. Under 0.70 defines obstruction. */
  ratio: number;
  /** Peak expiratory flow, L/s. */
  pef: number;
  /** Mean flow over the middle half of the breath, L/s. Falls first in small-airway disease. */
  fef2575: number;
  /** Peak inspiratory flow, L/s. */
  pif: number;
  /** Total lung capacity and residual volume, echoed for the report. */
  tlc: number;
  rv: number;
  /** RV as a fraction of TLC. Rises when air is trapped. Normal under 0.35. */
  rvRatio: number;
  pattern: 'normal' | 'obstructive' | 'restrictive' | 'mixed' | 'upper airway obstruction';
  /** Each measurement against the value predicted for a healthy adult. */
  percentPredicted: { fvc: number; fev1: number; pef: number; tlc: number };
  reading: string;
}

/** A healthy 30-year-old man of average height, for the per-cent-predicted column. */
export const PREDICTED = { fvc: 4.8, fev1: 3.9, pef: 9.6, tlc: 6.0 };
/** Maximum recoil pressure at full inflation, cmH₂O. */
export const MAX_RECOIL_PRESSURE = 30;
/** Airway resistance at full inflation in a normal chest, cmH₂O per L/s. */
export const BASE_RESISTANCE = 3.1;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Expiratory flow at a given lung volume, L/s.
 *
 * Flow = recoil pressure ÷ airway resistance. Both change as the lung
 * empties, and it is the ratio between those two changes that gives each
 * disease its shape.
 */
export function expiratoryFlow(p: SpirometryParams, lungVolume: number): number {
  const span = Math.max(0.1, p.tlc - p.rv);
  // 1 at full inflation, 0 at residual volume.
  const filled = clamp((lungVolume - p.rv) / span, 0, 1);

  // Recoil is roughly proportional to how stretched the lung is.
  const pressure = MAX_RECOIL_PRESSURE * p.recoil * filled;

  // Resistance rises as the lung empties, because the airways are held open
  // by the tissue around them and that tissue slackens. Collapsibility is
  // how much worse that gets.
  const resistance = BASE_RESISTANCE * p.airwayResistance * (1 + 4 * p.collapsibility * (1 - filled) ** 2);

  let flow = pressure / resistance;

  // Effort only limits the first part of the breath. Past about 25% exhaled
  // the flow is effort-independent, which is why a spirometry result is
  // reproducible even though the patient's enthusiasm is not.
  if (filled > 0.75) {
    const effortZone = (filled - 0.75) / 0.25;
    flow *= 1 - (1 - p.effort) * effortZone;
  }

  // A narrowed trachea puts a hard ceiling on flow whatever the lung does.
  const ceiling = 11 / p.upperAirway;
  return Math.min(flow, ceiling);
}

/** Inspiratory flow, L/s, as a positive number. */
export function inspiratoryFlow(p: SpirometryParams, lungVolume: number): number {
  const span = Math.max(0.1, p.tlc - p.rv);
  const filled = clamp((lungVolume - p.rv) / span, 0, 1);
  // Breathing in is effort-dependent all the way, and the airways are being
  // pulled open rather than squeezed shut, so the limb is a plain arc.
  const shape = Math.sin(Math.PI * clamp(filled, 0, 1)) ** 0.6;
  const peak = 6.2 * p.effort;
  const ceiling = 9 / p.upperAirway;
  return Math.min(peak * shape, ceiling);
}

/**
 * Blow all the way out from TLC, then breathe all the way back in.
 * Integrating dV/dt = −flow(V) gives both the loop and the timing, which is
 * where FEV1 comes from.
 */
export function simulateSpirometry(p: SpirometryParams, steps = 600): Loop & { fev1: number; time: number[] } {
  const volume: number[] = [];
  const flow: number[] = [];
  const time: number[] = [];

  const span = Math.max(0.05, p.tlc - p.rv);
  const dv = span / steps;
  let v = p.tlc;
  let t = 0;
  let fev1 = 0;
  let reachedOneSecond = false;

  // --- expiration, from full to empty
  for (let i = 0; i <= steps; i++) {
    const f = expiratoryFlow(p, v);
    volume.push(p.tlc - v);
    flow.push(f);
    time.push(t);

    if (f > 0.001) {
      const dt = dv / f;
      if (!reachedOneSecond) {
        if (t + dt >= 1) {
          // Interpolate inside the step that crosses one second.
          fev1 = p.tlc - (v - f * (1 - t));
          reachedOneSecond = true;
        } else {
          fev1 = p.tlc - v + dv;
        }
      }
      t += dt;
    } else {
      // Flow has stopped; the rest of the breath never comes out.
      t += 0.05;
    }
    v -= dv;
  }
  if (!reachedOneSecond) fev1 = span;

  // --- inspiration, back from empty to full, drawn below the axis
  for (let i = 0; i <= steps; i++) {
    const vol = p.rv + (i / steps) * span;
    volume.push(p.tlc - vol);
    flow.push(-inspiratoryFlow(p, vol));
    time.push(t);
    t += 0.004;
  }

  return { volume, flow, time, fev1: Math.min(fev1, span) };
}

export function summarize(p: SpirometryParams): SpirometrySummary {
  const run = simulateSpirometry(p);
  const fvc = Math.max(0.1, p.tlc - p.rv);
  const fev1 = Math.min(run.fev1, fvc);
  const ratio = fev1 / fvc;

  const expiratory = run.flow.filter((f) => f > 0);
  const pef = expiratory.length ? Math.max(...expiratory) : 0;
  const pif = Math.max(...run.flow.map((f) => -f), 0);

  // FEF 25–75: the average flow across the middle half of the breath out.
  const mid = run.volume
    .map((vol, i) => ({ vol, f: run.flow[i] }))
    .filter((x, i) => i <= 600 && x.vol >= 0.25 * fvc && x.vol <= 0.75 * fvc && x.f > 0);
  const fef2575 = mid.length ? mid.reduce((a, x) => a + x.f, 0) / mid.length : 0;

  const percentPredicted = {
    fvc: (fvc / PREDICTED.fvc) * 100,
    fev1: (fev1 / PREDICTED.fev1) * 100,
    pef: (pef / PREDICTED.pef) * 100,
    tlc: (p.tlc / PREDICTED.tlc) * 100,
  };

  // --- naming the pattern, the way a report would
  const obstructed = ratio < 0.7;
  const smallLungs = percentPredicted.tlc < 80;
  const flatLoop = p.upperAirway > 1.6;

  let pattern: SpirometrySummary['pattern'] = 'normal';
  if (flatLoop) pattern = 'upper airway obstruction';
  else if (obstructed && smallLungs) pattern = 'mixed';
  else if (obstructed) pattern = 'obstructive';
  else if (smallLungs) pattern = 'restrictive';

  const reading = {
    normal: 'A normal loop: a sharp peak, then a straight line down to the axis.',
    obstructive:
      'Obstruction. The ratio is below 0.70 and the expiratory limb is scooped out, because the airways narrow further as the lung empties.',
    restrictive:
      'Restriction. The whole loop is small but its shape is right: the ratio is preserved or high. The problem is how much the chest holds, not how fast it empties.',
    mixed: 'Both: small lungs that also empty slowly.',
    'upper airway obstruction':
      'A flat-topped loop on both limbs. The narrowing is in the trachea or larynx, above everything a bronchodilator can reach.',
  }[pattern];

  return {
    fvc,
    fev1,
    ratio,
    pef,
    fef2575,
    pif,
    tlc: p.tlc,
    rv: p.rv,
    rvRatio: p.rv / p.tlc,
    pattern,
    percentPredicted,
    reading,
  };
}
