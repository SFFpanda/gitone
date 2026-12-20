/**
 * The nephron as a chain of compartments.
 *
 * A kidney does not decide how much urine to make. It filters a great deal
 * of plasma and then takes almost all of it back, and the urine is only
 * what is left over after each segment has had its turn. That is why the
 * interesting quantity is never "how much is excreted" but "what did each
 * segment do to the fluid passing through it", and why this model follows
 * the fluid down the tubule rather than computing an answer in one step.
 *
 * Two things are tracked separately all the way down: the salt, which the
 * tubule can pump, and the osmotically active solute it cannot — filtered
 * glucose above the transport maximum, or mannitol. Keeping them apart is
 * what makes osmotic diuresis come out of the model instead of having to
 * be written into it.
 */

export interface NephronParams {
  /** Glomerular filtration rate, mL/min. Normal 125. */
  gfr: number;
  /** Plasma osmolality, mOsm/kg. Normal 290. */
  plasmaOsm: number;
  /** Antidiuretic hormone, 0–1. 0 is diabetes insipidus, 1 is maximum thirst response. */
  adh: number;
  /** Aldosterone, 0–1. Drives the last of the sodium reabsorption. */
  aldosterone: number;
  /** Osmolality at the tip of the medulla when the loop is working, mOsm/kg. Normal 1200. */
  medullaryOsm: number;
  /** Remaining thick ascending limb function, 0–1. Loop diuretics lower it. */
  loopFunction: number;
  /** Remaining distal tubule function, 0–1. Thiazides lower it. */
  distalFunction: number;
  /** Proximal reabsorption, 0–1 as a fraction. Normal 0.67. */
  proximalFunction: number;
  /** Plasma glucose, mg/dL. Above the transport maximum it spills into the urine. */
  plasmaGlucose: number;
}

export interface Segment {
  name: string;
  /** Distance along the nephron, 0 at the glomerulus to 1 at the end of the collecting duct. */
  position: number;
  /** Fluid remaining, L/day. */
  volume: number;
  /** Osmolality of the tubular fluid, mOsm/kg. */
  osmolality: number;
  /** Osmolality of the interstitium alongside this segment, mOsm/kg. */
  interstitium: number;
  /** Fraction of the filtered water still in the tubule. */
  fractionRemaining: number;
  what: string;
}

export interface NephronSummary {
  /** Volume filtered per day, L. */
  filtered: number;
  /** Urine made per day, L. */
  urineVolume: number;
  urineOsmolality: number;
  /** Osmoles excreted per day. Normal 600–900. */
  soluteExcreted: number;
  /** Fraction of filtered water that ends up as urine. Normal about 0.7%. */
  fractionalExcretion: number;
  /** Free water cleared, L/day. Negative means water is being retained. */
  freeWaterClearance: number;
  /** Glucose lost in the urine, g/day. */
  glucoseLost: number;
  /** Osmolality reached at the tip of the medulla, after any washout. */
  effectiveMedullaryOsm: number;
  concentrating: 'concentrating' | 'dilute' | 'isosmotic';
  reading: string;
  notes: string[];
}

/** Litres filtered per day per mL/min of GFR. */
export const L_PER_DAY_PER_GFR = 1.44;
/** The most dilute the thick ascending limb can make the fluid, mOsm/kg. */
export const TAL_FLOOR = 100;
/** The most dilute the distal tubule can make it, mOsm/kg. */
export const DISTAL_FLOOR = 50;
/** Glucose transport maximum, mg/min. Above this, glucose spills. */
export const GLUCOSE_TM = 250;
/** Fraction of the salt arriving at the collecting duct that aldosterone can reclaim. */
export const CD_SALT_REABSORPTION = 0.3;
/** How much of the salt the distal tubule removes when working normally. */
export const DCT_STRENGTH = 0.5;
/** How strongly a fast tubular flow washes the medullary gradient away. */
export const WASHOUT_STRENGTH = 1.5;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Glucose spilling past the proximal tubule, in mOsm/day. */
export function spilledGlucose(p: NephronParams): { osmPerDay: number; gramsPerDay: number } {
  const loadPerMin = (p.gfr * p.plasmaGlucose) / 100; // mg/min
  const excess = Math.max(0, loadPerMin - GLUCOSE_TM);
  const gramsPerDay = (excess * 1440) / 1000;
  // Glucose is 180 g/mol, so grams per day divided by 180 gives moles, and
  // a thousand times that is milliosmoles.
  const osmPerDay = (gramsPerDay / 180) * 1000;
  return { osmPerDay, gramsPerDay };
}

