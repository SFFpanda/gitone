/**
 * The neuromuscular junction.
 *
 * Every nerve impulse that arrives here releases far more transmitter than
 * is needed to fire the muscle. That margin is called the safety factor,
 * it is normally about four, and nearly every disease and drug of this
 * synapse is a different way of eating into it. Nothing goes wrong until
 * the margin is gone, and then everything goes wrong at once — which is
 * why myasthenic patients are fine in the morning and cannot hold their
 * eyes open by the evening.
 *
 * The model is a chain: calcium lets vesicles go, transmitter crosses the
 * cleft, receptors bind it, and the resulting endplate potential either
 * clears threshold or does not. Running a train of impulses through it
 * reproduces the two patterns a clinic actually looks for — the fade of
 * myasthenia and the warm-up of Lambert–Eaton — without either being
 * written in.
 */

export interface SynapseParams {
  /** Stimulation frequency, Hz. Train-of-four is 2 Hz; tetanic testing is 50. */
  frequency: number;
  /** Number of impulses in the train. */
  impulses: number;
  /** Calcium entry per impulse, 1 = normal. Lambert–Eaton and magnesium lower it. */
  calciumEntry: number;
  /** Vesicles available to go at once, as a fraction of normal. Botulinum destroys the machinery. */
  releaseMachinery: number;
  /** Receptors on the endplate, 1 = normal. Myasthenia gravis destroys them. */
  receptorDensity: number;
  /** Competitive blocker in the cleft, e.g. curare or rocuronium. 0–5 multiples of its Ki. */
  competitiveBlocker: number;
  /** Acetylcholinesterase activity, 1 = normal. Neostigmine lowers it; so do nerve agents. */
  esterase: number;
}

export interface SynapsePoint {
  t: number;
  /** Residual calcium in the terminal, relative to one impulse's worth. */
  calcium: number;
  /** Vesicles ready to release, as a fraction of a full store. */
  pool: number;
  /** Quanta released by the impulse at this moment. */
  released: number;
  /** Acetylcholine in the cleft, arbitrary units. */
  acetylcholine: number;
  /** Fraction of receptors occupied. */
  occupancy: number;
  /** Endplate potential, mV of depolarisation. */
  epp: number;
  /** Fraction of the muscle's fibres that fired. This is the twitch you can see. */
  twitch: number;
  /** Whether the endplate is above threshold at this instant. */
  fired: boolean;
}

export interface SynapseSummary {
  /** Twitch of the first impulse, as a fraction of the muscle. */
  firstTwitch: number;
  /** Twitch of the fourth. */
  fourthTwitch: number;
  /** Endplate potential of the first impulse, mV. */
  firstEpp: number;
  /** Endplate potential of the fourth, mV. The pair a clinic compares. */
  fourthEpp: number;
  /** Fourth divided by first. Under 0.9 is fade; over 1.1 is facilitation. */
  trainOfFourRatio: number;
  /** First endplate potential divided by threshold. Normally about 4. */
  safetyFactor: number;
  /** How many of the impulses actually fired the muscle. */
  firedCount: number;
  pattern: 'normal' | 'fade' | 'facilitation' | 'block';
  reading: string;
  notes: string[];
}

/** Depolarisation needed to fire the muscle fibre, mV. */
export const THRESHOLD = 10;
/**
 * Spread of threshold across the fibres of one muscle, as a fraction.
 * Fibres are not identical, so a muscle does not fire all-or-none: the
 * twitch is the share of its fibres whose endplate cleared threshold.
 */
export const FIBRE_SPREAD = 0.18;
/** Vesicles in a full readily releasable pool. */
export const POOL_SIZE = 300;
/** Chance a given vesicle goes, per impulse, at normal calcium. */
export const BASE_RELEASE_PROBABILITY = 0.25;
/** Depolarisation one quantum produces when receptors are intact, mV. */
export const QUANTUM_MV = 1.08;
/** How long residual calcium lingers in the terminal, ms. */
export const CALCIUM_TAU = 120;
/** How strongly residual calcium raises the chance of release. */
export const FACILITATION = 1.1;
/** How fast the vesicle pool refills from the reserve behind it, ms. */
export const REFILL_TAU = 900;
/** How long a quantum takes to empty into the cleft, ms. */
export const RELEASE_TAU = 0.35;
/** How fast occupied receptors desensitise, per ms at full occupancy. */
export const DESENSITISATION_ON = 0.02;
/** How fast they recover, per ms. */
export const DESENSITISATION_OFF = 0.0024;
/** Acetylcholine cleared per ms by a normal esterase, as a fraction. */
export const HYDROLYSIS_RATE = 1.4;
/** Transmitter concentration at which half the receptors are occupied. */
export const RECEPTOR_KD = 22;
/** Transmitter released per quantum, in the same units as RECEPTOR_KD. */
export const PER_QUANTUM = 0.62;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const standardParams: SynapseParams = {
  frequency: 2,
  impulses: 4,
  calciumEntry: 1,
  releaseMachinery: 1,
  receptorDensity: 1,
  competitiveBlocker: 0,
  esterase: 1,
};

