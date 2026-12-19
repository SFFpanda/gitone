/**
 * Cardiac cycle: a time-varying elastance left ventricle pumping into a
 * two-element Windkessel arterial system.
 *
 * State: [V_lv (mL), P_ao (mmHg)]
 *
 *   E(t)      = Emin + (Emax − Emin)·e(t)        e(t) is the activation curve, 0–1
 *   P_lv      = E(t)·(V_lv − V0)
 *   Q_mitral  = (P_la − P_lv)/R_mitral           only while P_la > P_lv
 *   Q_aortic  = (P_lv − P_ao)/R_aortic           only while P_lv > P_ao
 *   dV_lv/dt  = Q_mitral − Q_aortic
 *   dP_ao/dt  = (Q_aortic − (P_ao − P_ven)/R_sys)/C_art
 *
 * The valves are the only non-linear part, and they are what give the
 * pressure–volume loop its four straight-ish sides.
 */
import { rk4Step } from '../solver';

export interface CardiacParams {
  /** Beats per minute */
  heartRate: number;
  /** End-systolic elastance, mmHg/mL. Contractility. */
  emax: number;
  /** End-diastolic elastance, mmHg/mL. Stiffness of the relaxed ventricle. */
  emin: number;
  /** Unstressed volume, mL */
  v0: number;
  /** Left atrial (filling) pressure, mmHg. Preload. */
  preload: number;
  /** Systemic vascular resistance, mmHg·s/mL. Afterload. */
  svr: number;
  /** Arterial compliance, mL/mmHg. Falls with stiff arteries and age. */
  compliance: number;
  /** Aortic valve resistance, mmHg·s/mL. Raise it for aortic stenosis. */
  aorticValve: number;
  /** Mitral valve resistance, mmHg·s/mL. Raise it for mitral stenosis. */
  mitralValve: number;
}

export interface CardiacResult {
  /** One steady-state beat, time from 0 to the cycle length */
  t: number[];
  pLv: number[];
  pAo: number[];
  pLa: number[];
  volume: number[];
  /** Flow through the aortic valve, mL/s */
  flow: number[];
  ecg: number[];
  /** Cycle length, seconds */
  period: number;
}

export interface CardiacSummary {
  edv: number;
  esv: number;
  strokeVolume: number;
  ejectionFraction: number;
  cardiacOutput: number;
  systolic: number;
  diastolic: number;
  meanArterial: number;
  pulsePressure: number;
  /** Area of the PV loop, in joules per beat */
  strokeWork: number;
  peakLvPressure: number;
  /** Pressure drop across the aortic valve at peak flow, mmHg */
  valveGradient: number;
}

export const VENOUS_PRESSURE = 4;

/**
 * Peak of the raw double-Hill curve below. It does not depend on the cycle
 * length, so dividing by it makes the activation peak exactly 1.
 */
const ACTIVATION_PEAK = 0.598702;

/**
 * Normalised activation e(t), a double-Hill curve (Stergiopulos et al.).
 * Rises through systole, peaks at about 38% of the cycle, and falls back
 * to zero in diastole.
 */
export function activation(t: number, period: number): number {
  const g1 = (t / (0.269 * period)) ** 1.32;
  const g2 = (t / (0.452 * period)) ** 21.9;
  return (g1 / (1 + g1)) * (1 / (1 + g2)) / ACTIVATION_PEAK;
}

/**
 * A simple synthetic ECG: P wave, QRS complex and T wave as Gaussians.
 *
 * Timing is set relative to the start of ventricular systole, which is where
 * the activation curve begins, so the electrical events line up with the
 * mechanical ones: the QRS sits at t = 0, immediately before the pressure
 * upstroke, and the P wave belongs to the beat that is about to follow, so it
 * appears near the end of the displayed cycle.
 */
export function ecgAt(t: number, period: number): number {
  // Distance from a centre, measured the short way round the cycle, so a
  // component placed before t = 0 reappears at the end of the trace.
  const g = (centre: number, width: number, height: number) => {
    const raw = t / period - centre;
    const d = raw - Math.round(raw); // wrap into [−0.5, 0.5)
    return height * Math.exp(-((d / width) ** 2));
  };
  return (
    g(-0.16, 0.025, 0.14) + // P, atrial depolarization just before this beat
    g(-0.022, 0.006, -0.1) + // Q
    g(0, 0.007, 1) + // R
    g(0.022, 0.008, -0.22) + // S
    g(0.3, 0.045, 0.3) // T, ventricular repolarization in late systole
  );
}

