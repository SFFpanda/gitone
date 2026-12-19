import { describe, expect, it } from 'vitest';
import {
  centralVenousPressure,
  MAX_STEP,
  equilibrate,
  healthyAdult,
  po2ForContent,
  readVitals,
  stepPatient,
  strokeVolumeFrom,
  type PatientVars,
} from './model';
import { CASES, caseById } from './cases';
import { applyTreatments, cooldownLeft, doseLevel, levelsAt, treatmentById } from './treatments';
import { debrief, labById, orderLab, orderTreatment, startSession, stepSession } from './session';

/** Run a body forward, with no treatment, for a number of simulated minutes. */
function run(v: PatientVars, minutes: number, dt = 2): PatientVars {
  let s = v;
  for (let i = 0; i < (minutes * 60) / dt; i++) s = stepPatient(s, dt);
  return s;
}

describe('a healthy adult', () => {
  const v = run(healthyAdult(), 15);
  const x = readVitals(v);

  it('sits inside the textbook ranges on every reading', () => {
    expect(x.heartRate).toBeGreaterThan(60);
    expect(x.heartRate).toBeLessThan(85);
    expect(x.systolic).toBeGreaterThan(110);
    expect(x.systolic).toBeLessThan(130);
    expect(x.diastolic).toBeGreaterThan(70);
    expect(x.diastolic).toBeLessThan(85);
    expect(x.map).toBeGreaterThan(85);
    expect(x.map).toBeLessThan(100);
    expect(x.cardiacOutput).toBeGreaterThan(4.5);
    expect(x.cardiacOutput).toBeLessThan(5.5);
    expect(x.cvp).toBeGreaterThan(2);
    expect(x.cvp).toBeLessThan(8);
  });

  it('has a normal blood gas', () => {
    expect(x.ph).toBeGreaterThan(7.35);
    expect(x.ph).toBeLessThan(7.45);
    expect(x.paco2).toBeGreaterThan(35);
    expect(x.paco2).toBeLessThan(45);
    expect(x.pao2).toBeGreaterThan(80);
    expect(x.spo2).toBeGreaterThan(95);
    expect(x.bicarbonate).toBeCloseTo(24, 0);
  });

  it('has normal metabolic numbers', () => {
    expect(x.glucose).toBeGreaterThan(70);
    expect(x.glucose).toBeLessThan(110);
    expect(x.lactate).toBeLessThan(2);
    expect(x.potassium).toBeGreaterThan(3.5);
    expect(x.potassium).toBeLessThan(5);
  });

  it('stays where it is, because nothing is wrong with it', () => {
    const later = readVitals(run(v, 60));
    expect(later.map).toBeCloseTo(x.map, 0);
    expect(later.glucose).toBeCloseTo(x.glucose, 0);
    expect(later.ph).toBeCloseTo(x.ph, 2);
  });
});

