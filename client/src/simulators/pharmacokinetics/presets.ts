import type { PKParams } from '../../engine/models/pharmacokinetics';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: PKParams;
}

/** A theophylline-like drug: half-life ~6 h, Vd ~40 L, window 8–20 mg/L. */
export const standard: PKParams = {
  route: 'oral',
  dose: 500,
  interval: 8,
  halfLife: 6,
  vd: 40,
  bioavailability: 0.9,
  ka: 1,
  loadingFactor: 1,
  duration: 72,
  windowMin: 8,
  windowMax: 20,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Healthy adult',
    note: 'Standard oral dose every 8 hours. Levels settle inside the window after about a day.',
    params: standard,
  },
  {
    id: 'renal',
    name: 'Kidney impairment',
    note: 'Half-life triples, so the drug accumulates into the toxic range. Try lowering the dose or spacing it out.',
    params: { ...standard, halfLife: 18 },
  },
  {
    id: 'underdosed',
    name: 'Dose too low',
    note: 'Half the dose never reaches the therapeutic range, so the patient gets no benefit.',
    params: { ...standard, dose: 250 },
  },
  {
    id: 'spaced',
    name: 'Interval too long',
    note: 'Dosing once a day lets the level fall away between doses.',
    params: { ...standard, interval: 24 },
  },
  {
    id: 'loading',
    name: 'With loading dose',
    note: 'A double first dose reaches the therapeutic range in minutes instead of hours.',
    params: { ...standard, loadingFactor: 2 },
  },
  {
    id: 'iv',
    name: 'IV bolus',
    note: 'The dose enters the blood at once, so the peak is immediate and higher than oral.',
    params: { ...standard, route: 'iv' },
  },
];