/**
 * Receptor occupancy for a given amount of transmitter.
 * A competitive blocker raises the apparent Kd rather than capping the
 * maximum, which is exactly why more transmitter can overcome it — and
 * why an anticholinesterase reverses curare but not botulinum.
 */
export function occupancyOf(acetylcholine: number, blocker: number): number {
  const apparentKd = RECEPTOR_KD * (1 + Math.max(0, blocker));
  return acetylcholine / (acetylcholine + apparentKd);
}

/**
 * The share of a muscle's fibres that an endplate potential of this size
 * will fire. A healthy junction is far enough above threshold that normal
 * rundown costs it nothing; a junction with no margin loses fibres with
 * every impulse, and that is what fade is.
 */
export function twitchFrom(epp: number): number {
  return 1 / (1 + Math.exp(-(epp - THRESHOLD) / (FIBRE_SPREAD * THRESHOLD)));
}

/** The endplate potential a given occupancy produces, mV. */
export function eppFrom(occupancy: number, receptorDensity: number): number {
  // Occupancy is scaled back to quanta-equivalents so that a normal
  // junction lands on the measured endplate potential of about 40 mV.
  const equivalentQuanta = (occupancy / (1 - Math.min(0.999, occupancy))) * (RECEPTOR_KD / PER_QUANTUM);
  return equivalentQuanta * QUANTUM_MV * clamp(receptorDensity, 0, 2);
}

/** Run a train of impulses through the junction. */
export function simulateSynapse(p: SynapseParams, dt = 0.05): SynapsePoint[] {
  const interval = 1000 / Math.max(0.1, p.frequency);
  const duration = interval * Math.max(1, p.impulses) + 400;
  const steps = Math.round(duration / dt);

  let calcium = 0;
  let pool = 1;
  let pending = 0;
  let acetylcholine = 0;
  let desensitised = 0;
  const out: SynapsePoint[] = [];

  let nextImpulse = 0;
  let impulsesFired = 0;

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    let released = 0;

    if (impulsesFired < p.impulses && t >= nextImpulse) {
      // Calcium entering raises the chance that any given vesicle goes.
      // Residual calcium from the last impulse adds to it, which is what
      // facilitation is.
      const ca = clamp(p.calciumEntry, 0, 3);
      const probability = clamp(BASE_RELEASE_PROBABILITY * ca * (1 + FACILITATION * calcium), 0, 0.95);
      released = pool * POOL_SIZE * probability * clamp(p.releaseMachinery, 0, 1.5);
      pool = Math.max(0, pool - released / POOL_SIZE);
      // The transmitter does not appear in the cleft instantly. It takes a
      // fraction of a millisecond to get there, and the esterase is
      // already working on it while it arrives — which is the whole reason
      // an anticholinesterase raises the peak and not just the tail.
      pending += released * PER_QUANTUM;
      calcium += ca;
      impulsesFired += 1;
      nextImpulse += interval;
    }

    const available = clamp(p.receptorDensity, 0, 2) * (1 - desensitised);
    const occupancy = occupancyOf(acetylcholine, p.competitiveBlocker);
    const epp = eppFrom(occupancy, available);

    out.push({
      t,
      calcium,
      pool,
      released,
      acetylcholine,
      occupancy,
      epp,
      twitch: twitchFrom(epp),
      // The endplate is above threshold at this instant. It cannot be
      // tested at the moment of release: the transmitter has not crossed
      // the cleft yet, so the potential has not risen.
      fired: epp >= THRESHOLD,
    });

    // --- between steps
    const arriving = pending * (dt / RELEASE_TAU);
    pending -= arriving;
    acetylcholine += arriving;

    calcium -= (calcium / CALCIUM_TAU) * dt;
    pool += ((1 - pool) / REFILL_TAU) * dt;
    acetylcholine -= acetylcholine * HYDROLYSIS_RATE * clamp(p.esterase, 0.02, 3) * dt;
    acetylcholine = Math.max(0, acetylcholine);

    // Receptors held open too long stop responding. This is what turns a
    // flood of transmitter into a paralysis of its own.
    desensitised += (DESENSITISATION_ON * occupancy * (1 - desensitised) - DESENSITISATION_OFF * desensitised) * dt;
    desensitised = clamp(desensitised, 0, 0.98);
  }

  return out;
}