describe('the mechanisms, one at a time', () => {
  it('Frank-Starling: a fuller ventricle ejects more, and then stops gaining', () => {
    const low = strokeVolumeFrom(2, 1);
    const normal = strokeVolumeFrom(5, 1);
    const high = strokeVolumeFrom(12, 1);
    const veryHigh = strokeVolumeFrom(20, 1);
    expect(low).toBeLessThan(normal);
    expect(normal).toBeLessThan(high);
    // The top of the curve is flat: the last 8 mmHg buy far less than the first.
    expect(veryHigh - high).toBeLessThan(high - normal);
  });

  it('venoconstriction raises the filling pressure without adding a drop of blood', () => {
    const calm = { ...healthyAdult(), sympathetic: 1 };
    const squeezed = { ...healthyAdult(), sympathetic: 2.5 };
    expect(centralVenousPressure(squeezed)).toBeGreaterThan(centralVenousPressure(calm));
  });

  it('the baroreflex defends the pressure after a bleed, at the cost of the pulse', () => {
    const bled = equilibrate({ ...healthyAdult(), bloodVolume: 4300 });
    const x = readVitals(bled);
    // 700 mL down: the pressure has barely moved, the pulse has.
    expect(x.map).toBeGreaterThan(70);
    expect(x.heartRate).toBeGreaterThan(80);
    expect(x.sympathetic).toBeGreaterThan(1.3);
  });

  it('the reflex runs out, so the pressure falls off a cliff rather than sliding', () => {
    const map = (volume: number) => readVitals(equilibrate({ ...healthyAdult(), bloodVolume: volume })).map;
    const earlyDrop = map(5000) - map(4400);
    const lateDrop = map(4000) - map(3400);
    expect(lateDrop).toBeGreaterThan(earlyDrop * 2);
  });

  it('a shunt resists oxygen in a way that a low inspired oxygen does not', () => {
    const shunted = equilibrate({ ...healthyAdult(), shunt: 0.35 });
    const onAir = readVitals(shunted).spo2;
    const onOxygen = readVitals(equilibrate({ ...shunted, fio2: 1 })).spo2;
    // Oxygen helps a little, but cannot reach the blood that bypasses the lung.
    expect(onOxygen - onAir).toBeLessThan(12);
    expect(onOxygen).toBeLessThan(97);
  });

  it('acidosis drives the breathing, which is what Kussmaul respiration is', () => {
    const acidotic = equilibrate({ ...healthyAdult(), bicarbonate: 8, ketones: 7 });
    const x = readVitals(acidotic);
    expect(x.respRate).toBeGreaterThan(18);
    // Blowing off CO2 partly buys the pH back.
    expect(x.paco2).toBeLessThan(32);
    expect(x.ph).toBeGreaterThan(7.0);
    expect(x.ph).toBeLessThan(7.3);
  });

  it('opioid flattens the breathing and the carbon dioxide climbs behind it', () => {
    const quiet = equilibrate({ ...healthyAdult(), opioid: 0.7 });
    const x = readVitals(quiet);
    expect(x.respRate).toBeLessThan(10);
    expect(x.paco2).toBeGreaterThan(55);
    expect(x.consciousness).toBeLessThan(12);
  });

  it('oxygen holds the saturation up while the ventilation stays broken', () => {
    const quiet = equilibrate({ ...healthyAdult(), opioid: 0.7 });
    const onOxygen = readVitals(equilibrate({ ...quiet, fio2: 0.85 }));
    expect(onOxygen.spo2).toBeGreaterThan(95);
    // The saturation looks fine and the patient is still not breathing.
    expect(onOxygen.paco2).toBeGreaterThan(55);
  });

  it('a normal plasma potassium can sit on top of an empty store', () => {
    const c = caseById.get('dka')!;
    const s = startSession(c);
    // The blood test reads high. The body is two-thirds empty.
    expect(s.vitals.potassium).toBeGreaterThan(4.8);
    expect(s.vars.potassiumStore).toBeLessThan(0.8);
  });

  it('insulin uncovers that deficit, which is the trap in treating ketoacidosis', () => {
    const c = caseById.get('dka')!;
    let withoutK = startSession(c);
    withoutK = orderTreatment(withoutK, c, 'crystalloid-500');
    withoutK = orderTreatment(withoutK, c, 'insulin-infusion');
    const startK = withoutK.vitals.potassium;
    while (withoutK.outcome === 'running') withoutK = stepSession(withoutK, c, 2);

    expect(withoutK.vitals.potassium).toBeLessThan(startK - 1.5);
    expect(withoutK.vitals.potassium).toBeLessThan(3);
    expect(withoutK.hazardsHit).toContain('hypokalaemia');
  });

  it('replacing potassium prevents it, because it fills the store rather than the plasma', () => {
    const c = caseById.get('dka')!;
    let withK = startSession(c);
    withK = orderTreatment(withK, c, 'crystalloid-500');
    withK = orderTreatment(withK, c, 'insulin-infusion');
    let minute = 0;
    while (withK.outcome === 'running') {
      minute += 2 / 60;
      if ([4, 20, 30].some((m) => Math.abs(minute - m) < 0.02)) withK = orderTreatment(withK, c, 'potassium');
      withK = stepSession(withK, c, 2);
    }
    expect(withK.vars.potassiumStore).toBeGreaterThan(0.9);
    expect(withK.vitals.potassium).toBeGreaterThan(3);
    expect(withK.hazardsHit).not.toContain('hypokalaemia');
  });

  it('lactate appears only once oxygen delivery actually fails, not merely when the pressure drops', () => {
    // At 3600 mL the pressure is already low, but the delivery is still just
    // adequate, so there is no lactate. A hundred millilitres further down
    // the delivery fails and the lactate climbs. Shock is a delivery
    // problem, not a blood pressure problem.
    const borderline = run(equilibrate({ ...healthyAdult(), bloodVolume: 3600 }), 20);
    expect(readVitals(borderline).map).toBeLessThan(65);
    expect(borderline.lactate).toBeLessThan(1.5);

    const failing = run(equilibrate({ ...healthyAdult(), bloodVolume: 3500 }), 20);
    expect(readVitals(failing).oxygenDelivery).toBeLessThan(400);
    expect(failing.lactate).toBeGreaterThan(3);
  });

  it('restoring the circulation clears the lactate that losing it made', () => {
    const shocked = run(equilibrate({ ...healthyAdult(), bloodVolume: 3500 }), 20);
    const resuscitated = run({ ...shocked, bloodVolume: 5000 }, 40);
    expect(resuscitated.lactate).toBeLessThan(shocked.lactate - 1);
  });

  it('solving an oxygen tension from a content is exact in both directions', () => {
    for (const po2 of [20, 40, 60, 95, 300, 550]) {
      const hb = 14;
      const p50 = 26.8;
      const content = 1.34 * hb * (po2 ** 2.7 / (p50 ** 2.7 + po2 ** 2.7)) + 0.003 * po2;
      expect(po2ForContent(content, hb, p50)).toBeCloseTo(po2, 3);
    }
  });
});

