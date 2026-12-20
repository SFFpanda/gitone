/**
 * Skeletal muscle: sliding filaments, Hill's equation, and fatigue.
 *
 * Three relationships between them explain almost everything a muscle
 * does, and all three come from the same picture of myosin heads reaching
 * across to actin and pulling.
 *
 * How much overlap there is sets the force — too short and the filaments
 * collide, too long and they barely touch. How fast the muscle is allowed
 * to shorten sets the force too, because a head that has just let go
 * cannot pull until it has attached again; that is Hill's hyperbola, and
 * it is why you can hold a weight you cannot lift. And power, the product
 * of the two, peaks in the middle of both — at about a third of maximum
 * speed, which is roughly the gear a cyclist chooses without being told.
 */

export interface MuscleParams {
  /** Sarcomere length, µm. Optimal is about 2.2. */
  sarcomereLength: number;
  /** Shortening velocity as a fraction of the maximum, 0–1. */
  velocity: number;
  /** Stimulation frequency, Hz. Below 10 gives separate twitches; above 40, tetanus. */
  frequency: number;
  /** Fraction of motor units recruited, 0–1. */
  recruitment: number;
  /** How long the muscle has been working, s. Force falls as it goes. */
  activityDuration: number;
  /** Fraction of fibres that are fast-twitch, 0–1. They are stronger and tire sooner. */
  fastTwitchFraction: number;
  /** Maximum shortening speed, muscle lengths per second. */
  vmax: number;
}

export interface LengthTensionPoint {
  length: number;
  active: number;
  passive: number;
  total: number;
}

export interface ForceVelocityPoint {
  velocity: number;
  force: number;
  power: number;
}

export interface MuscleSummary {
  /** Force the muscle makes right now, as a fraction of its maximum. */
  force: number;
  /** Active force from the cross-bridges alone. */
  activeForce: number;
  /** Passive force from the elastic tissue, which needs no energy. */
  passiveForce: number;
  /** Power output, in arbitrary units, peaking near a third of maximum speed. */
  power: number;
  /** How much of the maximum the fused tetanus reaches at this frequency. */
  summation: number;
  /** What fatigue has cost, 0–1. */
  fatigue: number;
  /** Velocity at which power is greatest, as a fraction of vmax. */
  optimalVelocity: number;
  region: 'ascending limb' | 'plateau' | 'descending limb';
  contraction: 'concentric' | 'twitches' | 'unfused tetanus' | 'fused tetanus';
  reading: string;
}

/** Sarcomere length at which overlap is best, µm. */
export const OPTIMAL_LENGTH = 2.2;
/** Where the filaments stop overlapping at all, µm. */
export const MAX_LENGTH = 3.65;
/** Where the thick filament hits the Z disc, µm. */
export const MIN_LENGTH = 1.27;
/** Top of the plateau, µm. Between these two, every head can reach. */
export const PLATEAU: [number, number] = [2.0, 2.25];
/** Hill's constant as a fraction of maximum force. About a quarter for skeletal muscle. */
export const HILL_A = 0.25;
/** Frequency at which twitches begin to merge, Hz. */
export const FUSION_START = 8;
/** Frequency above which the tetanus is fully fused, Hz. */
export const FUSION_COMPLETE = 45;
/** A single twitch reaches this fraction of the tetanic force. */
export const TWITCH_RATIO = 0.28;
/** How long a muscle can work before fatigue has taken most of its force, s. */
export const FATIGUE_TAU = 95;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export const standardParams: MuscleParams = {
  sarcomereLength: 2.2,
  velocity: 0,
  frequency: 50,
  recruitment: 1,
  activityDuration: 0,
  fastTwitchFraction: 0.5,
  vmax: 6,
};

/**
 * Active tension from filament overlap. The classic trapezoid: a plateau
 * where every myosin head can reach a thin filament, a descending limb as
 * they are pulled apart, and an ascending limb where the thin filaments
 * from opposite ends start colliding.
 */
export function activeTension(sarcomereLength: number): number {
  const l = sarcomereLength;
  if (l <= MIN_LENGTH || l >= MAX_LENGTH) return 0;
  if (l >= PLATEAU[0] && l <= PLATEAU[1]) return 1;
  if (l > PLATEAU[1]) return clamp((MAX_LENGTH - l) / (MAX_LENGTH - PLATEAU[1]), 0, 1);
  // The ascending limb has a steeper piece below about 1.7, where the
  // thick filament starts to crumple against the Z disc.
  if (l >= 1.7) return clamp((l - 1.7) / (PLATEAU[0] - 1.7), 0, 1) * 0.5 + 0.5;
  return clamp((l - MIN_LENGTH) / (1.7 - MIN_LENGTH), 0, 1) * 0.5;
}

/**
 * Passive tension from titin and the connective tissue around the fibres.
 * It costs no energy, and past the optimal length it is what stops a
 * muscle being torn apart.
 */
export function passiveTension(sarcomereLength: number): number {
  if (sarcomereLength <= OPTIMAL_LENGTH) return 0;
  const stretch = (sarcomereLength - OPTIMAL_LENGTH) / (MAX_LENGTH - OPTIMAL_LENGTH);
  return clamp(Math.exp(2.6 * stretch) - 1, 0, 3) / (Math.exp(2.6) - 1);
}

/**
 * Hill's force–velocity equation, solved for force.
 * (P + a)(v + b) = (P₀ + a) b, with a = b = 0.25·P₀ for skeletal muscle.
 */
