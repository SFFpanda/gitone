/**
 * The immune response as populations that eat each other.
 *
 * Four things change over the days of an infection: the pathogen, the
 * innate response that meets it first, the effector lymphocytes that take
 * several days to arrive, and the antibody they produce. Write down how
 * each feeds the others and the famous shape of the thing appears on its
 * own — a lag of about a week, a peak, a fall, and then a population of
 * memory cells that was not there before.
 *
 * The point of the model is the second exposure. Nothing about the
 * pathogen has changed and nothing about the rules has changed; the only
 * difference is that memory cells are already present, so the lag is
 * days instead of a week. That one change is the whole of immunology's
 * practical payoff, and it is why vaccination works.
 */

export interface ImmuneParams {
  /** How fast the pathogen doubles, per day. */
  growthRate: number;
  /** Size of the dose that gets in, in arbitrary units. */
  inoculum: number;
  /** Strength of the innate response, 1 = normal. Low in the very young and old. */
  innateStrength: number;
  /** How quickly lymphocytes are activated, 1 = normal. */
  adaptiveSpeed: number;
  /** Memory cells already present, 0 = never met this before. */
  priorMemory: number;
  /** How well antibody neutralises this pathogen, 1 = normal. */
  antibodyEfficacy: number;
  /** T-cell help, 1 = normal. HIV and immunosuppressants lower it. */
  tCellHelp: number;
  /** Days of simulation. */
  days: number;
}

export interface ImmunePoint {
  t: number;
  /** Pathogen load. */
  pathogen: number;
  innate: number;
  /** Effector lymphocytes. */
  effector: number;
  /** Memory cells, which persist. */
  memory: number;
  /** Antibody titre. */
  antibody: number;
  /** How ill the patient is, 0–1: damage from the pathogen and from the response itself. */
  symptoms: number;
}

export interface ImmuneSummary {
  /** Highest pathogen load reached. */
  peakPathogen: number;
  /** Day it peaked. */
  peakDay: number;
  /** Day the pathogen first falls below the threshold of detection. */
  clearedOn: number;
  /** Highest antibody titre. */
  peakAntibody: number;
  /** Day antibody first became detectable. */
  antibodyOn: number;
  /** Memory cells left at the end. */
  finalMemory: number;
  /** Area under the symptom curve: how ill, for how long. */
  illnessBurden: number;
  outcome: 'cleared' | 'cleared late' | 'overwhelmed' | 'chronic';
  reading: string;
  notes: string[];
}

/** Below this, the pathogen counts as cleared. */
export const DETECTION_LIMIT = 0.5;
/** Below this, antibody is not measurable. */
export const ANTIBODY_LIMIT = 0.5;
/** Carrying capacity: the most the pathogen can reach in this host. */
export const CARRYING_CAPACITY = 1e6;
/** How fast innate cells are called in. */
export const INNATE_RATE = 0.55;
export const INNATE_DECAY = 0.35;
/**
 * How fast an activated clone grows, per day.
 * The lag before an adaptive response is not a timer — it is the time a
 * handful of cells need to divide up into an army. Starting small and
 * doubling is what makes a first infection take a week.
 */
export const CLONAL_EXPANSION = 2.1;
/** Lymphocytes of the right specificity in a host that has never met this, as a starting population. */
export const NAIVE_SEED = 0.02;
/** How many effector cells each unit of memory can put up immediately. */
export const MEMORY_SEED = 2.2;
/** The pathogen load at which lymphocyte activation is half maximal. */
export const ACTIVATION_KM = 120;
/** Effector cells die off once the pathogen has gone. */
export const EFFECTOR_DECAY = 0.35;
/** The fraction of effector cells that become memory. */
export const MEMORY_FRACTION = 0.008;
/** Memory cells last years, so on this timescale they barely decline. */
export const MEMORY_DECAY = 0.0012;
/** Antibody made per effector cell per day. */
export const ANTIBODY_RATE = 0.9;
/**
 * How much more antibody a primed response makes per cell.
 * A second encounter is not just faster: the cells that answer it have
 * already been selected for fitting this antigen well, and they commit
 * to making antibody rather than deciding whether to. That is why the
 * titre after a booster beats the one after the first dose.
 */
export const PRIMED_ANTIBODY_BOOST = 1.9;
/** Antibody half-life is about three weeks. */
export const ANTIBODY_DECAY = 0.033;
/** How strongly innate cells, effectors and antibody kill. */
export const INNATE_KILL = 0.012;
export const EFFECTOR_KILL = 0.05;
export const ANTIBODY_KILL = 0.02;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const standardParams: ImmuneParams = {
  growthRate: 2.2,
  inoculum: 500,
  innateStrength: 1,
  adaptiveSpeed: 1,
  priorMemory: 0,
  antibodyEfficacy: 1,
  tCellHelp: 1,
  days: 40,
};

