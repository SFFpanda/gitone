import type { GlucoseParams } from '../../engine/models/glucose';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: GlucoseParams;
}

export const standard: GlucoseParams = {
  weight: 70,
  basalGlucose: 90,
  basalInsulin: 10,
  glucoseEffectiveness: 0.028,
  insulinSensitivity: 1,
  betaCell: 1,
  mealCarbs: 75,
  mealTime: 30,
  insulinDose: 0,
  insulinTime: 30,
  duration: 300,
};

export const presets: Preset[] = [
  {
    id: 'healthy',
    name: 'Healthy adult',
    note: 'A 75 g glucose load, the standard tolerance test. Glucose peaks near 160 and is back under 140 within two hours, which is what makes the test normal.',
    params: standard,
  },
  {
    id: 'prediabetes',
    name: 'Prediabetes',
    note: 'Insulin sensitivity is halved and the pancreas is lagging. The peak is higher and the return is slower, but it still gets there.',
    params: { ...standard, insulinSensitivity: 0.5, betaCell: 0.8, basalGlucose: 105 },
  },
  {
    id: 'type2',
    name: 'Type 2 diabetes',
    note: 'Severe resistance with a tiring pancreas. Insulin is not low, it simply does not work, so glucose stays above 140 for hours.',
    params: { ...standard, insulinSensitivity: 0.25, betaCell: 0.5, basalGlucose: 130 },
  },
  {
    id: 'type1',
    name: 'Type 1, no insulin',
    note: 'No beta cells at all. Insulin stays flat at basal and glucose simply climbs and stays there. Only glucose effectiveness brings it down at all.',
    params: { ...standard, betaCell: 0, basalGlucose: 180 },
  },
  {
    id: 'type1-treated',
    name: 'Type 1, with insulin',
    note: 'The same patient with 8 units of rapid-acting insulin at the meal. Try raising the dose, or giving it earlier, to flatten the peak further.',
    params: { ...standard, betaCell: 0, basalGlucose: 180, insulinDose: 8 },
  },
  {
    id: 'hypo',
    name: 'Insulin overdose',
    note: 'Fifteen units for the same meal. Glucose crashes below 70 and stays there: this is how insulin kills, and why dose and carbohydrate must be matched.',
    params: { ...standard, insulinDose: 15 },
  },
  {
    id: 'big-meal',
    name: 'Large meal',
    note: 'Double the carbohydrate in a healthy person. The pancreas simply secretes more and handles it, which is what a healthy pancreas is for.',
    params: { ...standard, mealCarbs: 150 },
  },
  {
    id: 'early-insulin',
    name: 'Insulin given early',
    note: 'The same dose as the treated type 1 case, but injected 20 minutes before eating. Rapid insulin takes time to absorb, so timing it ahead blunts the peak.',
    params: { ...standard, betaCell: 0, basalGlucose: 180, insulinDose: 8, insulinTime: 10 },
  },
  {
    id: 'fasting',
    name: 'Fasting',
    note: 'No meal at all. Glucose sits flat at its basal value, which is the baseline every other scenario is measured against.',
    params: { ...standard, mealCarbs: 0 },
  },
];
