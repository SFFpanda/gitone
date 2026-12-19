/**
 * Hodgkin–Huxley model of the neuronal action potential (squid giant axon,
 * modern sign convention where rest is about −65 mV).
 *
 * State: [V, m, h, n]
 *   C dV/dt = I_stim − gNa·m³·h·(V − ENa) − gK·n⁴·(V − EK) − gL·(V − EL)
 *   dx/dt   = φ·(αx(V)·(1 − x) − βx(V)·x)   for x in {m, h, n}
 *
 * m opens sodium (fast), h closes it (slower), n opens potassium (slow).
 * φ is the temperature factor, Q10 = 3 relative to 6.3 °C.
 */
import { rk4Step } from '../solver';

export interface HHParams {
  /** Stimulus current, µA/cm² */
  stimAmp: number;
  /** Stimulus duration, ms */
  stimDur: number;
  /** Start of the first stimulus, ms */
  stimStart: number;
  /** 1 = single pulse, 2 = paired pulse for refractory experiments */
  pulses: number;
  /** Gap between the start of pulse 1 and pulse 2, ms */
  pulseGap: number;
  /** Fraction of sodium channels blocked, 0–1 (TTX, lidocaine) */
  naBlock: number;
  /** Fraction of potassium channels blocked, 0–1 (TEA) */
  kBlock: number;
  /** Temperature, °C */
  temp: number;
  /** Total simulated time, ms */
  duration: number;
}

export interface HHResult {
  t: number[];
  v: number[];
  m: number[];
  h: number[];
  n: number[];
  /** Sodium and potassium conductances, mS/cm² */
  gNa: number[];
  gK: number[];
  /** Stimulus current actually applied, µA/cm² */
  stim: number[];
}

export interface HHSummary {
  /** Number of action potentials fired (upward crossings of 0 mV) */
  spikes: number;
  /** Times of those spikes, ms */
  spikeTimes: number[];
  peak: number;
  restingPotential: number;
  /** Most negative value after the first spike, mV */
  afterHyperpolarization: number | null;
  /** Peak-to-trough time of the first spike, ms */
  spikeWidth: number | null;
}

// Maximal conductances, mS/cm²
export const G_NA = 120;
export const G_K = 36;
export const G_L = 0.3;
// Reversal potentials, mV
export const E_NA = 50;
export const E_K = -77;
export const E_L = -54.387;
/** Membrane capacitance, µF/cm² */
export const C_M = 1;
export const V_REST = -65;

/** x/(1 − e^−x) with the removable singularity at x = 0 handled. */
const lin = (num: number, den: number) => (Math.abs(den) < 1e-7 ? num * 10 : num / (1 - Math.exp(-den)));

export const alphaM = (V: number) => lin(0.1 * (V + 40), (V + 40) / 10);
export const betaM = (V: number) => 4 * Math.exp(-(V + 65) / 18);
export const alphaH = (V: number) => 0.07 * Math.exp(-(V + 65) / 20);
export const betaH = (V: number) => 1 / (1 + Math.exp(-(V + 35) / 10));
export const alphaN = (V: number) => lin(0.01 * (V + 55), (V + 55) / 10);
export const betaN = (V: number) => 0.125 * Math.exp(-(V + 65) / 80);

/** Temperature scaling of the gating rates, Q10 = 3 from 6.3 °C. */
export const phi = (temp: number) => 3 ** ((temp - 6.3) / 10);

/** Steady-state gate value and the resting state it implies. */
const steady = (a: number, b: number) => a / (a + b);

export function restingState(V = V_REST): number[] {
  return [
    V,
    steady(alphaM(V), betaM(V)),
    steady(alphaH(V), betaH(V)),
    steady(alphaN(V), betaN(V)),
  ];
}

/** Stimulus current at time t, µA/cm². */
export function stimulusAt(p: HHParams, t: number): number {
  for (let i = 0; i < p.pulses; i++) {
    const start = p.stimStart + i * p.pulseGap;
    if (t >= start && t < start + p.stimDur) return p.stimAmp;
  }
  return 0;
}

export function simulateHH(p: HHParams, dt = 0.01): HHResult {
  const gNaMax = G_NA * (1 - p.naBlock);
  const gKMax = G_K * (1 - p.kBlock);
  const ph = phi(p.temp);

  const f = (t: number, [V, m, h, n]: number[]) => {
    const iNa = gNaMax * m ** 3 * h * (V - E_NA);
    const iK = gKMax * n ** 4 * (V - E_K);
    const iL = G_L * (V - E_L);
    return [
      (stimulusAt(p, t) - iNa - iK - iL) / C_M,
      ph * (alphaM(V) * (1 - m) - betaM(V) * m),
      ph * (alphaH(V) * (1 - h) - betaH(V) * h),
      ph * (alphaN(V) * (1 - n) - betaN(V) * n),
    ];
  };

  // Keep the trace small enough to draw smoothly: sample every 0.05 ms.
  const sampleEvery = Math.max(1, Math.round(0.05 / dt));
  const out: HHResult = { t: [], v: [], m: [], h: [], n: [], gNa: [], gK: [], stim: [] };
  let y = restingState();
  let t = 0;

  const push = () => {
    out.t.push(t);
    out.v.push(y[0]);
    out.m.push(y[1]);
    out.h.push(y[2]);
    out.n.push(y[3]);
    out.gNa.push(gNaMax * y[1] ** 3 * y[2]);
    out.gK.push(gKMax * y[3] ** 4);
    out.stim.push(stimulusAt(p, t));
  };

  push();
  for (let step = 1; t < p.duration; step++) {
    const dtStep = Math.min(dt, p.duration - t);
    y = rk4Step(f, t, y, dtStep);
    t += dtStep;
    if (step % sampleEvery === 0 || t >= p.duration) push();
  }
  return out;
}

export function summarize(r: HHResult): HHSummary {
  const spikeTimes: number[] = [];
  for (let i = 1; i < r.v.length; i++) {
    if (r.v[i - 1] < 0 && r.v[i] >= 0) spikeTimes.push(r.t[i]);
  }
  const peak = Math.max(...r.v);

  let afterHyperpolarization: number | null = null;
  let spikeWidth: number | null = null;
  if (spikeTimes.length) {
    const peakIdx = r.v.indexOf(peak);
    let troughIdx = peakIdx;
    for (let i = peakIdx; i < r.v.length; i++) {
      if (r.v[i] < r.v[troughIdx]) troughIdx = i;
      // Stop at the next spike so a train does not confuse the trough.
      if (i > peakIdx && r.v[i - 1] < 0 && r.v[i] >= 0) break;
    }
    afterHyperpolarization = r.v[troughIdx];
    spikeWidth = r.t[troughIdx] - r.t[peakIdx];
  }

  return {
    spikes: spikeTimes.length,
    spikeTimes,
    peak,
    restingPotential: r.v[0],
    afterHyperpolarization,
    spikeWidth,
  };
}

/**
 * Smallest stimulus amplitude that still fires a spike, found by bisection.
 * This is what makes the all-or-none property visible.
 */
export function findThreshold(p: HHParams, lo = 0, hi = 60, tolerance = 0.05): number | null {
  const fires = (amp: number) => summarize(simulateHH({ ...p, stimAmp: amp }, 0.02)).spikes > 0;
  if (!fires(hi)) return null;
  if (fires(lo)) return lo;
  let a = lo;
  let b = hi;
  while (b - a > tolerance) {
    const mid = (a + b) / 2;
    if (fires(mid)) b = mid;
    else a = mid;
  }
  return b;
}
