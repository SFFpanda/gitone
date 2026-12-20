/**
 * Flow through a tube, and what the body does with that fact.
 *
 * Poiseuille's law is the one equation in circulatory physiology that a
 * student can derive, check and then never forget, because its consequence
 * is so lopsided: flow goes as the fourth power of the radius. Halving a
 * vessel's radius does not halve the flow, it cuts it to a sixteenth. Every
 * drug that works on blood vessels, and every disease that narrows one,
 * lives inside that exponent.
 *
 * Everything here is worked in SI internally and presented in the units a
 * clinician would use. The law assumes steady laminar flow of a Newtonian
 * fluid through a rigid straight tube, which blood in arteries is not; the
 * Reynolds number and the haematocrit term are here to show where the
 * assumption starts to fail.
 */

export interface FlowParams {
  /** Internal radius of the vessel, mm. */
  radius: number;
  /** Length of the segment, cm. */
  length: number;
  /** Pressure difference driving the flow across that segment, mmHg. */
  pressureDrop: number;
  /** Packed cell volume, %. Sets the viscosity. */
  hematocrit: number;
  /** How many identical vessels the flow is shared between, in parallel. */
  parallelVessels: number;
  /** How many identical segments the flow passes through, in series. */
  seriesSegments: number;
}

export interface FlowResult {
  /** The sweep: radius in mm against flow in mL/min, for the chart. */
  radius: number[];
  flow: number[];
}

export interface FlowSummary {
  /** mL/min */
  flow: number;
  /** Mean velocity, cm/s. */
  velocity: number;
  /** Resistance of the whole arrangement, in peripheral resistance units (mmHg·min/mL). */
  resistance: number;
  /** Blood viscosity at this haematocrit, in centipoise. */
  viscosity: number;
  /** Reynolds number. Above about 2000 the flow stops being laminar. */
  reynolds: number;
  /** True once Poiseuille's law no longer describes what is happening. */
  turbulent: boolean;
  /** Flow if the radius were normal, for comparison. */
  flowAtReferenceRadius: number;
  /** How many times the flow changes for a 1% change in radius, at this radius. */
  sensitivity: number;
}

/** Pascals in one mmHg. */
export const PA_PER_MMHG = 133.322;
/** Density of blood, kg/m³. */
export const BLOOD_DENSITY = 1060;
/** Viscosity of plasma with no cells in it, centipoise. */
export const PLASMA_VISCOSITY = 1.2;
/** The radius the comparison line uses, mm. */
export const REFERENCE_RADIUS = 1.5;
/** Reynolds number above which flow is no longer reliably laminar. */
export const TURBULENT_THRESHOLD = 2000;

/**
 * Blood viscosity rises steeply with the cell count, because the cells get
 * in each other's way. This is why polycythaemia is a thrombotic disease and
 * why severe anaemia gives a hyperdynamic circulation.
 */
export function viscosityOf(hematocrit: number): number {
  return PLASMA_VISCOSITY * Math.exp(0.0265 * Math.max(0, hematocrit));
}

/** Flow in mL/min through one tube, from the parameters in clinical units. */
export function poiseuilleFlow(p: FlowParams, radiusMm = p.radius): number {
  const r = Math.max(1e-6, radiusMm) / 1000; // mm -> m
  const l = Math.max(1e-6, p.length) / 100; // cm -> m
  const dp = p.pressureDrop * PA_PER_MMHG; // mmHg -> Pa
  const eta = viscosityOf(p.hematocrit) / 1000; // cP -> Pa·s

  // Segments in series share the pressure drop; vessels in parallel share
  // the flow, so the total is the single-tube flow scaled by both counts.
  const perSegmentDrop = dp / Math.max(1, p.seriesSegments);
  const oneTube = (Math.PI * perSegmentDrop * r ** 4) / (8 * eta * l);
  return oneTube * Math.max(1, p.parallelVessels) * 1e6 * 60; // m³/s -> mL/min
}

export function summarize(p: FlowParams): FlowSummary {
  const flow = poiseuilleFlow(p);
  const viscosity = viscosityOf(p.hematocrit);

  // Velocity in the individual tube, not the summed flow.
  const r = Math.max(1e-6, p.radius) / 1000;
  const area = Math.PI * r ** 2;
  const perTube = flow / Math.max(1, p.parallelVessels) / 1e6 / 60; // mL/min -> m³/s
  const velocity = (perTube / area) * 100; // m/s -> cm/s

  const reynolds = (BLOOD_DENSITY * (perTube / area) * 2 * r) / (viscosity / 1000);

  // The exponent itself: d(lnQ)/d(ln r) is 4 for a rigid tube, so a 1%
  // narrowing costs about 4% of the flow.
  const sensitivity = 4;

  return {
    flow,
    velocity,
    resistance: p.pressureDrop / Math.max(1e-9, flow),
    viscosity,
    reynolds,
    turbulent: reynolds > TURBULENT_THRESHOLD,
    flowAtReferenceRadius: poiseuilleFlow(p, REFERENCE_RADIUS),
    sensitivity,
  };
}

/** Flow against radius, for the chart that shows the fourth power. */
export function simulateFlow(p: FlowParams, maxRadius = 3, points = 180): FlowResult {
  const radius: number[] = [];
  const flow: number[] = [];
  for (let i = 0; i <= points; i++) {
    const r = (i / points) * maxRadius;
    radius.push(r);
    flow.push(poiseuilleFlow(p, r));
  }
  return { radius, flow };
}
