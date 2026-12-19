/**
 * What a student can do to the patient, and what it does to them.
 *
 * Each treatment is written as a change to the body's state, never as a
 * change to the monitor. Adrenaline does not "raise the blood pressure": it
 * raises contractility, rate and vessel tone, and the blood pressure follows
 * because the model says it must. That is the point of the exercise, and it
 * is also why the side effects come for free. Salbutamol opens the airways,
 * and because the same receptor drives the heart and the potassium pump, it
 * also speeds the pulse and drops the potassium. Nobody wrote that in.
 *
 * Doses are the usual adult emergency doses, rounded to what a student would
 * be asked to remember.
 */

import type { PatientVars } from './model';

export type TreatmentGroup = 'Fluids and blood' | 'Drugs' | 'Airway and oxygen' | 'Procedures';

export interface Treatment {
  id: string;
  label: string;
  /** The dose, as it would be written on a chart. */
  dose: string;
  group: TreatmentGroup;
  /** One line a student can read before committing. */
  detail: string;
  /** Minutes before the effect is at its peak. 0 is immediate. */
  onsetMin: number;
  /** Minutes for the effect on board to halve. Infinity for a permanent change. */
  halfLifeMin: number;
  /** Seconds before the same treatment can be given again. */
  cooldownSec: number;
  /** A one-off change made the moment it is given. */
  onGive?: (v: PatientVars) => void;
  /**
   * A continuing effect, applied every step while the drug is on board.
   * `level` is 1 right after a dose and decays with the half-life.
   */
  perStep?: (v: PatientVars, level: number, minutes: number) => void;
}

/** One dose that was given, and when. The whole drug history is a list of these. */
export interface Dose {
  id: string;
  /** Simulated seconds from the start of the case. */
  atSec: number;
}

const move = (current: number, target: number, rate: number) =>
  current + (target - current) * Math.min(1, rate);