describe('treatments', () => {
  it('a dose rises as it is absorbed and falls as it is cleared', () => {
    const adrenaline = treatmentById.get('adrenaline')!;
    const early = doseLevel(adrenaline, 5);
    const peak = doseLevel(adrenaline, 30);
    const late = doseLevel(adrenaline, 600);
    expect(early).toBeLessThan(peak);
    expect(late).toBeLessThan(peak / 4);
  });

  it('a permanent change never wears off', () => {
    const blood = treatmentById.get('blood-2units')!;
    expect(doseLevel(blood, 60 * 60)).toBeCloseTo(1, 2);
  });

  it('repeated doses stack but cannot ratchet without limit', () => {
    const doses = Array.from({ length: 12 }, (_, i) => ({ id: 'noradrenaline', atSec: i * 30 }));
    const levels = levelsAt(doses, 400);
    expect(levels['noradrenaline']).toBeLessThanOrEqual(2.5);
  });

  it('a vasopressor effect fades as the drug does, and leaves nothing behind', () => {
    const c = caseById.get('sepsis')!;
    let s = startSession(c);
    s = orderTreatment(s, c, 'noradrenaline');
    for (let i = 0; i < 200; i++) s = stepSession(s, c, 2);
    const onBoard = s.vars.vasopressor;
    expect(onBoard).toBeGreaterThan(1.2);

    // An hour later the level has more than halved, and so has the effect.
    const later = levelsAt(s.doses, s.elapsed + 3600)['noradrenaline'];
    expect(later).toBeLessThan(0.45);

    // With nothing on board at all the channel is exactly neutral, so no
    // amount of dosing can leave a permanent mark on the vessel tone.
    const vars = { ...s.vars };
    applyTreatments(vars, [], 0, 2);
    expect(vars.vasopressor).toBe(1);
    expect(vars.inotrope).toBe(1);
    expect(vars.chronotrope).toBe(0);
  });

  it('naloxone lifts the opioid off the receptor and the breathing comes back', () => {
    const c = caseById.get('opioid')!;
    let s = startSession(c);
    const before = s.vitals.respRate;
    s = orderTreatment(s, c, 'naloxone');
    for (let i = 0; i < 90; i++) s = stepSession(s, c, 2);
    expect(s.vitals.respRate).toBeGreaterThan(before + 3);
    expect(s.vars.opioid).toBeLessThan(0.1);
  });

  it('salbutamol opens the airway and takes the potassium with it', () => {
    const c = caseById.get('asthma')!;
    let s = startSession(c);
    const startK = s.vars.potassium;
    const startResistance = s.vars.airwayResistance;
    for (let round = 0; round < 3; round++) {
      s = orderTreatment(s, c, 'salbutamol');
      for (let i = 0; i < 150; i++) s = stepSession(s, c, 2);
    }
    expect(s.vars.airwayResistance).toBeLessThan(startResistance);
    expect(s.vars.potassium).toBeLessThan(startK);
  });

  it('a beta blocker makes a bleeding patient worse, because the tachycardia was the compensation', () => {
    const c = caseById.get('haemorrhage')!;
    const play = (useBlocker: boolean) => {
      let s = startSession(c);
      s = orderTreatment(s, c, 'stop-bleeding');
      if (useBlocker) s = orderTreatment(s, c, 'metoprolol');
      for (let i = 0; i < 300; i++) s = stepSession(s, c, 2);
      return s.vitals.map;
    };
    expect(play(true)).toBeLessThan(play(false) - 8);
  });

  it('crystalloid fills the circulation and dilutes the haemoglobin', () => {
    const c = caseById.get('haemorrhage')!;
    let s = startSession(c);
    const hbBefore = s.vars.hemoglobin;
    const volumeBefore = s.vars.bloodVolume;
    s = orderTreatment(s, c, 'crystalloid-500');
    expect(s.vars.bloodVolume).toBeGreaterThan(volumeBefore);
    expect(s.vars.hemoglobin).toBeLessThan(hbBefore);
  });

  it('a cooldown stops a treatment being spammed', () => {
    const t = treatmentById.get('adrenaline')!;
    expect(cooldownLeft(t, [], 0)).toBe(0);
    expect(cooldownLeft(t, [{ id: 'adrenaline', atSec: 10 }], 15)).toBeGreaterThan(0);
    expect(cooldownLeft(t, [{ id: 'adrenaline', atSec: 10 }], 100)).toBe(0);
  });
});

