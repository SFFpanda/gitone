/**
 * The five clinical cases.
 *
 * A case is a starting body, a story, a set of things that keep happening to
 * the patient while the clock runs, and a rubric. Nothing in a case scripts
 * the patient's course. The deterioration comes from the model; the case only
 * says what is wrong at the start and what, if anything, keeps making it
 * worse. Treat the cause and the course changes, because the arithmetic
 * changes, not because a flag was flipped.
 */

import { equilibrate, healthyAdult, type PatientVars, type Vitals } from './model';

export type Severity = 'critical' | 'urgent' | 'important';

/** Something the student should achieve, checked against the whole run. */
export interface Objective {
  id: string;
  label: string;
  /** Why it matters, shown in the debrief whether or not it was met. */
  rationale: string;
  points: number;
  severity: Severity;
  /** Met by doing this, within this many simulated minutes of the start. */
  byMinute?: number;
  treatment?: string;
  /** Or met by getting the patient to a state and holding it. */
  hold?: { test: (vitals: Vitals) => boolean; forSeconds: number };
}

/** Something that should not be done, or a state that should not be reached. */
export interface Hazard {
  id: string;
  label: string;
  rationale: string;
  penalty: number;
  /** Triggered by giving this treatment at all. */
  treatment?: string;
  /** Or by the patient reaching this state. */
  state?: (vitals: Vitals) => boolean;
}

export interface ClinicalCase {
  id: string;
  title: string;
  /** Who the patient is, in one line. */
  patient: string;
  /** What the student is told on arrival. */
  handover: string;
  /** What is actually going on, revealed in the debrief. */
  diagnosis: string;
  /** Minutes of simulated time the case runs for. */
  durationMin: number;
  difficulty: 1 | 2 | 3;
  /** The body at the moment the student arrives. */
  start: () => PatientVars;
  /**
   * Applied every step. This is where an untreated illness gets worse: more
   * blood lost, more opioid absorbed, a deeper septic insult.
   */
  driver?: (v: PatientVars, elapsedSec: number, dt: number) => void;
  objectives: Objective[];
  hazards: Hazard[];
  /** Read in the debrief, after the student has seen their score. */
  teaching: string[];
}

const start = (edit: (v: PatientVars) => void) => (): PatientVars => {
  const v = healthyAdult();
  edit(v);
  return equilibrate(v);
};

