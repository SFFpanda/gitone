/**
 * The baroreceptor reflex: how blood pressure holds itself steady.
 *
 * Stretch receptors in the carotid sinus and aortic arch fire faster as
 * pressure rises. Their traffic runs to the brainstem, which answers by
 * cutting sympathetic outflow and raising vagal tone, which slows the
 * heart and relaxes the arteries, which lowers pressure again. It is a
 * negative feedback loop with a delay in it, and that combination is the
 * reason this model belongs in an engineering course as much as a medical
 * one: raise the gain far enough and a stabiliser becomes an oscillator.
 *
 * The loop here is deliberately the textbook one — sensor, controller with
 * a first-order lag, plant — so that a control-systems student can point at
 * each block and a medical student can point at each organ.
 */

export interface BaroParams {
  /**
   * Reflex gain: how hard the brainstem pushes back per mmHg of error.
   * Falls with age and in diabetic autonomic neuropathy; this is why old
   * patients faint when they stand up.
   */
  gain: number;
  /** How long the effectors take to respond, s. The lag in the loop. */
  tau: number;
  /** Neural conduction and synaptic delay, s. Pure dead time. */
  delay: number;
  /** Pressure the brainstem is defending, mmHg. Chronic hypertension resets it upward. */
  setPoint: number;
  /** Heart rate change per unit of sympathetic drive, bpm. */
  heartGain: number;
  /** Vessel tone change per unit of sympathetic drive, fraction. */
  vesselGain: number;
  /** Disturbance to reject. */
  challenge: 'haemorrhage' | 'standing' | 'valsalva' | 'step';
  /** Size of the disturbance, 0–1. */
  severity: number;
  /** Switch the reflex off, to see what it was doing. */
  reflexOn: boolean;
}

export interface BaroPoint {
  t: number;
  /** Mean arterial pressure, mmHg. */
  map: number;
  heartRate: number;
  strokeVolume: number;
  cardiacOutput: number;
  /** Systemic vascular resistance, relative to normal. */
  resistance: number;
  /** Sympathetic outflow, 0–2, with 1 being resting tone. */
  sympathetic: number;
  /** Baroreceptor firing rate, spikes/s. */
  firing: number;
}

export interface BaroSummary {
  /** Lowest pressure reached, mmHg. */
  nadir: number;
  /** When it happened, s. */
  nadirAt: number;
  /** Pressure once everything settles, mmHg. */
  settled: number;
  /** How much of the disturbance the reflex removed, 0–1. */
  correction: number;
  /** Time to come back within 5 mmHg of the final value, s. NaN if it never does. */
  recoveryTime: number;
  /** Overshoot past the final value, mmHg. */
  overshoot: number;
  /** How far the pressure is still swinging at the end, mmHg. */
  swing: number;
  /** True when the pressure is still swinging at the end — the loop has gone unstable. */
  oscillating: boolean;
  peakHeartRate: number;
  reading: string;
}

export const RESTING_MAP = 93;
export const RESTING_HR = 72;
export const RESTING_SV = 70;
/** Firing rate at the set point, spikes/s. */
export const FIRING_AT_SETPOINT = 40;
/** Receptors saturate: below this pressure they fall silent. */
export const FIRING_THRESHOLD = 50;
export const FIRING_SATURATION = 170;
/** mmHg per (L/min × resistance unit). */
export const PRESSURE_CONSTANT = RESTING_MAP / ((RESTING_HR * RESTING_SV) / 1000);