describe('labs', () => {
  it('reports the values as they were when the blood was drawn, not when it came back', () => {
    const c = caseById.get('dka')!;
    let s = startSession(c);
    s = orderLab(s, 'glucose-ketones');
    const drawn = s.labs[0].values.glucose!;
    for (let i = 0; i < 600; i++) s = stepSession(s, c, 2);
    expect(s.labs[0].values.glucose).toBe(drawn);
    expect(s.vitals.glucose).not.toBe(drawn);
  });

  it('takes its stated time to come back', () => {
    const c = caseById.get('sepsis')!;
    let s = startSession(c);
    s = orderLab(s, 'abg');
    const panel = labById.get('abg')!;
    expect(s.labs[0].readyAtSec).toBe(panel.turnaroundMin * 60);
  });
});

describe('every case', () => {
  it.each(CASES.map((c) => [c.title, c] as const))('%s deteriorates when nothing is done', (_title, c) => {
    let s = startSession(c);
    const atStart = s.vitals;
    while (s.outcome === 'running') s = stepSession(s, c, 2);

    const worse =
      s.outcome !== 'completed' ||
      s.vitals.map < atStart.map - 8 ||
      s.vitals.spo2 < atStart.spo2 - 4 ||
      s.vitals.lactate > atStart.lactate + 1.5 ||
      s.vitals.paco2 > atStart.paco2 + 8 ||
      s.vitals.glucose > atStart.glucose + 5;
    expect(worse).toBe(true);
  });

  it.each(CASES.map((c) => [c.title, c] as const))('%s scores badly when nothing is done', (_title, c) => {
    let s = startSession(c);
    while (s.outcome === 'running') s = stepSession(s, c, 2);
    const d = debrief(s, c);
    expect(d.score).toBeLessThan(d.maxScore * 0.35);
  });

  it.each(CASES.map((c) => [c.title, c] as const))('%s opens on a conscious, living patient', (_title, c) => {
    const s = startSession(c);
    expect(s.outcome).toBe('running');
    expect(s.vitals.map).toBeGreaterThan(50);
    expect(s.vitals.consciousness).toBeGreaterThan(5);
    expect(Number.isFinite(s.vitals.spo2)).toBe(true);
  });

  it.each(CASES.map((c) => [c.title, c] as const))('%s has a rubric that adds up to 100', (_title, c) => {
    const total = c.objectives.reduce((a, o) => a + o.points, 0);
    expect(total).toBe(100);
  });

  it.each(CASES.map((c) => [c.title, c] as const))('%s names only real treatments in its rubric', (_title, c) => {
    for (const o of c.objectives) if (o.treatment) expect(treatmentById.has(o.treatment)).toBe(true);
    for (const h of c.hazards) if (h.treatment) expect(treatmentById.has(h.treatment)).toBe(true);
  });

  it.each(CASES.map((c) => [c.title, c] as const))('%s never produces a number that is not a number', (_title, c) => {
    let s = startSession(c);
    let guard = 0;
    while (s.outcome === 'running' && guard++ < 5000) {
      s = stepSession(s, c, 2);
      for (const [key, value] of Object.entries(s.vitals)) {
        expect(Number.isFinite(value), `${key} was ${value}`).toBe(true);
      }
    }
  });
});

