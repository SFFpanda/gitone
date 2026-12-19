/**
 * A whole-body patient whose systems are wired to each other.
 *
 * The stand-alone simulators each isolate one mechanism, which is the right
 * way to learn it. This model does the opposite: it is deliberately coupled,
 * so that bleeding lowers the blood pressure, the baroreflex answers by
 * raising the heart rate and squeezing the vessels, the squeezed vessels
 * starve the tissues of oxygen, the starved tissues make lactate, the lactate
 * drives the breathing, and the breathing changes the blood gas. Nothing in
 * here is scripted. The deterioration a student sees is the arithmetic.
 *
 * Everything is stepped forward in simulated seconds. Variables that a real
 * body changes slowly (volume, electrolytes, drug levels) are integrated;
 * variables a monitor reads instantly (blood pressure, saturation) are
 * derived fresh each step from the ones that were integrated.
 *
 * It is a teaching model. The constants are tuned to give textbook numbers
 * for textbook presentations, not to predict any individual patient.
 */

import {
  HUFNER,
  SOLUBILITY,
  alveolarPo2,
  p50 as p50Of,
  saturation,
  type OxygenParams,
} from '../models/oxygen';

// ---------------------------------------------------------------------------
// Constants, all named so the model can be read without a lookup table
// ---------------------------------------------------------------------------

/** Blood volume of a 70 kg adult, mL. */
export const NORMAL_BLOOD_VOLUME = 5000;
/**
 * Volume that fills the veins without stretching them, mL. Only what is left
 * over generates a filling pressure, which is why a litre of blood can be
 * lost before the pressure moves. Sympathetic tone lowers it.
 */
export const UNSTRESSED_VOLUME = 3650;
/** How much the veins stretch, mL per mmHg. */
export const VENOUS_COMPLIANCE = 270;
/** Stroke volume a maximally filled, normally contracting ventricle can manage, mL. */
export const SV_MAX = 110;
/** Filling pressure at which stroke volume is half of its maximum, mmHg. */
export const STARLING_K = 3.8;
/** Arterial compliance, mL per mmHg. Sets pulse pressure for a given stroke volume. */
export const ARTERIAL_COMPLIANCE = 1.6;
/** Resistance that gives a normal pressure at a normal output, mmHg per L/min. */
export const SVR_NOMINAL = 17.6;
/** Mean pressure the baroreflex defends, mmHg. */
export const MAP_SETPOINT = 93;
/** How hard the baroreflex pulls. Higher means a brisker response. */
export const BARO_GAIN = 3.2;
/** Time constant of the autonomic response, seconds. */
export const BARO_TAU = 6;
/** Anatomical dead space, mL. */
export const DEAD_SPACE = 150;
/** Oxygen consumption at rest, mL/min. */
export const VO2_REST = 250;
/** Carbon dioxide production at rest, mL/min. */
export const VCO2_REST = 200;
/** Normal plasma bicarbonate, mmol/L. */
export const NORMAL_BICARBONATE = 24;
/** Renal blood flow threshold below which urine stops, mmHg of mean pressure. */
export const RENAL_THRESHOLD = 60;
/** Plasma potassium of a replete patient at a normal pH, mmol/L. */
export const POTASSIUM_AT_REPLETION = 4.2;
/** Seconds for the body's carbon dioxide store to follow a change in breathing. */
export const CO2_STORE_TAU = 45;
/** Bicarbonate consumed buffering each mmol/L of lactate or ketone. */
export const BUFFER_COST = 1.6;
/** Glucose the liver releases with no insulin opposing it, mg/dL per minute. */
export const HEPATIC_OUTPUT = 1.25;
/** Ceiling on insulin-driven glucose uptake, mg/dL per minute. */
export const INSULIN_UPTAKE_MAX = 3.094;
/** Glucose at which insulin-driven uptake is half maximal, mg/dL. */
export const GLUCOSE_KM = 200;

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/**
 * Everything the body carries forward from one moment to the next.
 * Treatments change these; the monitor never shows them directly.
 */