export const standardParams: BaroParams = {
  gain: 1,
  tau: 6,
  delay: 1.5,
  setPoint: RESTING_MAP,
  heartGain: 45,
  vesselGain: 0.55,
  challenge: 'haemorrhage',
  severity: 0.5,
  reflexOn: true,
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * The sensor. Firing rate is sigmoid in pressure: flat at the extremes,
 * steepest right at the operating point, which is exactly where a sensor
 * wants to be most sensitive. It is centred on the set point, so the
 * receptor reads exactly FIRING_AT_SETPOINT at the pressure the brainstem
 * is defending — resetting the set point slides the whole curve along,
 * which is what happens in chronic hypertension.
 */
export const FIRING_SLOPE = 20;

export function firingRate(map: number, setPoint = RESTING_MAP): number {
  const x = (map - setPoint) / FIRING_SLOPE;
  return (2 * FIRING_AT_SETPOINT) / (1 + Math.exp(-x));
}

/**
 * The disturbance, as a multiplier on filling and a shift in resistance.
 * Each challenge attacks the loop in a different place, which is the point
 * of offering four of them.
 */
export function disturbanceAt(p: BaroParams, t: number): { filling: number; resistance: number } {
  const s = p.severity;
  switch (p.challenge) {
    case 'haemorrhage': {
      // Blood is lost steadily over the first half-minute and stays lost.
      const lost = clamp(t / 30, 0, 1) * s * 0.45;
      return { filling: 1 - lost, resistance: 1 };
    }
    case 'standing': {
      // On standing, about 700 mL pools in the legs within a couple of seconds.
      if (t < 10) return { filling: 1, resistance: 1 };
      const pooled = clamp((t - 10) / 2, 0, 1) * s * 0.35;
      return { filling: 1 - pooled, resistance: 1 };
    }
    case 'valsalva': {
      // Straining for 15 s: raised intrathoracic pressure throttles venous
      // return, then release lets it flood back.
      if (t < 10) return { filling: 1, resistance: 1 };
      if (t < 25) return { filling: 1 - s * 0.5, resistance: 1 };
      if (t < 30) return { filling: 1 + s * 0.25, resistance: 1 };
      return { filling: 1, resistance: 1 };
    }
    case 'step':
    default: {
      // A clean step change in resistance: the control-systems version.
      if (t < 10) return { filling: 1, resistance: 1 };
      return { filling: 1, resistance: 1 - s * 0.4 };
    }
  }
}

/**
 * Run the loop. Explicit Euler at 20 ms is plenty for time constants of
 * seconds, and the delay is a ring buffer of past pressures.
 */
export function simulateBaroreflex(p: BaroParams, duration = 90, dt = 0.02): BaroPoint[] {
  const steps = Math.round(duration / dt);
  const delaySteps = Math.max(0, Math.round(p.delay / dt));
  const history: number[] = new Array(delaySteps + 1).fill(p.setPoint);

  let sympathetic = 1;
  let map = RESTING_MAP;
  const out: BaroPoint[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const d = disturbanceAt(p, t);

    // --- sensor, reading pressure as it was `delay` seconds ago
    const sensed = history[(i - delaySteps + history.length * 2) % history.length];
    const firing = firingRate(sensed, p.setPoint);

    // --- controller: a first-order lag toward the drive the error asks for
    if (p.reflexOn) {
      const error = (FIRING_AT_SETPOINT - firing) / 40;
      const target = clamp(1 + p.gain * error * 1.8, 0, 2.4);
      sympathetic += ((target - sympathetic) / p.tau) * dt;
    } else {
      sympathetic = 1;
    }
    sympathetic = clamp(sympathetic, 0, 2.4);

    // --- plant: the circulation
    const drive = sympathetic - 1;
    const heartRate = clamp(RESTING_HR + p.heartGain * drive, 35, 180);
    // Less filling means a smaller stroke volume (Starling), and a fast
    // heart has less time to fill, which is why tachycardia alone cannot
    // rescue a pressure for long.
    const fillingPenalty = clamp(1 - (heartRate - RESTING_HR) / 420, 0.6, 1);
    const strokeVolume = clamp(RESTING_SV * d.filling * fillingPenalty * (1 + 0.1 * drive), 10, 120);
    const cardiacOutput = (heartRate * strokeVolume) / 1000;
    const resistance = clamp(d.resistance * (1 + p.vesselGain * drive), 0.4, 2.2);

    map = PRESSURE_CONSTANT * cardiacOutput * resistance;

    history[i % history.length] = map;
    out.push({ t, map, heartRate, strokeVolume, cardiacOutput, resistance, sympathetic, firing });
  }

  return out;
}

export function summarize(p: BaroParams): BaroSummary {
  const trace = simulateBaroreflex(p);
  const after = trace.filter((x) => x.t >= 10);

  let nadir = Infinity;
  let nadirAt = 0;
  for (const x of after) {
    if (x.map < nadir) {
      nadir = x.map;
      nadirAt = x.t;
    }
  }

  const tail = trace.slice(-Math.round(trace.length * 0.1));
  const settled = tail.reduce((a, x) => a + x.map, 0) / tail.length;
  const tailMin = Math.min(...tail.map((x) => x.map));
  const tailMax = Math.max(...tail.map((x) => x.map));
  const swing = tailMax - tailMin;
  const oscillating = swing > 6;

  // What the pressure would have done with the reflex switched off.
  const openLoop = p.reflexOn ? summarizeOpenLoop(p) : settled;
  const fell = RESTING_MAP - openLoop;
  const correction = fell > 0.5 ? clamp((settled - openLoop) / fell, 0, 1) : 1;

  // Recovery: the last moment it was more than 5 mmHg away from where it ends
  // up. Only meaningful when there was a dip to recover from at all — a slow
  // bleed never deviates from its own settling curve, so there is no
  // recovery time to quote and NaN says so honestly.
  let recoveryTime = NaN;
  if (nadir < settled - 5) {
    for (let i = after.length - 1; i >= 0; i--) {
      if (Math.abs(after[i].map - settled) > 5) {
        recoveryTime = after[i].t - 10;
        break;
      }
    }
  }

  const overshoot = Math.max(0, Math.max(...after.map((x) => x.map)) - settled);
  const peakHeartRate = Math.max(...trace.map((x) => x.heartRate));

  let reading: string;
  if (!p.reflexOn) {
    reading = `With the reflex off the pressure simply falls to ${settled.toFixed(0)} mmHg and stays there. Nothing is defending it.`;
  } else if (oscillating) {
    reading = `The loop is unstable. Gain ${p.gain.toFixed(1)} with a ${p.tau.toFixed(0)} s lag and ${p.delay.toFixed(1)} s of delay means the correction keeps arriving after it was needed, so the pressure hunts instead of settling, still swinging ${swing.toFixed(0)} mmHg at the end.`;
  } else if (correction > 0.6) {
    const timing = Number.isNaN(recoveryTime)
      ? 'without ever letting it dip'
      : `after a dip lasting ${recoveryTime.toFixed(0)} s`;
    reading = `The reflex holds on to ${(correction * 100).toFixed(0)}% of the lost pressure, ${timing}, at the cost of a heart rate of ${peakHeartRate.toFixed(0)}. The number on the monitor looks better than the patient is.`;
  } else {
    reading = `The reflex only recovers ${(correction * 100).toFixed(0)}% of the fall. It is working, but the disturbance is bigger than it can cover.`;
  }

  return { nadir, nadirAt, settled, correction, recoveryTime, overshoot, swing, oscillating, peakHeartRate, reading };
}

function summarizeOpenLoop(p: BaroParams): number {
  const trace = simulateBaroreflex({ ...p, reflexOn: false });
  const tail = trace.slice(-Math.round(trace.length * 0.1));
  return tail.reduce((a, x) => a + x.map, 0) / tail.length;
}
