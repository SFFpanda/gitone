import type { NephronParams } from '../../engine/models/nephron';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: NephronParams;
}

export const standard: NephronParams = {
  gfr: 125,
  plasmaOsm: 290,
  adh: 0.5,
  aldosterone: 0.6,
  medullaryOsm: 1200,
  loopFunction: 1,
  distalFunction: 1,
  proximalFunction: 0.67,
  plasmaGlucose: 90,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Ordinary day',
    note: '180 litres filtered, about a litre and a half passed. Everything interesting happens in the 99% that is taken back.',
    params: standard,
  },
  {
    id: 'dehydrated',
    name: 'Dehydrated',
    note: 'Maximum ADH and maximum aldosterone. The collecting duct is wide open to water, so the urine comes out as strong as the medulla can make it — and there is very little of it.',
    params: { ...standard, adh: 1, aldosterone: 1 },
  },
  {
    id: 'waterload',
    name: 'After drinking a litre',
    note: 'ADH switched off. The same solute leaves the body, but carried in ten times the water. Note that the solute excreted barely changes — ADH handles water, not salt.',
    params: { ...standard, adh: 0.03, aldosterone: 0.25 },
  },
  {
    id: 'di',
    name: 'Diabetes insipidus',
    note: 'No ADH at all, so the collecting duct stays watertight and everything delivered to it is passed. Fifteen litres a day, almost tasteless — which is what insipidus means.',
    params: { ...standard, adh: 0 },
  },
  {
    id: 'furosemide',
    name: 'Furosemide',
    note: 'The thick ascending limb blocked. It does two things at once: the fluid is no longer diluted, and the medullary gradient the loop was building collapses, so ADH has nothing to work with either.',
    params: { ...standard, loopFunction: 0.65 },
  },
  {
    id: 'thiazide',
    name: 'Thiazide',
    note: 'The distal tubule blocked instead. A much milder diuresis, because by the time fluid reaches the distal tubule the loop has already reclaimed almost everything.',
    params: { ...standard, distalFunction: 0.25 },
  },
  {
    id: 'diabetes',
    name: 'Uncontrolled diabetes',
    note: 'Blood glucose of 500. Past the transport maximum the excess is left in the tubule, where it holds water that the kidney cannot pump back. Polyuria, and the thirst that follows it.',
    params: { ...standard, plasmaGlucose: 500, adh: 0.7 },
  },
  {
    id: 'siadh',
    name: 'SIADH',
    note: 'Maximum ADH with no reason for it. Water is retained whatever the plasma is doing, so the patient becomes hyponatraemic while passing a small volume of inappropriately concentrated urine.',
    params: { ...standard, adh: 1, plasmaOsm: 265, aldosterone: 0.4 },
  },
  {
    id: 'ckd',
    name: 'Low GFR',
    note: 'Filtration down to a fifth. Far less solute can be cleared each day, which is what eventually makes dialysis necessary.',
    params: { ...standard, gfr: 25, adh: 0.6 },
  },
];