/**
 * Walk the fluid down the tubule. Each entry is the state of the fluid as
 * it leaves that segment.
 */
export function simulateNephron(p: NephronParams): Segment[] {
  const filtered = p.gfr * L_PER_DAY_PER_GFR;
  const plasma = p.plasmaOsm;

  const glucose = spilledGlucose(p);

  // The medullary gradient is built by the loop, so a loop that is not
  // working does not merely fail to use the gradient — it fails to make
  // one. That coupling is most of why loop diuretics are so powerful.
  //
  // A fast flow washes the gradient away as well, because the countercurrent
  // multiplier needs time to work. This is why an osmotic diuresis blunts
  // the kidney's concentrating power on top of everything else it does.
  const referenceFlow = filtered * (1 - 0.67);
  const actualFlow = (filtered * plasma * (1 - clamp(p.proximalFunction, 0, 0.95)) + glucose.osmPerDay) / plasma;
  const washout = 1 / (1 + WASHOUT_STRENGTH * Math.max(0, actualFlow / Math.max(1e-6, referenceFlow) - 1));
  const medulla = plasma + (p.medullaryOsm - plasma) * p.loopFunction * washout;

  const out: Segment[] = [];
  const push = (name: string, position: number, volume: number, salt: number, osmotic: number, interstitium: number, what: string) =>
    out.push({
      name,
      position,
      volume,
      osmolality: volume > 1e-9 ? (salt + osmotic) / volume : 0,
      interstitium,
      fractionRemaining: volume / filtered,
      what,
    });

  // --- Bowman's capsule: plasma minus its proteins
  let salt = filtered * plasma;
  let osmotic = 0;
  let volume = filtered;
  push('Glomerulus', 0, volume, salt, osmotic, plasma, 'Plasma is filtered, proteins and cells left behind.');

  // --- Proximal tubule: bulk reabsorption, water following salt exactly, so
  // the fluid leaving is still the same strength as plasma.
  salt *= 1 - clamp(p.proximalFunction, 0, 0.95);
  osmotic += glucose.osmPerDay;
  volume = (salt + osmotic) / plasma;
  push('Proximal tubule', 0.25, volume, salt, osmotic, plasma, 'Two thirds taken back, salt and water together, so the strength does not change.');

  // --- Descending limb: water leaves, salt cannot. The fluid comes into
  // balance with whatever the medulla has managed to build.
  volume = (salt + osmotic) / medulla;
  push('Loop, descending', 0.45, volume, salt, osmotic, medulla, 'Water alone leaves, so the fluid is concentrated to match the medulla.');

  // --- Thick ascending limb: salt is pumped out and water cannot follow,
  // so this is the only part of the nephron that makes fluid weaker.
  const floorSalt = TAL_FLOOR * volume - osmotic;
  salt = salt - p.loopFunction * (salt - Math.max(0, floorSalt));
  salt = Math.max(0, salt);
  push('Loop, ascending', 0.6, volume, salt, osmotic, medulla, 'Salt is pumped out and water cannot follow. The fluid leaves weaker than plasma.');

  // --- Distal tubule: more salt removed, still no water.
  const distalFloorSalt = DISTAL_FLOOR * volume - osmotic;
  salt = salt - DCT_STRENGTH * p.distalFunction * (salt - Math.max(0, distalFloorSalt));
  salt = Math.max(0, salt);
  push('Distal tubule', 0.75, volume, salt, osmotic, plasma, 'A last round of salt removal, under aldosterone. Still watertight.');

  // --- Collecting duct: aldosterone takes the last of the salt, then ADH
  // decides how much water comes back. This is the only segment the body
  // can adjust minute to minute, and it is what sets the urine.
  salt *= 1 - CD_SALT_REABSORPTION * clamp(p.aldosterone, 0, 1);
  const dilute = (salt + osmotic) / volume;
  const target = dilute + clamp(p.adh, 0, 1) * (medulla - dilute);
  const finalOsm = Math.max(dilute, target);
  volume = (salt + osmotic) / Math.max(1, finalOsm);
  push('Collecting duct', 1, volume, salt, osmotic, medulla, 'ADH opens water channels and the fluid equilibrates with the medulla. What is left is urine.');

  return out;
}