export function simulateCardiac(p: CardiacParams, beats = 18, steps = 1200): CardiacResult {
  const period = 60 / p.heartRate;
  const dt = period / steps;

  const derivative = (t: number, [v, pAo]: number[]) => {
    const tc = ((t % period) + period) % period;
    const e = p.emin + (p.emax - p.emin) * activation(tc, period);
    const pLv = e * (v - p.v0);
    const qIn = p.preload > pLv ? (p.preload - pLv) / p.mitralValve : 0;
    const qOut = pLv > pAo ? (pLv - pAo) / p.aorticValve : 0;
    return [qIn - qOut, (qOut - (pAo - VENOUS_PRESSURE) / p.svr) / p.compliance];
  };

  // Run several beats so the circulation settles, then record the last one.
  let y = [120, 80];
  let t = 0;
  for (let i = 0; i < (beats - 1) * steps; i++) {
    y = rk4Step(derivative, t, y, dt);
    t += dt;
  }

  const out: CardiacResult = { t: [], pLv: [], pAo: [], pLa: [], volume: [], flow: [], ecg: [], period };
  const start = t;
  for (let i = 0; i <= steps; i++) {
    const tc = t - start;
    const e = p.emin + (p.emax - p.emin) * activation(tc, period);
    const pLv = e * (y[0] - p.v0);
    out.t.push(tc);
    out.pLv.push(pLv);
    out.pAo.push(y[1]);
    out.pLa.push(p.preload);
    out.volume.push(y[0]);
    out.flow.push(pLv > y[1] ? (pLv - y[1]) / p.aorticValve : 0);
    out.ecg.push(ecgAt(tc, period));
    if (i < steps) {
      y = rk4Step(derivative, t, y, dt);
      t += dt;
    }
  }
  return out;
}

export function summarize(r: CardiacResult, p: CardiacParams): CardiacSummary {
  const edv = Math.max(...r.volume);
  const esv = Math.min(...r.volume);
  const strokeVolume = edv - esv;
  const systolic = Math.max(...r.pAo);
  const diastolic = Math.min(...r.pAo);

  // Stroke work is the area enclosed by the PV loop (shoelace formula).
  let area = 0;
  for (let i = 1; i < r.volume.length; i++) {
    area += (r.volume[i - 1] - r.volume[i]) * (r.pLv[i] + r.pLv[i - 1]) / 2;
  }
  // mmHg·mL → joules: 1 mmHg·mL = 1.333e-4 J
  const strokeWork = Math.abs(area) * 1.333e-4;

  let valveGradient = 0;
  for (let i = 0; i < r.flow.length; i++) {
    if (r.flow[i] > 0) valveGradient = Math.max(valveGradient, r.pLv[i] - r.pAo[i]);
  }

  return {
    edv,
    esv,
    strokeVolume,
    ejectionFraction: (strokeVolume / edv) * 100,
    cardiacOutput: (strokeVolume * p.heartRate) / 1000,
    systolic,
    diastolic,
    meanArterial: diastolic + (systolic - diastolic) / 3,
    pulsePressure: systolic - diastolic,
    strokeWork,
    peakLvPressure: Math.max(...r.pLv),
    valveGradient,
  };
}

export type Phase = 'filling' | 'isovolumetric contraction' | 'ejection' | 'isovolumetric relaxation';

/** Which of the four phases of the cycle a given instant belongs to. */
export function phaseAt(r: CardiacResult, i: number): Phase {
  const ejecting = r.flow[i] > 1e-6;
  const filling = r.pLa[i] > r.pLv[i];
  if (ejecting) return 'ejection';
  if (filling) return 'filling';
  // Neither valve open: tell the two isovolumetric phases apart by whether
  // ventricular pressure is still rising.
  const next = r.pLv[Math.min(i + 1, r.pLv.length - 1)];
  return next >= r.pLv[i] ? 'isovolumetric contraction' : 'isovolumetric relaxation';
}
