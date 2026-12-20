import { standardParams, type ThyroidParams } from '../../engine/models/thyroid';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: ThyroidParams;
}

export const standard: ThyroidParams = standardParams;

export const presets: Preset[] = [
  {
    id: 'healthy',
    name: 'Healthy',
    note: 'TSH 1.5, free T4 16, free T3 5. The loop is holding all three where they should be.',
    params: standard,
  },
  {
    id: 'subclinical',
    name: 'Early Hashimoto',
    note: 'Enough gland lost that the pituitary has to shout to keep T4 normal. The TSH is clearly abnormal and the thyroid hormones are still in range — that is subclinical hypothyroidism, and it is the earliest sign there is.',
    params: { ...standard, thyroidCapacity: 0.4 },
  },
  {
    id: 'hypo',
    name: 'Hashimoto, established',
    note: 'Most of the gland gone. Now even a TSH of fifty cannot get the T4 up, and the patient is tired, cold and slow.',
    params: { ...standard, thyroidCapacity: 0.15 },
  },
  {
    id: 'graves',
    name: "Graves' disease",
    note: 'An antibody that binds the TSH receptor and drives the gland directly. The pituitary switches off completely and it makes no difference at all, because nothing is listening to it.',
    params: { ...standard, tshReceptorAntibody: 1.2 },
  },
  {
    id: 'carbimazole',
    name: 'Graves on carbimazole',
    note: 'The same antibody, with synthesis blocked. The hormones come back into range while the antibody carries on — which is why the drug has to be continued and the TSH stays useless for months.',
    params: { ...standard, tshReceptorAntibody: 1.2, antithyroid: 0.75 },
  },
  {
    id: 'iodine',
    name: 'Iodine deficiency',
    note: 'A gland with nothing to build hormone from. TSH climbs, and the gland grows under that drive — a goitre in a patient who is hypothyroid, which is why salt is iodised.',
    params: { ...standard, iodine: 0.07 },
  },
  {
    id: 'central',
    name: 'Pituitary failure',
    note: 'T4 is low and the TSH has not risen to meet it. Read the TSH alone here and you will call this patient normal, which is exactly how central hypothyroidism gets missed.',
    params: { ...standard, pituitaryFunction: 0.02 },
  },
  {
    id: 'sick',
    name: 'Seriously ill patient',
    note: 'Conversion of T4 to T3 shuts down in critical illness. T3 is low while TSH and T4 are near normal. This is the illness, not the thyroid, and treating it does not help — which is why you do not check thyroid function in intensive care.',
    params: { ...standard, deiodinase: 0.4 },
  },
  {
    id: 'replaced',
    name: 'On levothyroxine',
    note: 'No gland left, replaced with 112 µg a day. TSH and T4 come back to normal — but free T3 settles lower than a working gland would make, because the tablet is T4 only.',
    params: { ...standard, thyroidCapacity: 0.02, levothyroxine: 112 },
  },
  {
    id: 'overtreated',
    name: 'Too much levothyroxine',
    note: '200 µg where 112 would do. TSH is fully suppressed. The patient may feel fine, and over years this costs bone density and brings on atrial fibrillation.',
    params: { ...standard, thyroidCapacity: 0.02, levothyroxine: 200 },
  },
];