describe('the integration itself', () => {
  it('gives the same answer at any step size, so fast-forwarding is not cheating', () => {
    const c = caseById.get('dka')!;
    const play = (dt: number) => {
      let s = startSession(c);
      s = orderTreatment(s, c, 'crystalloid-500');
      s = orderTreatment(s, c, 'insulin-infusion');
      s = orderTreatment(s, c, 'potassium');
      while (s.outcome === 'running') s = stepSession(s, c, dt);
      return s.vitals;
    };
    const fine = play(0.5);
    for (const dt of [1, 2, 5, 10]) {
      const coarse = play(dt);
      expect(coarse.map).toBeCloseTo(fine.map, 0);
      expect(coarse.potassium).toBeCloseTo(fine.potassium, 1);
      expect(coarse.ph).toBeCloseTo(fine.ph, 2);
    }
  });

  it('subdivides a step longer than the reflex can follow', () => {
    const v = healthyAdult();
    expect(MAX_STEP).toBeLessThanOrEqual(2);
    // One long step and many short ones land in the same place.
    const long = stepPatient({ ...v, bloodVolume: 4000 }, 30);
    let short = { ...v, bloodVolume: 4000 };
    for (let i = 0; i < 60; i++) short = stepPatient(short, 0.5);
    expect(long.sympathetic).toBeCloseTo(short.sympathetic, 2);
  });
});

describe('managing a case well', () => {
  const PLANS: Record<string, [number, string][]> = {
    haemorrhage: [
      [0.5, 'oxygen-mask'],
      [1, 'stop-bleeding'],
      [1.5, 'crystalloid-500'],
      [2, 'tranexamic'],
      [3, 'blood-2units'],
      [6, 'blood-2units'],
    ],
    dka: [
      [0.5, 'crystalloid-500'],
      [2, 'crystalloid-500'],
      [3, 'insulin-infusion'],
      [4, 'potassium'],
      [10, 'crystalloid-500'],
      [20, 'potassium'],
      [30, 'potassium'],
    ],
    sepsis: [
      [1, 'oxygen-mask'],
      [2, 'antibiotics'],
      [3, 'crystalloid-500'],
      [5, 'crystalloid-500'],
      [7, 'noradrenaline'],
      [20, 'noradrenaline'],
    ],
    asthma: [
      [0.5, 'oxygen-mask'],
      [1, 'salbutamol'],
      [2, 'hydrocortisone'],
      [8, 'salbutamol'],
      [15, 'salbutamol'],
    ],
    opioid: [
      [0.5, 'oxygen-mask'],
      [1, 'naloxone'],
      [10, 'naloxone'],
    ],
  };

  it.each(CASES.map((c) => [c.title, c] as const))('%s can be rescued by the right treatment', (_title, c) => {
    const plan = PLANS[c.id].slice();
    let s = startSession(c);
    while (s.outcome === 'running') {
      while (plan.length && plan[0][0] * 60 <= s.elapsed) s = orderTreatment(s, c, plan.shift()![1]);
      s = stepSession(s, c, 2);
    }
    const d = debrief(s, c);
    expect(s.outcome).toBe('completed');
    expect(d.score).toBeGreaterThanOrEqual(d.maxScore * 0.8);
    expect(['Excellent', 'Safe']).toContain(d.grade);
  });

  it('filling a bleeding patient flatters the monitor and starves the tissues', () => {
    const c = caseById.get('haemorrhage')!;

    // Fluid alone: the pressure comes up and the patient keeps bleeding.
    let fluids = startSession(c);
    for (let i = 0; i < 600; i++) {
      if (i % 90 === 0) fluids = orderTreatment(fluids, c, 'crystalloid-500');
      fluids = stepSession(fluids, c, 2);
    }

    // Stopping the bleeding first.
    let source = startSession(c);
    source = orderTreatment(source, c, 'stop-bleeding');
    for (let i = 0; i < 600; i++) {
      if (i === 60) source = orderTreatment(source, c, 'blood-2units');
      source = stepSession(source, c, 2);
    }

    // This is the whole point of the case. Crystalloid alone produces the
    // better-looking blood pressure of the two, while halving the oxygen
    // that actually reaches the tissues. A student who watches only the
    // blood pressure will pick the worse patient every time.
    expect(fluids.vitals.map).toBeGreaterThanOrEqual(source.vitals.map);
    expect(fluids.vars.hemoglobin).toBeLessThan(source.vars.hemoglobin / 1.8);
    expect(fluids.vitals.oxygenDelivery).toBeLessThan(source.vitals.oxygenDelivery / 1.5);
    // And it gets there by overfilling them, which has its own cost.
    expect(fluids.vitals.cvp).toBeGreaterThan(source.vitals.cvp + 2);
  });
});