export function summarize(p: SynapseParams): SynapseSummary {
  const trace = simulateSynapse(p);
  // Each impulse's endplate potential is the peak it reaches, which is a
  // fraction of a millisecond after the transmitter starts arriving.
  const peaks: number[] = [];
  const fires: boolean[] = [];
  for (let i = 0; i < trace.length; i++) {
    if (trace[i].released <= 0) continue;
    let peak = 0;
    for (let j = i; j < trace.length && trace[j].t - trace[i].t < 8; j++) {
      if (trace[j].epp > peak) peak = trace[j].epp;
      if (j > i && trace[j].released > 0) break;
    }
    peaks.push(peak);
    fires.push(peak >= THRESHOLD);
  }

  const firstEpp = peaks[0] ?? 0;
  const fourthEpp = peaks[3] ?? peaks[peaks.length - 1] ?? 0;
  // The ratio a clinic measures is between twitches, not endplate
  // potentials. A healthy junction runs down just as much as a myasthenic
  // one does — it simply has the margin to spare, so the muscle never
  // notices. Fade is rundown seen through a threshold.
  const twitches = peaks.map(twitchFrom);
  const firstTwitch = twitches[0] ?? 0;
  const fourthTwitch = twitches[3] ?? twitches[twitches.length - 1] ?? 0;
  const trainOfFourRatio = firstTwitch > 0.01 ? fourthTwitch / firstTwitch : 0;
  const safetyFactor = firstEpp / THRESHOLD;
  const firedCount = fires.filter(Boolean).length;

  let pattern: SynapseSummary['pattern'] = 'normal';
  if (firedCount === 0) pattern = 'block';
  else if (trainOfFourRatio > 1.15) pattern = 'facilitation';
  else if (trainOfFourRatio < 0.9) pattern = 'fade';

  const notes: string[] = [];
  if (p.receptorDensity < 0.6) {
    notes.push(
      'Receptors have been destroyed, as in myasthenia gravis. Release is normal, so the first impulse may still clear threshold — but the store runs down with use and there is no margin left to cover it. That is why the weakness comes on through the day.',
    );
  }
  if (p.calciumEntry < 0.6) {
    notes.push(
      'Too little calcium gets in, so too little is released. Repeated firing lets calcium pile up in the terminal, so the junction gets stronger with use rather than weaker — the opposite of myasthenia, and the way Lambert–Eaton is told apart from it at the bedside.',
    );
  }
  if (p.competitiveBlocker > 0.5) {
    notes.push(
      'A competitive blocker is sitting on the receptors. It raises the transmitter needed rather than capping what is possible, so more acetylcholine beats it — which is why an anticholinesterase reverses this and not a blocked release.',
    );
  }
  if (p.releaseMachinery < 0.4) {
    notes.push(
      'The release machinery itself has been cut, as by botulinum toxin. No amount of calcium or anticholinesterase helps, because there is nothing left to release with. Recovery means growing new nerve terminals, which takes months.',
    );
  }
  if (p.esterase < 0.25) {
    notes.push(
      'With the esterase inhibited, transmitter lingers in the cleft and builds up through the train. In small measure that treats myasthenia; in large measure it is a nerve agent, and the endplate is depolarised into a block of its own.',
    );
  }

  let reading: string;
  if (pattern === 'block') {
    reading = `Nothing fires. The endplate potential reaches ${firstEpp.toFixed(1)} mV against a threshold of ${THRESHOLD} mV, so the muscle is paralysed.`;
  } else if (pattern === 'fade') {
    reading = `The response fades: the fourth impulse is ${(trainOfFourRatio * 100).toFixed(0)}% of the first. A normal junction holds steady because it has margin to spare, and this one does not.`;
  } else if (pattern === 'facilitation') {
    reading = `The response grows: the fourth impulse is ${(trainOfFourRatio * 100).toFixed(0)}% of the first. The junction starts weak and warms up, because calcium accumulates faster than the vesicles run out.`;
  } else {
    reading = `A safety factor of ${safetyFactor.toFixed(1)}. Every impulse clears threshold with room to spare, and the train holds steady — which is what a healthy junction looks like.`;
  }

  return { firstTwitch, fourthTwitch, firstEpp, fourthEpp, trainOfFourRatio, safetyFactor, firedCount, pattern, reading, notes };
}
