/**
 * The stretch reflex, as a pathway you can cut.
 *
 * A tendon tap stretches the muscle spindle, the Ia afferent fires, it
 * crosses a single synapse in the cord, and the motor neuron contracts
 * the muscle that was stretched. It is the only monosynaptic reflex in
 * the body, which is why its latency is short enough to be worth
 * measuring and why a lesion anywhere along it is so easy to localise.
 *
 * The clinically useful part is not that the reflex works but how it
 * fails. Break the arc anywhere and the reflex disappears. Remove the
 * brain's inhibition of it and the reflex becomes exaggerated instead —
 * so an absent reflex and a brisk one point in opposite directions along
 * the nervous system, and that single distinction localises more lesions
 * at the bedside than any scan.
 */

export interface ReflexParams {
  /** How hard the tendon is tapped, 0–1. */
  tapStrength: number;
  /** Muscle spindle sensitivity, 1 = normal. Gamma drive sets it. */
  spindleSensitivity: number;
  /** Ia afferent conduction, 1 = normal. Demyelination slows it; axon loss blocks it. */
  afferentConduction: number;
  /** Motor neuron conduction, 1 = normal. */
  efferentConduction: number;
  /** Excitability of the motor neuron pool, 1 = normal. */
  motorNeuronPool: number;
  /**
   * Descending inhibition from the brain, 1 = normal.
   * An upper motor neuron lesion removes it, and the reflex is released.
   */
  descendingInhibition: number;
  /** Neuromuscular junction and muscle, 1 = normal. */
  muscle: number;
  /** Clenching the teeth and pulling the hands apart, which reinforces a reflex. */
  jendrassik: boolean;
}

export interface Station {
  name: string;
  /** Milliseconds after the tap that the signal arrives here. */
  arrivesAt: number;
  /** Signal strength leaving this station, 1 = a normal tap's worth. */
  signal: number;
  /** True when this station is where the signal dies. */
  blocked: boolean;
  what: string;
}

export interface ReflexSummary {
  /** Total time from tap to twitch, ms. Normally about 25 for the knee. */
  latency: number;
  /** Size of the twitch, 1 = a normal reflex. */
  amplitude: number;
  /** The 0 to 4+ scale a neurologist writes down. */
  grade: 0 | 1 | 2 | 3 | 4;
  gradeLabel: string;
  /** True when the reflex keeps re-triggering itself. */
  clonus: boolean;
  /** Where the arc is broken, if it is. */
  lesionAt: string | null;
  localises: string;
  reading: string;
}

/** Distances the signal travels, in metres, for a knee jerk in an adult. */
export const AFFERENT_LENGTH = 0.6;
export const EFFERENT_LENGTH = 0.6;
/** Ia afferents are the fastest nerves in the body, m/s. */
export const AFFERENT_VELOCITY = 65;
export const EFFERENT_VELOCITY = 55;
/** One synapse in the cord, ms. The whole reflex has only this one. */
export const SYNAPTIC_DELAY = 0.8;
/** Time for the muscle to start shortening once its fibres fire, ms. */
export const CONTRACTION_DELAY = 4;
/** Below this, nothing is felt at the knee. */
export const DETECTION_THRESHOLD = 0.08;

/** Rise and fall time constants of a single twitch, ms. */
const TWITCH_RISE = 12;
const TWITCH_FALL = 55;
/**
 * Peak of (1 − e^(−t/rise))·e^(−t/fall), which is about 0.56 rather than 1.
 * The waveform is divided by it so that the height of the curve on the
 * chart is the amplitude the summary reports, instead of 56% of it.
 */
const TWITCH_PEAK = (() => {
  const u = TWITCH_RISE / (TWITCH_RISE + TWITCH_FALL);
  const at = -TWITCH_RISE * Math.log(u);
  return (1 - Math.exp(-at / TWITCH_RISE)) * Math.exp(-at / TWITCH_FALL);
})();

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const standardParams: ReflexParams = {
  tapStrength: 0.7,
  spindleSensitivity: 1,
  afferentConduction: 1,
  efferentConduction: 1,
  motorNeuronPool: 1,
  descendingInhibition: 1,
  muscle: 1,
  jendrassik: false,
};

/**
 * Walk the signal around the arc. Each station reports when the signal
 * reached it and how much of it survived.
 */
