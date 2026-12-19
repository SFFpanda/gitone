/**
 * One run of one case: the clock, the orders, the labs and the score.
 *
 * The session is a plain value. Every step returns a new one, so the UI can
 * render it, the debrief can walk back through it, and none of it depends on
 * React. The same reducer could run on a server to mark an assignment.
 */

import { collapseState, readVitals, stepPatient, type Collapse, type PatientVars, type Vitals } from './model';
import { applyTreatments, treatmentById, type Dose } from './treatments';
import type { ClinicalCase, Hazard, Objective } from './cases';

/** One line in the running record of what happened. */
export interface LogEntry {
  atSec: number;
  kind: 'treatment' | 'lab' | 'event' | 'alarm';
  text: string;
}

/** A blood test, which takes time to come back, as they do. */
export interface LabPanel {
  id: string;
  label: string;
  /** Simulated minutes before the result is available. */
  turnaroundMin: number;
  /** Which values the panel reports. */
  fields: (keyof Vitals)[];
}

export const LAB_PANELS: LabPanel[] = [
  {
    id: 'abg',
    label: 'Arterial blood gas',
    turnaroundMin: 2,
    fields: ['ph', 'paco2', 'pao2', 'bicarbonate', 'lactate'],
  },
  {
    id: 'electrolytes',
    label: 'Electrolytes',
    turnaroundMin: 6,
    fields: ['potassium', 'bicarbonate'],
  },
  {
    id: 'glucose-ketones',
    label: 'Glucose and ketones',
    turnaroundMin: 1,
    fields: ['glucose', 'ketones'],
  },
  {
    id: 'fbc',
    label: 'Full blood count',
    turnaroundMin: 8,
    fields: ['hemoglobin'],
  },
];

export const labById = new Map(LAB_PANELS.map((l) => [l.id, l]));

/** A test that has been sent, with the values frozen at the moment of the draw. */
export interface LabResult {
  panelId: string;
  drawnAtSec: number;
  readyAtSec: number;
  values: Partial<Record<keyof Vitals, number>>;
}

/** A sample of the vitals, kept for the trend charts and the debrief. */
export interface Sample {
  t: number;
  heartRate: number;
  map: number;
  systolic: number;
  diastolic: number;
  spo2: number;
  respRate: number;
  ph: number;
  lactate: number;
  glucose: number;
  potassium: number;
  temperature: number;
}

export interface Session {
  caseId: string;
  /** Simulated seconds since the student arrived. */
  elapsed: number;
  vars: PatientVars;
  vitals: Vitals;
  doses: Dose[];
  labs: LabResult[];
  log: LogEntry[];
  history: Sample[];
  /** Seconds each hold-type objective has been satisfied for. */
  holds: Record<string, number>;
  /** Hazards that have been triggered, by id. */
  hazardsHit: string[];
  /** Objectives already met, with the time they were met. */
  objectivesMet: Record<string, number>;
  /** Set once the case is over, by the clock or by the patient. */
  outcome: 'running' | 'completed' | Collapse;
}

const SAMPLE_EVERY_SEC = 5;
/**
 * A state hazard cannot fire in the first moments of a case. The patient
 * arrives mid-crisis, and marking a student down for a number that was
 * already abnormal before they could reach the trolley teaches nothing.
 */
const HAZARD_GRACE_SEC = 90;

export function startSession(c: ClinicalCase): Session {
  const vars = c.start();
  const vitals = readVitals(vars);
  return {
    caseId: c.id,
    elapsed: 0,
    vars,
    vitals,
    doses: [],
    labs: [],
    log: [{ atSec: 0, kind: 'event', text: 'Handover received. The clock is running.' }],
    history: [sample(0, vitals)],
    holds: {},
    hazardsHit: [],
    objectivesMet: {},
    outcome: 'running',
  };
}

function sample(t: number, v: Vitals): Sample {
  return {
    t,
    heartRate: v.heartRate,
    map: v.map,
    systolic: v.systolic,
    diastolic: v.diastolic,
    spo2: v.spo2,
    respRate: v.respRate,
    ph: v.ph,
    lactate: v.lactate,
    glucose: v.glucose,
    potassium: v.potassium,
    temperature: v.temperature,
  };
}

/** Whether an objective of the "do this" kind has been satisfied. */
function treatmentObjectiveMet(o: Objective, s: Session): boolean {
  if (!o.treatment) return false;
  const limit = o.byMinute === undefined ? Infinity : o.byMinute * 60;
  return s.doses.some((d) => d.id === o.treatment && d.atSec <= limit);
}