export function hillForce(velocityFraction: number, isometricForce = 1): number {
  const v = clamp(velocityFraction, 0, 1);
  const a = HILL_A;
  // With v expressed as a fraction of vmax, the hyperbola is
  // P = P₀·(1 − v) / (1 + v/a).
  return isometricForce * ((1 - v) / (1 + v / a));
}

/** How much of the full tetanic force a train at this frequency reaches. */
export function summationAt(frequency: number): number {
  if (frequency <= 0) return 0;
  if (frequency <= FUSION_START) return TWITCH_RATIO;
  const x = clamp((frequency - FUSION_START) / (FUSION_COMPLETE - FUSION_START), 0, 1);
  // Twitches ride on top of each other until they merge completely.
  return TWITCH_RATIO + (1 - TWITCH_RATIO) * (1 - Math.exp(-3 * x)) / (1 - Math.exp(-3));
}

/** What fatigue has cost after a given time of work. */
export function fatigueAt(seconds: number, fastTwitchFraction: number): number {
  // Fast fibres run on glycolysis and tire quickly; slow fibres are
  // aerobic and can go nearly all day.
  const tau = FATIGUE_TAU * (1 - 0.75 * clamp(fastTwitchFraction, 0, 1)) + 20;
  const floor = 0.25 + 0.45 * (1 - clamp(fastTwitchFraction, 0, 1));
  return floor + (1 - floor) * Math.exp(-Math.max(0, seconds) / tau);
}

/** The length–tension curve, for drawing. */
export function lengthTensionCurve(points = 160): LengthTensionPoint[] {
  const out: LengthTensionPoint[] = [];
  for (let i = 0; i <= points; i++) {
    const length = 1.1 + (i / points) * (3.8 - 1.1);
    const active = activeTension(length);
    const passive = passiveTension(length);
    out.push({ length, active, passive, total: active + passive });
  }
  return out;
}

/** The force–velocity curve and the power it implies. */
export function forceVelocityCurve(isometricForce = 1, points = 120): ForceVelocityPoint[] {
  const out: ForceVelocityPoint[] = [];
  for (let i = 0; i <= points; i++) {
    const velocity = i / points;
    const force = hillForce(velocity, isometricForce);
    out.push({ velocity, force, power: force * velocity });
  }
  return out;
}

export function summarize(p: MuscleParams): MuscleSummary {
  const overlap = activeTension(p.sarcomereLength);
  const passiveForce = passiveTension(p.sarcomereLength);
  const summation = summationAt(p.frequency);
  const fatigue = fatigueAt(p.activityDuration, p.fastTwitchFraction);
  // Fast fibres make more force per unit area while they last. Scaled so
  // an even mix of fibre types is the reference muscle at 1.
  const fibreStrength = 1 + 0.5 * (clamp(p.fastTwitchFraction, 0, 1) - 0.5);

  const isometric = overlap * summation * clamp(p.recruitment, 0, 1) * fatigue * fibreStrength;
  const activeForce = hillForce(p.velocity, isometric);
  const force = activeForce + passiveForce;
  const power = activeForce * p.velocity * p.vmax;

  // Power peaks where the derivative of P·v is zero. For this hyperbola
  // that is at v = √(a² + a) − a, which is about 0.31 of vmax.
  const optimalVelocity = Math.sqrt(HILL_A * HILL_A + HILL_A) - HILL_A;

  const region: MuscleSummary['region'] =
    p.sarcomereLength < PLATEAU[0] ? 'ascending limb' : p.sarcomereLength > PLATEAU[1] ? 'descending limb' : 'plateau';

  let contraction: MuscleSummary['contraction'];
  if (p.frequency <= FUSION_START) contraction = 'twitches';
  else if (p.frequency < FUSION_COMPLETE) contraction = 'unfused tetanus';
  else if (p.velocity > 0.001) contraction = 'concentric';
  else contraction = 'fused tetanus';

  let reading: string;
  if (overlap < 0.05) {
    reading =
      p.sarcomereLength > OPTIMAL_LENGTH
        ? 'Stretched so far that the filaments no longer overlap. There is nothing for the myosin heads to pull on, so all the force you can measure is passive.'
        : 'Shortened so far that the thick filament is jammed against the Z disc. The muscle cannot make any active force at all here.';
  } else if (p.velocity > 0.85) {
    reading = `Shortening at ${(p.velocity * 100).toFixed(0)}% of maximum speed, so almost no force is left. This is the end of Hill's curve: at top speed a muscle can move nothing but itself.`;
  } else if (fatigue < 0.5) {
    reading = `Fatigue has taken ${((1 - fatigue) * 100).toFixed(0)}% of the force. Fast fibres go first, which is why a sprint cannot be held and a walk can.`;
  } else if (region === 'descending limb') {
    reading = `On the descending limb: the filaments are being pulled apart, so active force falls while passive force climbs to take its place. The total can look steady while the muscle is doing less and less of the work.`;
  } else {
    reading = `${(force * 100).toFixed(0)}% of maximum force at ${(p.velocity * 100).toFixed(0)}% of maximum speed, producing ${power.toFixed(2)} units of power. Power is greatest at about ${(optimalVelocity * 100).toFixed(0)}% of top speed, not at either extreme.`;
  }

  return {
    force,
    activeForce,
    passiveForce,
    power,
    summation,
    fatigue,
    optimalVelocity,
    region,
    contraction,
    reading,
  };
}