export const TREATMENTS: Treatment[] = [
  // --- Fluids and blood ----------------------------------------------------
  {
    id: 'crystalloid-500',
    label: 'Crystalloid bolus',
    dose: '500 mL',
    group: 'Fluids and blood',
    detail: 'Fills the tank fast. Most of it leaves the circulation within the hour, and it carries no oxygen.',
    onsetMin: 0,
    halfLifeMin: 45,
    cooldownSec: 20,
    onGive: (v) => {
      const before = v.bloodVolume;
      v.bloodVolume += 500;
      // Salt water dilutes the red cells that were already there, which is
      // why filling a bleeding patient with fluid alone makes them paler.
      v.hemoglobin = Math.max(3, (v.hemoglobin * before) / v.bloodVolume);
    },
    perStep: (v, level, minutes) => {
      // Crystalloid seeps out into the tissues; only about a quarter stays.
      v.bloodVolume -= 7 * level * minutes;
    },
  },
  {
    id: 'blood-2units',
    label: 'Packed red cells',
    dose: '2 units',
    group: 'Fluids and blood',
    detail: 'Volume that also carries oxygen. The right answer when the problem is lost blood.',
    onsetMin: 2,
    halfLifeMin: Infinity,
    cooldownSec: 60,
    onGive: (v) => {
      v.bloodVolume += 560;
      v.hemoglobin = Math.min(18, v.hemoglobin + 1.9);
    },
  },

  // --- Airway and oxygen ---------------------------------------------------
  {
    id: 'oxygen-nasal',
    label: 'Nasal cannula',
    dose: '2 L/min',
    group: 'Airway and oxygen',
    detail: 'Lifts inspired oxygen a little. Enough for mild hypoxia, useless against a large shunt.',
    onsetMin: 0.5,
    halfLifeMin: Infinity,
    cooldownSec: 5,
    onGive: (v) => {
      v.fio2 = Math.max(v.fio2, 0.28);
    },
  },
  {
    id: 'oxygen-mask',
    label: 'Non-rebreather mask',
    dose: '15 L/min',
    group: 'Airway and oxygen',
    detail: 'The most oxygen you can give without taking over the breathing.',
    onsetMin: 0.5,
    halfLifeMin: Infinity,
    cooldownSec: 5,
    onGive: (v) => {
      v.fio2 = Math.max(v.fio2, 0.85);
    },
  },
  {
    id: 'intubate',
    label: 'Intubate and ventilate',
    dose: 'FiO₂ 1.0, 14/min',
    group: 'Airway and oxygen',
    detail: 'Takes the breathing away from the patient. Fixes a failing drive; does nothing for a blocked airway below the tube.',
    onsetMin: 1,
    halfLifeMin: Infinity,
    cooldownSec: 120,
    onGive: (v) => {
      v.fio2 = 1;
      v.tidalVolume = 520;
      v.respDrive = 14;
      // A ventilator breathes for a patient the opioid has silenced.
      v.opioid = Math.min(v.opioid, 0.2);
    },
  },

  // --- Drugs ---------------------------------------------------------------
  {
    id: 'adrenaline',
    label: 'Adrenaline',
    dose: '1 mg IV',
    group: 'Drugs',
    detail: 'Faster, harder, tighter, all at once. Buys minutes, and costs oxygen the heart may not have.',
    onsetMin: 0.3,
    halfLifeMin: 3,
    cooldownSec: 30,
    perStep: (v, level) => {
      v.chronotrope += 55 * level;
      v.inotrope *= 1 + 0.75 * level;
      v.vasopressor *= 1 + 0.4 * level;
      v.vo2 += 35 * level;
    },
  },
  {
    id: 'noradrenaline',
    label: 'Noradrenaline',
    dose: '0.1 µg/kg/min',
    group: 'Drugs',
    detail: 'Squeezes the vessels and little else. The answer to a blood pressure lost to dilation, not to an empty tank.',
    onsetMin: 1,
    // An infusion, not a bolus: it holds its level while it runs. Giving it
    // again is turning the rate up, which is how it is actually titrated.
    halfLifeMin: 45,
    cooldownSec: 30,
    perStep: (v, level) => {
      // Alpha-predominant: it tightens the vessels and leaves the rate alone,
      // which is exactly why it is the pressor of choice in a septic patient
      // who is already tachycardic.
      v.vasopressor *= 1 + 0.9 * level;
    },
  },
  {
    id: 'insulin-infusion',
    label: 'Insulin infusion',
    dose: '0.1 units/kg/h',
    group: 'Drugs',
    detail: 'Switches off ketone production and lets glucose into cells. It takes potassium in with it.',
    onsetMin: 3,
    // A running infusion, so it holds rather than wearing off.
    halfLifeMin: 150,
    cooldownSec: 60,
    perStep: (v, level) => {
      v.insulinEffect = move(v.insulinEffect, v.insulinBase + 1.15 * level, 0.08);
    },
  },
  {
    id: 'dextrose-50',
    label: 'Dextrose 50%',
    dose: '50 mL IV',
    group: 'Drugs',
    detail: 'Pulls a low glucose straight back up. Given on top of a high one, it makes the problem worse.',
    onsetMin: 0.5,
    halfLifeMin: Infinity,
    cooldownSec: 30,
    onGive: (v) => {
      v.glucose = Math.min(900, v.glucose + 95);
    },
  },
  {
    id: 'potassium',
    label: 'Potassium chloride',
    dose: '20 mmol over 1 h',
    group: 'Drugs',
    detail: 'Refills the body store, which is what is actually empty. Dangerous if the plasma level is already high.',
    onsetMin: 4,
    halfLifeMin: 90,
    cooldownSec: 90,
    perStep: (v, level, minutes) => {
      // Replacement fills the store. The blood test follows, slowly, as the
      // body redistributes it. Giving it does not move the plasma value by
      // itself, which is exactly the point students find surprising.
      v.potassiumStore = Math.min(1.25, v.potassiumStore + 0.004 * level * minutes);
    },
  },
  {
    id: 'naloxone',
    label: 'Naloxone',
    dose: '400 µg IV',
    group: 'Drugs',
    detail: 'Lifts the opioid off the receptor. Shorter-acting than what it is reversing, so the patient can sink again.',
    onsetMin: 0.5,
    halfLifeMin: 22,
    cooldownSec: 30,
    perStep: (v, level) => {
      // Competitive displacement: the stronger the naloxone on board, the
      // less of the opioid effect is left.
      v.opioid = Math.max(0, v.opioid * (1 - 0.55 * level));
    },
  },
  {
    id: 'salbutamol',
    label: 'Salbutamol nebuliser',
    dose: '5 mg',
    group: 'Drugs',
    detail: 'Opens the airways. The same receptor speeds the heart and pushes potassium into cells, so both follow.',
    onsetMin: 2,
    halfLifeMin: 25,
    cooldownSec: 45,
    perStep: (v, level, minutes) => {
      v.airwayResistance = Math.max(1, v.airwayResistance - 0.9 * level * minutes);
      v.chronotrope += 30 * level;
      // The same beta-2 receptor runs the cell's potassium pump, so every
      // nebuliser pushes a little more potassium out of the blood.
      v.potassiumShift -= 0.5 * level;
    },
  },
  {
    id: 'hydrocortisone',
    label: 'Hydrocortisone',
    dose: '100 mg IV',
    group: 'Drugs',
    detail: 'Calms the inflammation behind the attack. Hours to work, so it is given early and judged late.',
    onsetMin: 25,
    halfLifeMin: Infinity,
    cooldownSec: 120,
    perStep: (v, level, minutes) => {
      v.airwayResistance = Math.max(1, v.airwayResistance - 0.12 * level * minutes);
    },
  },
  {
    id: 'antibiotics',
    label: 'Broad-spectrum antibiotics',
    dose: '1 dose IV',
    group: 'Drugs',
    detail: 'The only treatment here that addresses why the patient is septic. Every hour of delay costs survival.',
    onsetMin: 10,
    halfLifeMin: Infinity,
    cooldownSec: 300,
    perStep: (v, level, minutes) => {
      v.sepsisSeverity = Math.max(0, v.sepsisSeverity - 0.012 * level * minutes);
    },
  },
  {
    id: 'metoprolol',
    label: 'Metoprolol',
    dose: '5 mg IV',
    group: 'Drugs',
    detail: 'Slows and weakens the heart. Correct for a heart racing without cause, lethal for one racing to compensate.',
    onsetMin: 2,
    halfLifeMin: 50,
    cooldownSec: 60,
    perStep: (v, level) => {
      v.chronotrope -= 26 * level;
      v.inotrope *= Math.max(0.3, 1 - 0.3 * level);
    },
  },
  {
    id: 'furosemide',
    label: 'Furosemide',
    dose: '40 mg IV',
    group: 'Drugs',
    detail: 'Empties the tank through the kidneys. The wrong move in anyone who is already dry.',
    onsetMin: 4,
    halfLifeMin: 45,
    cooldownSec: 60,
    perStep: (v, level, minutes) => {
      v.bloodVolume -= 38 * level * minutes;
      // A loop diuretic empties the potassium store along with the tank.
      v.potassiumStore = Math.max(0.4, v.potassiumStore - 0.004 * level * minutes);
    },
  },

  // --- Procedures ----------------------------------------------------------
  {
    id: 'stop-bleeding',
    label: 'Control the bleeding',
    dose: 'Pressure, tourniquet, theatre',
    group: 'Procedures',
    detail: 'Turns off the tap. No amount of fluid substitutes for this.',
    onsetMin: 0,
    halfLifeMin: Infinity,
    cooldownSec: 10,
    onGive: (v) => {
      v.bleedRate = 0;
    },
  },
  {
    id: 'tranexamic',
    label: 'Tranexamic acid',
    dose: '1 g IV',
    group: 'Procedures',
    detail: 'Helps the clot hold. Slows the loss; it does not stop it.',
    onsetMin: 3,
    halfLifeMin: Infinity,
    cooldownSec: 120,
    onGive: (v) => {
      v.bleedRate *= 0.6;
    },
  },
];