export function traceReflex(p: ReflexParams): Station[] {
  const out: Station[] = [];
  let t = 0;
  let signal = clamp(p.tapStrength, 0, 1) / 0.7;
  let dead = false;

  const push = (name: string, what: string) => {
    const blocked = !dead && signal < DETECTION_THRESHOLD;
    if (blocked) dead = true;
    out.push({ name, arrivesAt: t, signal: dead && !blocked ? 0 : signal, blocked, what });
  };

  push('Tendon tap', 'The hammer stretches the tendon, and with it the muscle.');

  // --- the spindle turns stretch into firing
  signal *= clamp(p.spindleSensitivity, 0, 2);
  // Reinforcement works by raising gamma drive, which pre-tightens the
  // spindle so the same tap produces more firing. It cannot conjure a
  // reflex whose arc is broken, only reveal one that was merely faint.
  if (p.jendrassik) signal *= 1.5;
  push('Muscle spindle', 'Stretch is turned into a volley of impulses. Gamma drive sets how touchy it is.');

  // --- up the Ia afferent
  const afferentSpeed = AFFERENT_VELOCITY * clamp(p.afferentConduction, 0.05, 1.5);
  t += (AFFERENT_LENGTH / afferentSpeed) * 1000;
  signal *= clamp(p.afferentConduction, 0, 1.2) > 0.1 ? 1 : 0;
  signal *= Math.min(1, clamp(p.afferentConduction, 0, 1.2) * 1.4);
  push('Ia afferent', 'The fastest nerve in the body, running to the cord without stopping anywhere.');

  // --- the single synapse
  t += SYNAPTIC_DELAY;
  // This is where the brain has its say. Normally it holds the reflex
  // down; take that away and the same input produces a far bigger answer.
  const inhibition = clamp(p.descendingInhibition, 0, 2);
  const release = 1 + 1.9 * (1 - inhibition);
  signal *= clamp(p.motorNeuronPool, 0, 2) * release;
  push('Motor neuron', 'One synapse, and the only one. The brain sets how excitable this cell is.');

  // --- down the motor axon
  const efferentSpeed = EFFERENT_VELOCITY * clamp(p.efferentConduction, 0.05, 1.5);
  t += (EFFERENT_LENGTH / efferentSpeed) * 1000;
  signal *= Math.min(1, clamp(p.efferentConduction, 0, 1.2) * 1.4);
  push('Motor axon', 'Back down the leg to the muscle it came from.');

  // --- the muscle
  t += CONTRACTION_DELAY;
  signal *= clamp(p.muscle, 0, 1.5);
  push('Muscle', 'The quadriceps shortens and the leg kicks.');

  return out;
}

/** The twitch over time, for drawing. */
export function twitchCurve(p: ReflexParams, duration = 300, dt = 1): { t: number[]; force: number[] } {
  const stations = traceReflex(p);
  const final = stations[stations.length - 1];
  const amplitude = final.blocked ? 0 : final.signal;
  const start = final.arrivesAt;

  const t: number[] = [];
  const force: number[] = [];
  const summary = summarize(p);

  for (let i = 0; i * dt <= duration; i++) {
    const time = i * dt;
    let f = 0;
    if (time >= start) {
      // A twitch: fast rise, slower fall.
      const x = time - start;
      f = (amplitude / TWITCH_PEAK) * (1 - Math.exp(-x / TWITCH_RISE)) * Math.exp(-x / TWITCH_FALL);
    }
    // Clonus is the reflex re-triggering itself, because the twitch
    // stretches the muscle again and nothing is damping it.
    if (summary.clonus && time >= start) {
      for (let beat = 1; beat <= 5; beat++) {
        const at = start + beat * 140;
        if (time >= at) {
          const x = time - at;
          f += ((amplitude * 0.75) / TWITCH_PEAK) * (1 - Math.exp(-x / TWITCH_RISE)) * Math.exp(-x / TWITCH_FALL);
        }
      }
    }
    t.push(time);
    force.push(f);
  }
  return { t, force };
}

export function summarize(p: ReflexParams): ReflexSummary {
  const stations = traceReflex(p);
  const final = stations[stations.length - 1];
  const broken = stations.find((x) => x.blocked) ?? null;

  const amplitude = broken ? 0 : final.signal;
  // A reflex that never arrives has no latency to quote. Reporting the
  // time a signal would have taken had it survived is worse than saying
  // nothing, so this is NaN and the page shows a dash.
  const latency = broken ? NaN : final.arrivesAt;

  let grade: ReflexSummary['grade'] = 2;
  if (amplitude < DETECTION_THRESHOLD) grade = 0;
  else if (amplitude < 0.55) grade = 1;
  else if (amplitude < 1.6) grade = 2;
  else if (amplitude < 2.6) grade = 3;
  else grade = 4;

  const gradeLabel = ['absent', 'reduced', 'normal', 'brisk', 'brisk with clonus'][grade];
  const clonus = grade === 4;

  const lesionAt = broken ? broken.name : null;

  let localises: string;
  if (grade === 0) {
    localises = `The arc is broken at the ${broken?.name.toLowerCase() ?? 'muscle'}. An absent reflex means the loop itself has been cut, which puts the lesion in the nerve, the root or the muscle — below the brain, not in it.`;
  } else if (grade >= 3) {
    localises =
      'A brisk reflex is not a sign of a healthy nerve. It means the brain has stopped holding the reflex down, so the lesion is above the cord segment — an upper motor neuron problem, and the opposite direction from an absent reflex.';
  } else if (grade === 1) {
    localises = 'A reduced reflex: the arc is intact but something along it is weakened rather than cut.';
  } else {
    localises = 'A normal reflex, which means the whole arc and the brain above it are intact at this level.';
  }

  let reading: string;
  if (grade === 0) {
    reading = `No reflex. The signal dies at the ${broken?.name.toLowerCase()}, so the tap never reaches the muscle.`;
  } else if (clonus) {
    reading = `A grade 4 reflex with clonus at a latency of ${latency.toFixed(0)} ms. Released from the brain's control, the twitch re-stretches the muscle and sets the whole thing off again.`;
  } else if (grade === 3) {
    reading = `A brisk reflex, ${amplitude.toFixed(1)} times normal, at a latency of ${latency.toFixed(0)} ms. The pathway is intact and nothing is restraining it.`;
  } else {
    reading = `A ${gradeLabel} reflex at a latency of ${latency.toFixed(0)} ms. The whole arc takes about as long as a single word to say.`;
  }

  return { latency, amplitude, grade, gradeLabel, clonus, lesionAt, localises, reading };
}