export interface PatientVars {
  /** Circulating volume, mL. Normal 5000. */
  bloodVolume: number;
  /** Rate the patient is losing blood, mL/min. 0 unless something is torn. */
  bleedRate: number;
  /** Pacemaker rate before the autonomic nervous system gets a say, bpm. */
  hrIntrinsic: number;
  /** Strength of contraction, 1 = normal. Falls in cardiogenic shock and late sepsis. */
  contractility: number;
  /** Vessel tone the illness sets, 1 = normal. Sepsis drops it; it is not the reflex. */
  svrBase: number;
  /** Haemoglobin, g/dL. Normal 15. */
  hemoglobin: number;
  /** Fraction of inspired oxygen, 0.21 in room air. */
  fio2: number;
  /** Breaths a minute the patient is driven to take, before drugs and fatigue. */
  respDrive: number;
  /** Air moved per breath, mL. Normal 500. */
  tidalVolume: number;
  /** Narrowing of the airways, 1 = normal. 4 is a severe asthma attack. */
  airwayResistance: number;
  /** Blood that bypasses ventilated lung, 0–1. Normal 0.02. */
  shunt: number;
  /** Oxygen the tissues are asking for, mL/min. Rises with fever and work of breathing. */
  vo2: number;
  /** Blood glucose, mg/dL. */
  glucose: number;
  /** Ketone bodies, mmol/L. Normal under 0.6. */
  ketones: number;
  /** Lactate, mmol/L. Normal under 2. Rises when oxygen delivery fails. */
  lactate: number;
  /** Plasma potassium, mmol/L. Normal 3.5–5.0. */
  potassium: number;
  /**
   * Total body potassium, 1 = replete.
   *
   * Plasma potassium and body potassium are different things, and confusing
   * them is how people are harmed. A patient in ketoacidosis has been losing
   * potassium in their urine for two days while the acid pushes what is left
   * out of their cells, so the blood test reads high over an empty store.
   * Correct the acid and give insulin, and the plasma value falls to meet
   * the truth. Only replacement moves this number.
   */
  potassiumStore: number;
  /** Plasma bicarbonate, mmol/L. The metabolic side of the acid–base balance. */
  bicarbonate: number;
  /** Core temperature, °C. */
  temperature: number;
  /** How much insulin is acting, 1 = a normal fed response. */
  insulinEffect: number;
  /** Severity of the septic insult, 0–1. Drives vasodilation and fever. */
  sepsisSeverity: number;
  /** Opioid effect at the receptor, 0–1. Flattens the respiratory drive. */
  opioid: number;
  /** Total urine passed, mL. Used for the chart, not the physiology. */
  urineOutput: number;
  /**
   * Arterial CO₂ tension, mmHg. Carried as state rather than solved for,
   * because the body holds a large store of carbon dioxide that takes a
   * minute or two to shift. Solving it against the breathing it drives would
   * also be circular, and the loop is not stable.
   */
  paco2: number;
  /** Arterial O₂ tension, mmHg. Lagged only enough to break the same loop. */
  pao2: number;
  /** Insulin action the illness leaves behind, before any infusion. */
  insulinBase: number;

  // --- effect channels owned by the drugs. Rebuilt from the dose history on
  // every step, so a drug effect can never accumulate past its dose.
  /** Multiplies vessel tone. 1 = no vasopressor on board. */
  vasopressor: number;
  /** Multiplies contractility. 1 = nothing on board. */
  inotrope: number;
  /** Added to the intrinsic rate, bpm. 0 = nothing on board. */
  chronotrope: number;
  /** Added to plasma potassium by drugs that shift it across cell membranes. */
  potassiumShift: number;

  // --- lagged internals; the model owns these, treatments must not touch them
  /** Sympathetic outflow, 1 = resting. Moves towards its target with BARO_TAU. */
  sympathetic: number;
  /** Oxygen content of mixed venous blood, mL/dL. Closes the delivery loop. */
  venousO2Content: number;
}