/**
 * Advance the case by `dt` simulated seconds.
 *
 * Order matters and follows the body: the illness does what it is doing, the
 * drugs do what they are doing, then the physiology is integrated over the
 * result, and only then is the monitor read.
 */
export function stepSession(s: Session, c: ClinicalCase, dt: number): Session {
  if (s.outcome !== 'running') return s;

  const vars: PatientVars = { ...s.vars };
  c.driver?.(vars, s.elapsed, dt);
  applyTreatments(vars, s.doses, s.elapsed, dt);

  const stepped = stepPatient(vars, dt);
  const elapsed = s.elapsed + dt;
  const vitals = readVitals(stepped);

  // --- labs that have come back
  const log = s.log.slice();
  for (const r of s.labs) {
    if (r.readyAtSec > s.elapsed && r.readyAtSec <= elapsed) {
      const panel = labById.get(r.panelId);
      log.push({
        atSec: elapsed,
        kind: 'lab',
        text: `${panel?.label ?? r.panelId} back: ${describeLab(r)}`,
      });
    }
  }

  // --- objectives of the "hold this state" kind
  const holds = { ...s.holds };
  const objectivesMet = { ...s.objectivesMet };
  for (const o of c.objectives) {
    if (objectivesMet[o.id] !== undefined) continue;
    if (o.hold) {
      holds[o.id] = o.hold.test(vitals) ? (holds[o.id] ?? 0) + dt : 0;
      if (holds[o.id] >= o.hold.forSeconds) {
        objectivesMet[o.id] = elapsed;
        log.push({ atSec: elapsed, kind: 'event', text: `Target reached: ${o.label}` });
      }
    } else if (treatmentObjectiveMet(o, s)) {
      objectivesMet[o.id] = elapsed;
    }
  }

  // --- hazards reached by state
  const hazardsHit = s.hazardsHit.slice();
  for (const h of c.hazards) {
    if (h.state && elapsed > HAZARD_GRACE_SEC && !hazardsHit.includes(h.id) && h.state(vitals)) {
      hazardsHit.push(h.id);
      log.push({ atSec: elapsed, kind: 'alarm', text: h.label });
    }
  }

  // --- trend history
  const history = s.history.slice();
  if (elapsed - (history[history.length - 1]?.t ?? -99) >= SAMPLE_EVERY_SEC) {
    history.push(sample(elapsed, vitals));
  }

  const collapse = collapseState(vitals);
  let outcome: Session['outcome'] = 'running';
  if (collapse) {
    outcome = collapse;
    log.push({ atSec: elapsed, kind: 'alarm', text: `The patient has had a ${collapse}.` });
  } else if (elapsed >= c.durationMin * 60) {
    outcome = 'completed';
    log.push({ atSec: elapsed, kind: 'event', text: 'Time is up. Handing over.' });
  }

  return { ...s, elapsed, vars: stepped, vitals, log, holds, hazardsHit, objectivesMet, history, outcome };
}

/** Record a treatment and apply whatever it does the instant it is given. */
export function orderTreatment(s: Session, c: ClinicalCase, id: string): Session {
  const t = treatmentById.get(id);
  if (!t || s.outcome !== 'running') return s;

  const vars = { ...s.vars };
  t.onGive?.(vars);

  const doses = [...s.doses, { id, atSec: s.elapsed }];
  const log = [...s.log, { atSec: s.elapsed, kind: 'treatment' as const, text: `${t.label} — ${t.dose}` }];

  // A hazard tied to a treatment fires the moment it is ordered.
  const hazardsHit = s.hazardsHit.slice();
  for (const h of c.hazards) {
    if (h.treatment === id && !hazardsHit.includes(h.id)) {
      hazardsHit.push(h.id);
      log.push({ atSec: s.elapsed, kind: 'alarm', text: h.label });
    }
  }

  // So does an objective, so the student sees credit land as they act.
  const objectivesMet = { ...s.objectivesMet };
  for (const o of c.objectives) {
    if (o.treatment === id && objectivesMet[o.id] === undefined) {
      const limit = o.byMinute === undefined ? Infinity : o.byMinute * 60;
      if (s.elapsed <= limit) objectivesMet[o.id] = s.elapsed;
    }
  }

  return { ...s, vars, doses, log, hazardsHit, objectivesMet, vitals: readVitals(vars) };
}