export const CASES: ClinicalCase[] = [
  // -------------------------------------------------------------------------
  {
    id: 'haemorrhage',
    title: 'Haemorrhagic shock',
    patient: 'Man, 24, motorcycle against a barrier, 20 minutes ago',
    handover:
      'Open femoral fracture with heavy bleeding at the scene. Pressure dressing applied, still soaking through. Awake and talking, but pale and cold.',
    diagnosis:
      'Class II haemorrhage on arrival, still losing about 80 mL a minute. He is compensating: the pulse and the vessel tone are holding his pressure up, and they will keep holding it up until they cannot.',
    durationMin: 20,
    difficulty: 1,
    start: start((v) => {
      v.bloodVolume = 4250;
      v.bleedRate = 80;
      v.hemoglobin = 12.4;
      v.hrIntrinsic = 80;
    }),
    objectives: [
      {
        id: 'stop-bleed',
        label: 'Control the bleeding within 8 minutes',
        rationale:
          'Everything else is a holding measure. A patient who is still bleeding cannot be filled faster than they empty.',
        points: 35,
        severity: 'critical',
        treatment: 'stop-bleeding',
        byMinute: 8,
      },
      {
        id: 'give-blood',
        label: 'Transfuse red cells',
        rationale:
          'He has lost blood, not salt water. Crystalloid restores the pressure while diluting the oxygen-carrying capacity that was the problem.',
        points: 25,
        severity: 'critical',
        treatment: 'blood-2units',
      },
      {
        id: 'tranexamic',
        label: 'Give tranexamic acid',
        rationale: 'Given within the first hour of major trauma it measurably lowers death from bleeding.',
        points: 10,
        severity: 'important',
        treatment: 'tranexamic',
      },
      {
        id: 'perfused',
        label: 'Hold a mean pressure above 65 mmHg for 3 minutes',
        rationale: 'Below roughly 65 mmHg the kidneys stop making urine and the tissues start making lactate.',
        points: 30,
        severity: 'critical',
        hold: { test: (x) => x.map > 65, forSeconds: 180 },
      },
    ],
    hazards: [
      {
        id: 'beta-blocked',
        label: 'Beta blocker given to a bleeding patient',
        rationale:
          'That fast pulse is the only thing holding his pressure up. Taking it away removes the compensation and not the cause.',
        penalty: 30,
        treatment: 'metoprolol',
      },
      {
        id: 'diuretic',
        label: 'Diuretic given to a hypovolaemic patient',
        rationale: 'He is empty. Emptying him further has no upside at all.',
        penalty: 25,
        treatment: 'furosemide',
      },
      {
        id: 'profound-shock',
        label: 'Allowed to reach profound shock',
        rationale: 'A mean pressure under 45 mmHg means the brain and kidneys are being damaged while you decide.',
        penalty: 20,
        state: (x) => x.map < 45,
      },
    ],
    teaching: [
      'A young patient compensates so well that the blood pressure is the last thing to fall. Watch the pulse, the pulse pressure and the urine instead.',
      'The shock index, heart rate over systolic pressure, crosses 0.9 long before the systolic does anything alarming.',
      'Crystalloid raises the pressure and lowers the haemoglobin. It buys time; it does not treat blood loss.',
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'dka',
    title: 'Diabetic ketoacidosis',
    patient: 'Woman, 19, type 1 diabetes, insulin pump failed two days ago',
    handover:
      'Vomiting since yesterday, breathing deeply, drowsy but rousable. Her breath smells of acetone. Capillary glucose reads HI.',
    diagnosis:
      'Ketoacidosis with severe dehydration. Her deep breathing is not lung disease, it is her blowing off carbon dioxide to buy back the pH her ketones have taken. Her potassium looks normal because the acid has pushed it out of her cells; her total body store is badly depleted.',
    durationMin: 45,
    difficulty: 2,
    start: start((v) => {
      v.glucose = 480;
      v.ketones = 6.4;
      v.bicarbonate = 10;
      v.insulinEffect = 0.05;
      v.insulinBase = 0.05;
      v.bloodVolume = 3780;
      v.potassium = 5.3;
      // Two days of osmotic diuresis have emptied her potassium store. The
      // blood test does not show it yet, because the acidosis is hiding it.
      v.potassiumStore = 0.72;
      v.hrIntrinsic = 80;
      v.temperature = 36.4;
    }),
    objectives: [
      {
        id: 'fluids-first',
        label: 'Give fluid within 5 minutes',
        rationale:
          'She is litres down. Fluid comes before insulin: it lowers the glucose on its own and protects her circulation from the shift insulin is about to cause.',
        points: 30,
        severity: 'critical',
        treatment: 'crystalloid-500',
        byMinute: 5,
      },
      {
        id: 'insulin',
        label: 'Start an insulin infusion',
        rationale: 'Only insulin switches off ketone production. Fluid alone will lower the glucose and leave her acidotic.',
        points: 25,
        severity: 'critical',
        treatment: 'insulin-infusion',
      },
      {
        id: 'potassium',
        label: 'Replace potassium',
        rationale:
          'Insulin drives potassium into cells. Starting insulin without replacing it is the classic way to turn a survivable illness into an arrhythmia.',
        points: 25,
        severity: 'critical',
        treatment: 'potassium',
      },
      {
        id: 'ph-recovering',
        label: 'Bring the pH above 7.25',
        rationale: 'The acid is the thing that kills. Glucose coming down while the pH does not means the ketones are still being made.',
        points: 20,
        severity: 'urgent',
        hold: { test: (x) => x.ph > 7.25, forSeconds: 120 },
      },
    ],
    hazards: [
      {
        id: 'hypokalaemia',
        label: 'Potassium allowed below 3.0 mmol/L',
        rationale: 'This is the complication that actually kills people in treated ketoacidosis, and it is entirely preventable.',
        penalty: 30,
        state: (x) => x.potassium < 3.0,
      },
      {
        id: 'hypoglycaemia',
        label: 'Glucose allowed below 70 mg/dL',
        rationale: 'Insulin without dextrose once the glucose is falling turns one emergency into another.',
        penalty: 20,
        state: (x) => x.glucose < 70,
      },
      {
        id: 'dextrose-early',
        label: 'Dextrose given while the glucose was still high',
        rationale: 'Reach for it when the glucose falls towards normal, not before.',
        penalty: 15,
        treatment: 'dextrose-50',
      },
    ],
    teaching: [
      'Kussmaul breathing is a compensation, not a complication. Sedating it or taking over the ventilation without matching her minute volume would drop her pH off a cliff.',
      'The glucose always comes down before the acid does. Treat the ketones, not the number on the meter.',
      'A normal potassium in ketoacidosis means a low total body potassium. Watch what happens to it in this case once the insulin is running.',
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'sepsis',
    title: 'Septic shock',
    patient: 'Man, 71, three days of cough and fever, found confused at home',
    handover:
      'Hot, flushed, breathing fast. Blood pressure was 82/41 at the door and has not responded to the fluid the ambulance crew gave.',
    diagnosis:
      'Septic shock from pneumonia. His vessels have lost their tone and his capillaries are leaking, so he is both dilated and dry. His cardiac output is high, not low, which is why his hands are warm while his lactate climbs.',
    durationMin: 40,
    difficulty: 3,
    start: start((v) => {
      v.sepsisSeverity = 0.85;
      v.svrBase = 0.34;
      v.bloodVolume = 4350;
      v.lactate = 4.2;
      v.bicarbonate = 18;
      v.temperature = 38.9;
      v.hrIntrinsic = 88;
      v.shunt = 0.13;
      v.hemoglobin = 11.8;
    }),
    objectives: [
      {
        id: 'antibiotics',
        label: 'Give antibiotics within 10 minutes',
        rationale:
          'Everything else supports him while the antibiotics treat him. Each hour of delay in septic shock costs measurable survival.',
        points: 35,
        severity: 'critical',
        treatment: 'antibiotics',
        byMinute: 10,
      },
      {
        id: 'fluids',
        label: 'Give fluid',
        rationale: 'Leaking capillaries and dilated veins leave him underfilled even though he has not lost a drop of blood.',
        points: 20,
        severity: 'critical',
        treatment: 'crystalloid-500',
      },
      {
        id: 'vasopressor',
        label: 'Start noradrenaline',
        rationale:
          'The problem is tone, not volume. Once he is filled, more fluid only causes oedema; what he needs is something to squeeze the vessels.',
        points: 25,
        severity: 'urgent',
        treatment: 'noradrenaline',
      },
      {
        id: 'map-target',
        label: 'Hold a mean pressure above 65 mmHg for 4 minutes',
        rationale: 'This is the number the sepsis guidelines are built around, because it is where organ perfusion holds.',
        points: 20,
        severity: 'critical',
        hold: { test: (x) => x.map > 65, forSeconds: 240 },
      },
    ],
    hazards: [
      {
        id: 'lactate-rising',
        label: 'Lactate allowed above 8 mmol/L',
        rationale: 'Lactate is the tissues telling you the oxygen is not arriving, whatever the blood pressure says.',
        penalty: 25,
        state: (x) => x.lactate > 8,
      },
      {
        id: 'beta-blocked',
        label: 'Beta blocker given in septic shock',
        rationale: 'The tachycardia is maintaining his cardiac output. Blunting it in an undertreated patient removes his last compensation.',
        penalty: 25,
        treatment: 'metoprolol',
      },
      {
        id: 'no-oxygen',
        label: 'Saturation allowed below 90%',
        rationale: 'He has a pneumonia and a shunt. Oxygen is free and he needs it.',
        penalty: 15,
        state: (x) => x.spo2 < 90,
      },
    ],
    teaching: [
      'Septic shock is warm shock: a high cardiac output through vessels that will not hold their tone. Noradrenaline treats the tone; fluid alone cannot.',
      'Watch the lactate rather than the blood pressure. It falls last and tells the truth.',
      'Antibiotics are the only treatment on the panel that changes why he is ill. Everything else holds him still while they work.',
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'asthma',
    title: 'Acute severe asthma',
    patient: 'Woman, 28, asthmatic, three days of worsening wheeze',
    handover:
      'Cannot complete a sentence. Using her neck muscles to breathe. Took her blue inhaler eight times before the ambulance came.',
    diagnosis:
      'Acute severe asthma heading for exhaustion. She started by blowing her carbon dioxide down; by the time you see her, her airways are too tight for her to move enough air, and the carbon dioxide is coming back up. A rising carbon dioxide in asthma is not reassurance, it is the alarm.',
    durationMin: 25,
    difficulty: 2,
    start: start((v) => {
      v.airwayResistance = 6.2;
      v.shunt = 0.14;
      v.hrIntrinsic = 112;
      v.respDrive = 26;
      v.tidalVolume = 420;
    }),
    driver: (v, _elapsed, dt) => {
      // Untreated, the airways keep tightening as she tires and the mucus
      // plugging worsens. Salbutamol pulls harder the other way.
      v.airwayResistance = Math.min(11, v.airwayResistance + 0.016 * (dt / 60));
    },
    objectives: [
      {
        id: 'oxygen',
        label: 'Give high-flow oxygen within 3 minutes',
        rationale: 'The quickest thing on the panel, and the one that buys time for everything else.',
        points: 20,
        severity: 'critical',
        treatment: 'oxygen-mask',
        byMinute: 3,
      },
      {
        id: 'salbutamol',
        label: 'Give nebulised salbutamol',
        rationale: 'The only treatment here that opens the airway within minutes.',
        points: 30,
        severity: 'critical',
        treatment: 'salbutamol',
      },
      {
        id: 'steroid',
        label: 'Give hydrocortisone',
        rationale:
          'It will not help in the next ten minutes, which is exactly why it has to be given in the first ten. The inflammation behind the attack takes hours to settle.',
        points: 20,
        severity: 'important',
        treatment: 'hydrocortisone',
      },
      {
        id: 'sats-recovered',
        label: 'Hold the saturation above 94% for 3 minutes',
        rationale: 'The target once the airway is opening. Reaching it on oxygen alone is not the same as treating the asthma.',
        points: 30,
        severity: 'urgent',
        hold: { test: (x) => x.spo2 > 94, forSeconds: 180 },
      },
    ],
    hazards: [
      {
        id: 'exhaustion',
        label: 'Carbon dioxide allowed above 60 mmHg',
        rationale: 'A tiring asthmatic retains carbon dioxide. This is the point at which the conversation turns to intubation.',
        penalty: 25,
        state: (x) => x.paco2 > 60,
      },
      {
        id: 'beta-blocked',
        label: 'Beta blocker given to an asthmatic',
        rationale: 'It closes the very receptor the salbutamol is trying to open. This is a contraindication, not a judgement call.',
        penalty: 35,
        treatment: 'metoprolol',
      },
      {
        id: 'hypokalaemia',
        label: 'Potassium allowed below 3.0 mmol/L',
        rationale: 'Repeated salbutamol pushes potassium into cells. After the sixth nebuliser it is worth a blood gas.',
        penalty: 15,
        state: (x) => x.potassium < 3.0,
      },
    ],
    teaching: [
      'A silent chest and a normal carbon dioxide are both late signs. Neither is good news.',
      'Salbutamol is a beta agonist, so the tachycardia and the falling potassium are the drug working, not the disease worsening.',
      'Intubating an asthmatic is dangerous: the obstruction is below the tube and the trapped air can stop the circulation. It is the last resort here, not the first.',
    ],
  },

  // -------------------------------------------------------------------------
  {
    id: 'opioid',
    title: 'Opioid overdose',
    patient: 'Man, 31, found unresponsive in a public toilet',
    handover:
      'Pinpoint pupils, barely breathing, cold to touch. A used syringe beside him. Nobody knows what or how much.',
    diagnosis:
      'Opioid toxicity. He is not shocked and his heart is fine; he is simply not breathing enough. Everything abnormal on the monitor follows from that one fact, and reversing it fixes all of them at once.',
    durationMin: 18,
    difficulty: 1,
    start: start((v) => {
      v.opioid = 0.66;
      v.hrIntrinsic = 64;
      v.temperature = 35.6;
    }),
    driver: (v, _elapsed, dt) => {
      // Still absorbing from the injection site. Untreated he gets quieter.
      v.opioid = Math.min(0.98, v.opioid + 0.0055 * (dt / 60));
    },
    objectives: [
      {
        id: 'oxygen',
        label: 'Give oxygen within 2 minutes',
        rationale: 'The fastest thing you can do for a hypoxic patient while you work out why.',
        points: 20,
        severity: 'critical',
        treatment: 'oxygen-mask',
        byMinute: 2,
      },
      {
        id: 'naloxone',
        label: 'Give naloxone within 5 minutes',
        rationale: 'The antidote. Nothing else on the panel addresses the cause, and the cause is entirely reversible.',
        points: 45,
        severity: 'critical',
        treatment: 'naloxone',
        byMinute: 5,
      },
      {
        id: 'breathing',
        label: 'Hold the respiratory rate above 10 for 3 minutes',
        rationale: 'The one number that says the antidote is working. Watch it rather than the saturation, which oxygen can flatter.',
        points: 35,
        severity: 'critical',
        hold: { test: (x) => x.respRate > 10, forSeconds: 180 },
      },
    ],
    hazards: [
      {
        id: 'severe-hypoxia',
        label: 'Saturation allowed below 80%',
        rationale: 'Minutes at this level are what turn a reversible overdose into a brain injury.',
        penalty: 30,
        state: (x) => x.spo2 < 80,
      },
      {
        id: 'co2-narcosis',
        label: 'Carbon dioxide allowed above 80 mmHg',
        rationale: 'Oxygen alone will keep the saturation up while the carbon dioxide climbs underneath it. Saturation is not ventilation.',
        penalty: 20,
        state: (x) => x.paco2 > 80,
      },
      {
        id: 'adrenaline',
        label: 'Adrenaline given to a patient with a normal blood pressure',
        rationale: 'His circulation was never the problem. This adds risk and treats nothing.',
        penalty: 15,
        treatment: 'adrenaline',
      },
    ],
    teaching: [
      'This case is the cleanest demonstration in the set that one broken thing can move every number on the monitor.',
      'Oxygen fixes the saturation and hides the ventilation. The respiratory rate and the carbon dioxide are what tell you whether he is breathing.',
      'Naloxone is shorter-acting than most of what it reverses. A patient who wakes up is not a patient who can go home.',
    ],
  },
];

export const caseById = new Map(CASES.map((c) => [c.id, c]));