/** Everything the bedside monitor and the chart can show. */
export interface Vitals {
  heartRate: number;
  systolic: number;
  diastolic: number;
  map: number;
  /** Central venous pressure, mmHg. The filling pressure. */
  cvp: number;
  strokeVolume: number;
  /** L/min */
  cardiacOutput: number;
  spo2: number;
  pao2: number;
  paco2: number;
  ph: number;
  respRate: number;
  temperature: number;
  glucose: number;
  lactate: number;
  ketones: number;
  potassium: number;
  bicarbonate: number;
  hemoglobin: number;
  /** mL of oxygen reaching the tissues each minute. Under ~400 is critical. */
  oxygenDelivery: number;
  /** mL/kg/hour, the number that actually matters at the bedside. */
  urineRate: number;
  /** Heart rate divided by systolic pressure. Over 0.9 is a shocked patient. */
  shockIndex: number;
  /** 3–15, from cerebral perfusion, glucose, acid and opioid. */
  consciousness: number;
  /** Sympathetic outflow, 1 = resting. Shown as "compensation" in the UI. */
  sympathetic: number;
}

/** A healthy 70 kg adult at rest. Every case starts from a copy of this. */
export function healthyAdult(): PatientVars {
  return {
    bloodVolume: NORMAL_BLOOD_VOLUME,
    bleedRate: 0,
    hrIntrinsic: 72,
    contractility: 1,
    svrBase: 1,
    hemoglobin: 15,
    fio2: 0.21,
    respDrive: 12,
    tidalVolume: 500,
    airwayResistance: 1,
    shunt: 0.02,
    vo2: VO2_REST,
    glucose: 92,
    ketones: 0.1,
    lactate: 1,
    potassium: 4.2,
    potassiumStore: 1,
    bicarbonate: NORMAL_BICARBONATE,
    temperature: 36.8,
    insulinEffect: 1,
    sepsisSeverity: 0,
    opioid: 0,
    urineOutput: 0,
    paco2: 40,
    pao2: 95,
    insulinBase: 1,
    vasopressor: 1,
    inotrope: 1,
    chronotrope: 0,
    potassiumShift: 0,
    sympathetic: 1,
    venousO2Content: 15,
  };
}

// ---------------------------------------------------------------------------
// Deriving the vitals
// ---------------------------------------------------------------------------

/** Filling pressure. Sympathetic tone squeezes the veins, which raises it. */
export function centralVenousPressure(v: PatientVars): number {
  // Squeezing the veins recruits blood from the splanchnic reservoir, but
  // only about 450 mL of it. Past that the reflex has nothing left to give,
  // which is why compensated shock turns into decompensated shock so sharply.
  const unstressed = UNSTRESSED_VOLUME - 500 * clamp(v.sympathetic - 1, 0, 0.9);
  // Severe obstruction traps air, so the chest never empties and the pressure
  // around the great veins stays high. That is what drops the blood pressure
  // in near-fatal asthma, and what pulsus paradoxus is.
  const airTrapping = 0.3 * Math.max(0, v.airwayResistance - 2);
  return clamp((v.bloodVolume - unstressed) / VENOUS_COMPLIANCE - airTrapping, -1, 25);
}

/**
 * Frank–Starling: a fuller ventricle ejects more, up to a ceiling.
 * Contractility scales the whole curve, which is exactly what adrenaline
 * and a failing myocardium do to it.
 */
export function strokeVolumeFrom(cvp: number, contractility: number): number {
  const filling = Math.max(0, cvp);
  const fraction = filling ** 2 / (STARLING_K ** 2 + filling ** 2);
  return SV_MAX * contractility * fraction;
}

/** Breathing rate actually achieved, after the chemoreflex, drugs and fatigue. */
export function respiratoryRate(v: PatientVars, ph: number, pao2: number): number {
  // Acid drives breathing hard. This is what makes Kussmaul respiration in
  // ketoacidosis fall out of the model rather than being written into it.
  const fromAcid = 42 * Math.max(0, 7.4 - ph);
  // Hypoxia only grips below about 60 mmHg, as the carotid body does.
  const fromHypoxia = pao2 < 60 ? 0.35 * (60 - pao2) : 0;
  const driven = v.respDrive + fromAcid + fromHypoxia;
  // Opioids flatten the response to CO2; the rate collapses towards apnoea.
  const afterOpioid = driven * (1 - 0.92 * v.opioid);
  return clamp(afterOpioid, 0, 60);
}