/** One step, fourth-order Runge–Kutta would be overkill; this is a fine Euler. */
export function simulateImmune(p: ImmuneParams, dt = 0.01): ImmunePoint[] {
  const out: ImmunePoint[] = [];
  const steps = Math.round(Math.max(1, p.days) / dt);
  const every = Math.max(1, Math.round(0.1 / dt));

  let pathogen = Math.max(0, p.inoculum);
  let innate = 0;
  // A host that has never met this pathogen has a handful of lymphocytes
  // that happen to fit it. A primed host has a standing population, and
  // that head start is the entire difference between the two curves.
  let effector = NAIVE_SEED + Math.max(0, p.priorMemory) * MEMORY_SEED;
  let memory = Math.max(0, p.priorMemory);
  let antibody = p.priorMemory > 0 ? Math.min(6, p.priorMemory * 0.5) : 0;

  const help = clamp(p.tCellHelp, 0, 2);

  for (let i = 0; i <= steps; i++) {
    if (i % every === 0) {
      // Illness is caused partly by the pathogen and partly by the
      // response to it — which is why a fever follows the immune system,
      // not the microbe.
      const symptoms = clamp(
        Math.log10(1 + pathogen) / 6 + (innate / 260) * 0.55,
        0,
        1,
      );
      out.push({ t: i * dt, pathogen, innate, effector, memory, antibody, symptoms });
    }

    const killing =
      INNATE_KILL * innate * clamp(p.innateStrength, 0, 3) +
      EFFECTOR_KILL * effector * help +
      ANTIBODY_KILL * antibody * clamp(p.antibodyEfficacy, 0, 3);

    const dPathogen = p.growthRate * pathogen * (1 - pathogen / CARRYING_CAPACITY) - killing * pathogen;

    // The innate response is fast and unspecific, and it does not learn.
    const dInnate = INNATE_RATE * Math.log10(1 + pathogen) * clamp(p.innateStrength, 0, 3) * 18 - INNATE_DECAY * innate;

    // Lymphocytes do not arrive, they multiply. While antigen is present
    // the clone doubles; once it has gone, the effectors die back. The
    // whole lag of a first infection is the time this takes to climb from
    // almost nothing, which is why a primed host has no lag worth the name.
    const antigenSignal = pathogen / (pathogen + ACTIVATION_KM);
    const dEffector =
      CLONAL_EXPANSION * clamp(p.adaptiveSpeed, 0, 3) * help * antigenSignal * effector -
      EFFECTOR_DECAY * effector;

    const dMemory = MEMORY_FRACTION * EFFECTOR_DECAY * effector - MEMORY_DECAY * memory;
    const primed = 1 + PRIMED_ANTIBODY_BOOST * Math.min(3, Math.max(0, p.priorMemory));
    const dAntibody = ANTIBODY_RATE * primed * effector * help - ANTIBODY_DECAY * antibody;

    pathogen = Math.max(0, pathogen + dPathogen * dt);
    innate = Math.max(0, innate + dInnate * dt);
    effector = Math.max(0, effector + dEffector * dt);
    memory = Math.max(0, memory + dMemory * dt);
    antibody = Math.max(0, antibody + dAntibody * dt);

    if (pathogen < 1e-4) pathogen = 0;
  }

  return out;
}

export function summarize(p: ImmuneParams): ImmuneSummary {
  const trace = simulateImmune(p);

  let peakPathogen = 0;
  let peakDay = 0;
  let peakAntibody = 0;
  let antibodyOn = NaN;
  let clearedOn = NaN;
  let illnessBurden = 0;

  for (let i = 0; i < trace.length; i++) {
    const x = trace[i];
    if (x.pathogen > peakPathogen) {
      peakPathogen = x.pathogen;
      peakDay = x.t;
    }
    if (x.antibody > peakAntibody) peakAntibody = x.antibody;
    if (Number.isNaN(antibodyOn) && x.antibody >= ANTIBODY_LIMIT) antibodyOn = x.t;
    if (Number.isNaN(clearedOn) && x.t > peakDay && x.pathogen < DETECTION_LIMIT) clearedOn = x.t;
    if (i > 0) illnessBurden += x.symptoms * (x.t - trace[i - 1].t);
  }

  const finalMemory = trace[trace.length - 1].memory;
  const end = trace[trace.length - 1];

  let outcome: ImmuneSummary['outcome'];
  if (end.pathogen >= CARRYING_CAPACITY * 0.25) outcome = 'overwhelmed';
  else if (Number.isNaN(clearedOn)) outcome = 'chronic';
  else if (clearedOn > 21) outcome = 'cleared late';
  else outcome = 'cleared';

  const notes: string[] = [];
  if (p.priorMemory > 0.5) {
    notes.push(
      'Memory cells were already here, so the lag that dominates a first infection has gone. The response starts on day one instead of day five, and the pathogen never gets the head start it needs.',
    );
  }
  if (p.tCellHelp < 0.4) {
    notes.push(
      'Without T-cell help the B cells cannot be driven properly, so antibody stays low however much antigen is present. This is why the infections that kill in advanced HIV are the ones a healthy immune system never notices.',
    );
  }
  if (p.innateStrength < 0.5) {
    notes.push(
      'A weak innate response matters more than it looks: it is the only thing holding the pathogen back during the days before the adaptive response arrives, and it sets how big a hole the lymphocytes have to dig the host out of.',
    );
  }
  if (p.adaptiveSpeed < 0.5) {
    notes.push('The adaptive response is slow to get going, which lengthens the lag and lets the pathogen climb higher before anything stops it.');
  }

  let reading: string;
  if (outcome === 'overwhelmed') {
    reading = `The pathogen outruns the response and reaches the ceiling. By the time antibody appears there is nothing left to defend.`;
  } else if (outcome === 'chronic') {
    reading = `The pathogen is held in check but never cleared — the two populations settle into a standoff rather than one winning.`;
  } else {
    reading =
      `Peak load on day ${peakDay.toFixed(1)}, cleared by day ${clearedOn.toFixed(1)}, with antibody first detectable on day ${Number.isNaN(antibodyOn) ? '—' : antibodyOn.toFixed(1)}. ` +
      `${finalMemory.toFixed(1)} units of memory are left behind, which is what makes the next encounter different.`;
  }

  return {
    peakPathogen,
    peakDay,
    clearedOn,
    peakAntibody,
    antibodyOn,
    finalMemory,
    illnessBurden,
    outcome,
    reading,
    notes,
  };
}