/** Send a blood test. The values are frozen now and revealed later. */
export function orderLab(s: Session, panelId: string): Session {
  const panel = labById.get(panelId);
  if (!panel || s.outcome !== 'running') return s;

  const values: Partial<Record<keyof Vitals, number>> = {};
  for (const f of panel.fields) values[f] = s.vitals[f] as number;

  const result: LabResult = {
    panelId,
    drawnAtSec: s.elapsed,
    readyAtSec: s.elapsed + panel.turnaroundMin * 60,
    values,
  };
  return {
    ...s,
    labs: [...s.labs, result],
    log: [...s.log, { atSec: s.elapsed, kind: 'lab', text: `${panel.label} sent` }],
  };
}

const LAB_FORMAT: Partial<Record<keyof Vitals, { label: string; unit: string; dp: number }>> = {
  ph: { label: 'pH', unit: '', dp: 2 },
  paco2: { label: 'PaCO₂', unit: ' mmHg', dp: 0 },
  pao2: { label: 'PaO₂', unit: ' mmHg', dp: 0 },
  bicarbonate: { label: 'HCO₃', unit: ' mmol/L', dp: 1 },
  lactate: { label: 'Lactate', unit: ' mmol/L', dp: 1 },
  potassium: { label: 'K⁺', unit: ' mmol/L', dp: 1 },
  glucose: { label: 'Glucose', unit: ' mg/dL', dp: 0 },
  ketones: { label: 'Ketones', unit: ' mmol/L', dp: 1 },
  hemoglobin: { label: 'Hb', unit: ' g/dL', dp: 1 },
};

export function describeLab(r: LabResult): string {
  return Object.entries(r.values)
    .map(([k, value]) => {
      const f = LAB_FORMAT[k as keyof Vitals];
      return f ? `${f.label} ${(value as number).toFixed(f.dp)}${f.unit}` : `${k} ${value}`;
    })
    .join(' · ');
}

// ---------------------------------------------------------------------------
// Debrief
// ---------------------------------------------------------------------------

export interface ScoreLine {
  label: string;
  rationale: string;
  points: number;
  met: boolean;
  atSec?: number;
  severity?: Objective['severity'];
}

export interface Debrief {
  score: number;
  maxScore: number;
  grade: 'Excellent' | 'Safe' | 'Needs work' | 'Unsafe';
  objectives: ScoreLine[];
  hazards: ScoreLine[];
  /** The headline: what actually happened to the patient. */
  verdict: string;
}

export function debrief(s: Session, c: ClinicalCase): Debrief {
  const objectives: ScoreLine[] = c.objectives.map((o) => ({
    label: o.label,
    rationale: o.rationale,
    points: o.points,
    met: s.objectivesMet[o.id] !== undefined,
    atSec: s.objectivesMet[o.id],
    severity: o.severity,
  }));

  const hazards: ScoreLine[] = c.hazards
    .filter((h: Hazard) => s.hazardsHit.includes(h.id))
    .map((h) => ({ label: h.label, rationale: h.rationale, points: -h.penalty, met: true }));

  const maxScore = c.objectives.reduce((a, o) => a + o.points, 0);
  const earned = objectives.filter((o) => o.met).reduce((a, o) => a + o.points, 0);
  const lost = hazards.reduce((a, h) => a - h.points, 0);
  const raw = earned - lost;
  const score = Math.max(0, Math.min(maxScore, raw));
  const percent = maxScore > 0 ? (score / maxScore) * 100 : 0;

  let grade: Debrief['grade'];
  if (s.outcome === 'cardiac arrest' || s.outcome === 'respiratory arrest') grade = 'Unsafe';
  else if (percent >= 85) grade = 'Excellent';
  else if (percent >= 65) grade = 'Safe';
  else if (percent >= 40) grade = 'Needs work';
  else grade = 'Unsafe';

  let verdict: string;
  if (s.outcome === 'cardiac arrest') {
    verdict = 'The patient arrested. Whatever else was done, the circulation was not supported in time.';
  } else if (s.outcome === 'respiratory arrest') {
    verdict = 'The patient stopped breathing. The ventilation was never restored.';
  } else if (grade === 'Excellent') {
    verdict = 'The patient was stabilised and the cause was treated, in the right order.';
  } else if (grade === 'Safe') {
    verdict = 'The patient came through it. Some of the right things were late, or missed.';
  } else {
    verdict = 'The patient survived the shift, but the management would not stand up to review.';
  }

  return { score, maxScore, grade, objectives, hazards, verdict };
}