/** Alveolar ventilation a healthy chest can sustain, L/min. */
export const VENTILATION_CAPACITY = 30;

/**
 * Air reaching the alveoli, L/min. Dead space is wasted on every breath, and
 * a narrowed airway puts a ceiling on the whole effort however hard the
 * patient tries. That ceiling is why a tiring asthmatic, who was blowing off
 * carbon dioxide an hour ago, starts to retain it.
 */
export function alveolarVentilation(rate: number, tidalVolume: number, airwayResistance = 1): number {
  const driven = Math.max(0, (rate * (tidalVolume - DEAD_SPACE)) / 1000);
  return Math.min(driven, VENTILATION_CAPACITY / Math.max(0.2, airwayResistance));
}

/**
 * The oxygen tension that gives a particular blood oxygen content.
 *
 * Content rises with tension on both the bound and the dissolved term, so
 * the function is monotonic and a bisection is exact to the bit.
 */
export function po2ForContent(target: number, hemoglobin: number, shiftedP50: number): number {
  const contentAt = (po2: number) =>
    HUFNER * hemoglobin * (saturation(po2, shiftedP50) / 100) + SOLUBILITY * po2;
  let lo = 0;
  let hi = 700;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (contentAt(mid) < target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** The whole picture the monitor would show, worked out from the state. */
export function readVitals(v: PatientVars): Vitals {
  // --- acid-base. Carbon dioxide comes straight from the state, so there is
  // no loop to solve: ventilation moves the store, and the store sets the pH.
  const paco2 = v.paco2;
  const ph = clamp(6.1 + Math.log10(Math.max(1, v.bicarbonate) / (0.03 * paco2)), 6.6, 7.8);
  const rate = respiratoryRate(v, ph, v.pao2);

  const oxy: OxygenParams = {
    ph,
    pco2: paco2,
    temp: v.temperature,
    bpg: 5,
    hemoglobin: v.hemoglobin,
    fio2: v.fio2,
    barometric: 760,
    rq: 0.8,
    carboxy: 0,
  };

  const shiftedP50 = p50Of(oxy);
  const pAo2 = Math.max(0, alveolarPo2(oxy));

  // Shunt: some blood never meets a ventilated alveolus and arrives still
  // venous. Mixing the two streams by content, not by saturation, is the
  // reason a big shunt barely responds to oxygen.
  const capSat = saturation(pAo2, shiftedP50);
  const capContent = HUFNER * v.hemoglobin * (capSat / 100) + SOLUBILITY * pAo2;
  const mixed = v.shunt * v.venousO2Content + (1 - v.shunt) * capContent;
  // Turn that content back into a tension. It has to be solved rather than
  // rearranged: the dissolved fraction depends on the very tension we are
  // looking for, and at a high inspired oxygen it is large enough to matter.
  const pao2 = po2ForContent(mixed, v.hemoglobin, shiftedP50);
  const spo2 = clamp(saturation(pao2, shiftedP50), 0, 100);
  const arterialContent = HUFNER * v.hemoglobin * (spo2 / 100) + SOLUBILITY * pao2;

  // --- circulation
  const cvp = centralVenousPressure(v);
  // Acid and hypoxia poison the myocardium directly. Without this the model
  // would let a dying patient hold a normal pressure on reflex alone.
  const depression = clamp(1 - 1.6 * Math.max(0, 7.2 - ph) - 0.012 * Math.max(0, 80 - spo2), 0.3, 1);
  const contractility = v.contractility * v.inotrope * (0.8 + 0.2 * v.sympathetic) * depression;
  let strokeVolume = strokeVolumeFrom(cvp, contractility);

  // Septic vessels answer catecholamines poorly. That is the whole reason a
  // septic patient needs noradrenaline and a bled one does not.
  const reflexVasoconstriction = 1 + 0.25 * (v.sympathetic - 1) * (1 - 0.55 * v.sepsisSeverity);
  const svrFactor = v.svrBase * v.vasopressor * reflexVasoconstriction;
  const resistance = SVR_NOMINAL * svrFactor;

  // Rate and filling fight each other: a very fast heart has no time to fill.
  const heartRate = clamp((v.hrIntrinsic + v.chronotrope) * (0.55 + 0.45 * v.sympathetic), 20, 220);
  const fillingPenalty = heartRate > 150 ? clamp(1 - (heartRate - 150) / 150, 0.4, 1) : 1;
  strokeVolume *= fillingPenalty;

  const cardiacOutput = (heartRate * strokeVolume) / 1000;
  const map = clamp(cardiacOutput * resistance + cvp, 0, 220);
  const pulsePressure = clamp(strokeVolume / ARTERIAL_COMPLIANCE, 5, 120);
  const systolic = clamp(map + (2 / 3) * pulsePressure, 0, 260);
  const diastolic = clamp(map - (1 / 3) * pulsePressure, 0, 200);

  const oxygenDelivery = cardiacOutput * arterialContent * 10;

  // --- organs
  const urineRate = map <= RENAL_THRESHOLD ? 0 : clamp(((map - RENAL_THRESHOLD) / 33) * 1.0, 0, 2.5);

  // Consciousness is the first thing a nurse notices and the last thing a
  // number shows, so it gets its own scale built from the four usual causes.
  let consciousness = 15;
  if (map < 65) consciousness -= clamp((65 - map) / 5, 0, 8);
  if (v.glucose < 60) consciousness -= clamp((60 - v.glucose) / 5, 0, 8);
  if (ph < 7.2) consciousness -= clamp((7.2 - ph) * 30, 0, 6);
  consciousness -= 9 * v.opioid;
  if (spo2 < 85) consciousness -= clamp((85 - spo2) / 5, 0, 6);

  return {
    heartRate,
    systolic,
    diastolic,
    map,
    cvp,
    strokeVolume,
    cardiacOutput,
    spo2,
    pao2,
    paco2,
    ph,
    respRate: rate,
    temperature: v.temperature,
    glucose: v.glucose,
    lactate: v.lactate,
    ketones: v.ketones,
    potassium: v.potassium,
    bicarbonate: v.bicarbonate,
    hemoglobin: v.hemoglobin,
    oxygenDelivery,
    urineRate,
    shockIndex: systolic > 0 ? heartRate / systolic : 9.9,
    consciousness: clamp(consciousness, 3, 15),
    sympathetic: v.sympathetic,
  };
}

// ---------------------------------------------------------------------------
// Stepping time forward
// ---------------------------------------------------------------------------

/**
 * The longest step the loops in this model stay stable over, in seconds.
 *
 * The fastest feedback here is the baroreflex, which has a six-second time
 * constant. Stepping an explicit update anywhere near that constant makes
 * the reflex overshoot, correct, and overshoot further, until a patient who
 * should be stable oscillates themselves into an arrest. One second leaves
 * a comfortable margin.
 */
export const MAX_STEP = 1;

/**
 * Advance the body by `dt` simulated seconds.
 *
 * Long steps are divided internally, so a caller that wants to fast-forward
 * a case gets the same answer as one that runs it in real time. Returns a
 * new state; the input is not modified, so a case can be rewound for the
 * debrief by keeping the old ones.
 */
export function stepPatient(prev: PatientVars, dt: number): PatientVars {
  if (dt <= MAX_STEP) return stepOnce(prev, dt);
  const parts = Math.ceil(dt / MAX_STEP);
  const h = dt / parts;
  let v = prev;
  for (let i = 0; i < parts; i++) v = stepOnce(v, h);
  return v;
}

function stepOnce(prev: PatientVars, dt: number): PatientVars {
  const v: PatientVars = { ...prev };
  const vitals = readVitals(prev);
  const minutes = dt / 60;

  // --- baroreflex, the loop that makes the rest of it behave like a body
  const error = (MAP_SETPOINT - vitals.map) / MAP_SETPOINT;
  let target = 1 + BARO_GAIN * error;
  // The carotid body adds its own push when the blood is short of oxygen or
  // full of acid, which is why a septic patient is tachycardic before the
  // pressure has fallen at all.
  if (vitals.spo2 < 90) target += (90 - vitals.spo2) / 25;
  if (vitals.ph < 7.3) target += (7.3 - vitals.ph) * 4;
  target += 1.4 * v.sepsisSeverity;
  // Opioids and deep unconsciousness blunt the whole response.
  target *= 1 - 0.55 * v.opioid;
  target = clamp(target, 0.2, 3);
  v.sympathetic = prev.sympathetic + ((target - prev.sympathetic) * dt) / BARO_TAU;

  // --- volume
  v.bloodVolume = Math.max(500, prev.bloodVolume - prev.bleedRate * minutes);
  // Urine is a real loss, small but it adds up over a long case.
  const urineMl = (vitals.urineRate * 70 * minutes) / 60;
  v.bloodVolume -= urineMl * 0.3;
  v.urineOutput = prev.urineOutput + urineMl;
  // Septic capillaries leak plasma into the tissues.
  v.bloodVolume -= 12 * v.sepsisSeverity * minutes;

  // --- mixed venous oxygen, the other half of the delivery loop
  // Content taken out per dL = consumption divided by flow.
  const extraction = vitals.cardiacOutput > 0.2 ? v.vo2 / (vitals.cardiacOutput * 10) : 14;
  const arterialContent = HUFNER * v.hemoglobin * (vitals.spo2 / 100) + SOLUBILITY * vitals.pao2;
  const venousTarget = clamp(arterialContent - extraction, 0.5, 22);
  // Lagged by the circulation time, roughly 20 seconds.
  v.venousO2Content = prev.venousO2Content + ((venousTarget - prev.venousO2Content) * dt) / 20;

  // --- lactate: made when delivery cannot meet demand, cleared by the liver
  const critical = 400; // mL/min of oxygen delivery, below which tissues go anaerobic
  const debt = Math.max(0, critical - vitals.oxygenDelivery) / critical;
  const production = 7 * debt ** 1.5 + 2.6 * v.sepsisSeverity;
  const clearance = 0.55 * Math.max(0, prev.lactate - 0.8) * clamp(vitals.map / 70, 0.15, 1);
  v.lactate = clamp(prev.lactate + (production - clearance) * minutes, 0.3, 25);

  // --- bicarbonate is consumed buffering lactate and ketones, and is slowly remade
  const acidLoad = Math.max(0, v.lactate - 1) + Math.max(0, v.ketones - 0.5);
  const bicarbTarget = clamp(NORMAL_BICARBONATE - BUFFER_COST * acidLoad, 4, 32);
  v.bicarbonate = prev.bicarbonate + (bicarbTarget - prev.bicarbonate) * clamp(minutes / 8, 0, 1);

  // --- glucose and ketones, all in mg/dL per minute
  // Insulin both switches off the liver and switches on the muscle, which is
  // why its absence sends glucose up from two directions at once.
  const hepaticProduction = HEPATIC_OUTPUT * clamp(2 - v.insulinEffect, 0.15, 2);
  // The brain takes its share whatever the insulin is doing.
  const brainUptake = 0.6;
  // Insulin-driven uptake saturates, in insulin and in glucose, as the
  // transporters do. Without that the model would clear a huge glucose
  // impossibly fast the moment insulin was given.
  const insulinSaturated = v.insulinEffect / (1 + v.insulinEffect / 2);
  const tissueUptake =
    INSULIN_UPTAKE_MAX * insulinSaturated * (prev.glucose / (GLUCOSE_KM + prev.glucose));
  // Above the renal threshold the kidney spills glucose into the urine.
  const renalLoss = prev.glucose > 180 ? 0.005 * (prev.glucose - 180) : 0;
  v.glucose = clamp(
    prev.glucose + (hepaticProduction - brainUptake - tissueUptake - renalLoss) * minutes,
    15,
    900,
  );
  const ketoneTarget = clamp(8.5 * (1 - clamp(v.insulinEffect, 0, 1)), 0.1, 9);
  v.ketones = prev.ketones + (ketoneTarget - prev.ketones) * clamp(minutes / 25, 0, 1);

  // --- potassium. What the blood test reads is the body's store, plus
  // whatever has been pushed in or out of the cells. Acid pushes it out,
  // insulin pushes it back in. That second half is the trap in treating
  // ketoacidosis: correcting the acidosis uncovers the deficit underneath.
  const fromAcid = clamp((7.4 - vitals.ph) * 12, -2, 4);
  // Measured against what this patient's own insulin was doing, not against
  // a healthy person's. Starting an infusion in ketoacidosis moves about a
  // whole mmol/L, which is the size of the problem.
  const fromInsulin = -0.9 * clamp(v.insulinEffect - v.insulinBase, 0, 3);
  const kTarget = clamp(
    POTASSIUM_AT_REPLETION * v.potassiumStore + fromAcid + fromInsulin + v.potassiumShift,
    1.6,
    8.5,
  );
  v.potassium = prev.potassium + (kTarget - prev.potassium) * clamp(minutes / 12, 0, 1);

  // --- carbon dioxide. The body's store is large, so even total apnoea
  // takes a minute or two to drive the tension up. That lag is what gives a
  // student time to act, and it is why a single missed minute is survivable.
  const va = alveolarVentilation(vitals.respRate, v.tidalVolume, v.airwayResistance);
  const vco2 = VCO2_REST * (v.vo2 / VO2_REST);
  const co2Target = va > 0.05 ? clamp((0.863 * vco2) / va, 8, 150) : 150;
  v.paco2 = prev.paco2 + (co2Target - prev.paco2) * clamp(dt / CO2_STORE_TAU, 0, 1);
  // Oxygen has almost no store, so it follows within a breath or two.
  v.pao2 = prev.pao2 + (vitals.pao2 - prev.pao2) * clamp(dt / 8, 0, 1);

  // --- the breathing settles as the work of breathing does. Without this a
  // patient whose airways had been opened would keep hyperventilating and
  // blow themselves into an alkalosis.
  const driveTarget = 12 + 2.4 * Math.max(0, v.airwayResistance - 1);
  v.respDrive = prev.respDrive + (driveTarget - prev.respDrive) * clamp(minutes / 3, 0, 1);

  // --- temperature and the metabolic cost of being ill
  const tempTarget = 36.8 + 2.6 * v.sepsisSeverity;
  v.temperature = prev.temperature + (tempTarget - prev.temperature) * clamp(minutes / 20, 0, 1);
  v.vo2 = VO2_REST * (1 + 0.1 * Math.max(0, v.temperature - 37) + 0.08 * Math.max(0, v.airwayResistance - 1));

  // --- sepsis unopposed dilates the vessels and, late, weakens the heart
  v.svrBase = clamp(prev.svrBase + ((1 - 0.62 * v.sepsisSeverity - prev.svrBase) * minutes) / 4, 0.25, 2.5);
  if (v.sepsisSeverity > 0.6) {
    v.contractility = clamp(prev.contractility - 0.02 * minutes, 0.45, 2);
  }

  return v;
}

/**
 * Run the reflexes to their steady state without any clock passing.
 *
 * A case is written as a set of insults: lost this much blood, no insulin,
 * these vessels dilated. A real patient would have been compensating for
 * hours by the time the student arrives, so the first reading must already
 * show that compensation. Without this the monitor would open on a wild
 * transient and settle in the first ten seconds of play, which teaches the
 * wrong thing about how fast bodies move.
 */
export function equilibrate(v: PatientVars, minutes = 10): PatientVars {
  let s = { ...v };
  const steps = Math.round((minutes * 60) / 2);
  for (let i = 0; i < steps; i++) {
    const next = stepPatient(s, 2);
    // Only the reflexes are allowed to move. Everything else stays exactly
    // where the case author put it, so a case means what it says.
    s = {
      ...v,
      sympathetic: next.sympathetic,
      venousO2Content: next.venousO2Content,
      paco2: next.paco2,
      pao2: next.pao2,
      respDrive: next.respDrive,
    };
  }
  return s;
}

/** Why a case ended, when it ended badly. */
export type Collapse = 'cardiac arrest' | 'respiratory arrest' | null;

/** The two states from which this model has nothing useful left to say. */
export function collapseState(vitals: Vitals): Collapse {
  if (vitals.map < 25 || vitals.cardiacOutput < 1.2) return 'cardiac arrest';
  if (vitals.spo2 < 45 || vitals.respRate < 2) return 'respiratory arrest';
  return null;
}