describe('the debrief', () => {
  const c = caseById.get('opioid')!;

  it('gives no credit for an action taken after its deadline', () => {
    let s = startSession(c);
    // Naloxone is required inside five minutes; give it at seven.
    for (let i = 0; i < 210; i++) s = stepSession(s, c, 2);
    s = orderTreatment(s, c, 'naloxone');
    for (let i = 0; i < 300; i++) s = stepSession(s, c, 2);
    const d = debrief(s, c);
    expect(d.objectives.find((o) => o.label.includes('naloxone'))?.met).toBe(false);
  });

  it('counts a hazard against the score and explains why', () => {
    let s = startSession(c);
    s = orderTreatment(s, c, 'oxygen-mask');
    s = orderTreatment(s, c, 'naloxone');
    s = orderTreatment(s, c, 'adrenaline');
    for (let i = 0; i < 300; i++) s = stepSession(s, c, 2);
    const d = debrief(s, c);
    const hazard = d.hazards.find((h) => h.label.includes('Adrenaline'));
    expect(hazard).toBeDefined();
    expect(hazard!.points).toBeLessThan(0);
    expect(hazard!.rationale.length).toBeGreaterThan(20);
  });

  it('never returns a score outside its own range', () => {
    let s = startSession(c);
    for (const id of ['metoprolol', 'furosemide', 'adrenaline', 'dextrose-50']) {
      s = orderTreatment(s, c, id);
    }
    while (s.outcome === 'running') s = stepSession(s, c, 2);
    const d = debrief(s, c);
    expect(d.score).toBeGreaterThanOrEqual(0);
    expect(d.score).toBeLessThanOrEqual(d.maxScore);
  });

  it('calls an arrest unsafe however much else was done right', () => {
    const h = caseById.get('haemorrhage')!;
    let s = startSession(h);
    s = orderTreatment(s, h, 'tranexamic');
    while (s.outcome === 'running') s = stepSession(s, h, 2);
    expect(s.outcome).toBe('cardiac arrest');
    expect(debrief(s, h).grade).toBe('Unsafe');
  });
});

describe('the session record', () => {
  it('logs every order, and keeps a trend to chart', () => {
    const c = caseById.get('sepsis')!;
    let s = startSession(c);
    s = orderTreatment(s, c, 'antibiotics');
    s = orderLab(s, 'abg');
    for (let i = 0; i < 300; i++) s = stepSession(s, c, 2);

    expect(s.log.some((l) => l.kind === 'treatment' && l.text.includes('antibiotics'))).toBe(true);
    expect(s.log.some((l) => l.kind === 'lab')).toBe(true);
    expect(s.history.length).toBeGreaterThan(50);
    expect(s.history[s.history.length - 1].t).toBeGreaterThan(s.history[0].t);
  });

  it('refuses orders once the case is over', () => {
    const c = caseById.get('opioid')!;
    let s = startSession(c);
    while (s.outcome === 'running') s = stepSession(s, c, 2);
    const after = orderTreatment(s, c, 'naloxone');
    expect(after.doses.length).toBe(s.doses.length);
  });
});