export function summarize(p: NephronParams): NephronSummary {
  const path = simulateNephron(p);
  const filtered = path[0].volume;
  const urine = path[path.length - 1];
  const glucose = spilledGlucose(p);
  // The last segment's interstitium is the gradient the loop actually
  // managed to build, washout included.
  const effectiveMedullaryOsm = path[path.length - 1].interstitium;

  const soluteExcreted = urine.volume * urine.osmolality;

  // Free water clearance: of the urine passed, how much was pure water
  // over and above what was needed to carry the solute at plasma strength.
  const osmolarClearance = soluteExcreted / p.plasmaOsm;
  const freeWaterClearance = urine.volume - osmolarClearance;

  const concentrating: NephronSummary['concentrating'] =
    urine.osmolality > p.plasmaOsm + 30 ? 'concentrating' : urine.osmolality < p.plasmaOsm - 30 ? 'dilute' : 'isosmotic';

  const notes: string[] = [];
  if (p.adh < 0.15) {
    notes.push(
      'With almost no ADH the collecting duct is watertight, so everything delivered to it is passed. That is diabetes insipidus, and the patient drinks to keep up.',
    );
  }
  if (p.loopFunction < 0.75) {
    notes.push(
      `The loop is working at ${(p.loopFunction * 100).toFixed(0)}%, so the medulla only reaches ${effectiveMedullaryOsm.toFixed(0)} mOsm/kg. The kidney cannot concentrate past the gradient it has built, whatever the ADH.`,
    );
  }
  if (glucose.gramsPerDay > 1) {
    notes.push(
      `${glucose.gramsPerDay.toFixed(0)} g of glucose a day is spilling past the proximal tubule. It holds water in the tubule all the way down, which is why the urine stays near plasma strength however much ADH is present.`,
    );
  }
  if (p.gfr < 60) {
    notes.push(
      `A GFR of ${p.gfr.toFixed(0)} is modelled here as one nephron filtering slowly. A real kidney loses filtration by losing nephrons, and the survivors each carry a larger solute load, so a patient with chronic kidney disease passes a normal volume of urine stuck near plasma strength rather than the small volume shown here.`,
    );
  }
  if (p.distalFunction < 0.6) {
    notes.push('The distal tubule is blocked, as by a thiazide. A milder diuresis than a loop diuretic, because the loop has already done most of the work.');
  }
  if (p.aldosterone < 0.2) {
    notes.push('Without aldosterone the last of the sodium is not reclaimed, so salt is lost along with the water.');
  }

  let reading: string;
  if (urine.volume > 8) {
    reading = `${urine.volume.toFixed(1)} L of urine a day at ${urine.osmolality.toFixed(0)} mOsm/kg. This is a serious diuresis — the patient cannot drink this fast indefinitely.`;
  } else if (urine.volume > 2.5) {
    reading = `${urine.volume.toFixed(1)} L a day at ${urine.osmolality.toFixed(0)} mOsm/kg: a clear diuresis, well above the usual 1 to 2 litres.`;
  } else if (urine.volume < 0.5) {
    reading = `Only ${(urine.volume * 1000).toFixed(0)} mL a day at ${urine.osmolality.toFixed(0)} mOsm/kg. The kidney is holding on to every drop of water it can.`;
  } else {
    reading = `${urine.volume.toFixed(1)} L a day at ${urine.osmolality.toFixed(0)} mOsm/kg, which is an ordinary day's urine.`;
  }

  return {
    filtered,
    urineVolume: urine.volume,
    urineOsmolality: urine.osmolality,
    soluteExcreted,
    fractionalExcretion: urine.volume / filtered,
    freeWaterClearance,
    glucoseLost: glucose.gramsPerDay,
    effectiveMedullaryOsm,
    concentrating,
    reading,
    notes,
  };
}