export const treatmentById = new Map(TREATMENTS.map((t) => [t.id, t]));

/**
 * How much of one dose is working, `ageSec` seconds after it was given.
 *
 * Rising while it is absorbed, falling as it is cleared. Keeping the whole
 * dose list and recomputing from it means a level can never drift out of
 * step with the history, and the debrief can replay exactly what was on
 * board at any moment of the case.
 */
export function doseLevel(t: Treatment, ageSec: number): number {
  if (ageSec < 0) return 0;
  const minutes = ageSec / 60;
  const absorbed = t.onsetMin <= 0 ? 1 : 1 - Math.exp(-minutes / (t.onsetMin / 2));
  const remaining = t.halfLifeMin === Infinity ? 1 : 0.5 ** (minutes / t.halfLifeMin);
  return absorbed * remaining;
}

/** Everything on board right now, summed over the doses given, by treatment id. */
export function levelsAt(doses: Dose[], nowSec: number): Record<string, number> {
  const levels: Record<string, number> = {};
  for (const d of doses) {
    const t = treatmentById.get(d.id);
    if (!t) continue;
    // Doses stack, but three boluses are not three times one.
    levels[d.id] = Math.min(2.5, (levels[d.id] ?? 0) + doseLevel(t, nowSec - d.atSec));
  }
  return levels;
}

/**
 * Apply everything on board for one step. The patient variables are changed
 * in place, which is safe because the caller has already copied them.
 */
export function applyTreatments(v: PatientVars, doses: Dose[], nowSec: number, dt: number) {
  const minutes = dt / 60;
  // The effect channels are rebuilt from nothing every step. A drug that has
  // washed out leaves no trace, and two doses of the same thing cannot
  // ratchet a value upwards for the rest of the case.
  v.vasopressor = 1;
  v.inotrope = 1;
  v.chronotrope = 0;
  v.potassiumShift = 0;
  const levels = levelsAt(doses, nowSec);
  for (const [id, level] of Object.entries(levels)) {
    if (level < 0.002) continue;
    treatmentById.get(id)?.perStep?.(v, level, minutes);
  }
}

/** Seconds until a treatment can be given again, 0 if it is ready. */
export function cooldownLeft(t: Treatment, doses: Dose[], nowSec: number): number {
  let last = -Infinity;
  for (const d of doses) if (d.id === t.id && d.atSec > last) last = d.atSec;
  if (last === -Infinity) return 0;
  return Math.max(0, t.cooldownSec - (nowSec - last));
}
