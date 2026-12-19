import type { CardiacParams } from '../../engine/models/cardiac';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: CardiacParams;
}

/** A healthy adult at rest. Every number below is tuned to textbook values. */
export const standard: CardiacParams = {
  heartRate: 75,
  emax: 2.3,
  emin: 0.065,
  v0: 0,
  preload: 8,
  svr: 1.1,
  compliance: 1.3,
  aorticValve: 0.005,
  mitralValve: 0.005,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Healthy adult',
    note: 'At rest: 120 mL in, 70 mL out, about 58% ejected, five litres a minute. Watch the loop go anticlockwise through its four phases.',
    params: standard,
  },
  {
    id: 'systolic-hf',
    name: 'Systolic heart failure',
    note: 'A weak ventricle. It cannot empty, so end-systolic volume climbs and the loop becomes short and shifts right. Ejection fraction falls below 40%.',
    params: { ...standard, emax: 0.85 },
  },
  {
    id: 'diastolic-hf',
    name: 'Diastolic heart failure',
    note: 'A stiff ventricle. Even a filling pressure of 18 mmHg cannot stretch it, so it is underfilled. Ejection fraction looks normal, which is why this is easy to miss.',
    params: { ...standard, emin: 0.25, preload: 18 },
  },
  {
    id: 'hypertension',
    name: 'Hypertension',
    note: 'High resistance and stiff arteries. The ventricle works against a higher pressure, so stroke volume falls even though contractility has not changed.',
    params: { ...standard, svr: 1.55, compliance: 0.7 },
  },
  {
    id: 'aortic-stenosis',
    name: 'Aortic stenosis',
    note: 'A narrowed valve. The ventricle must generate far more pressure than the aorta ever sees: that difference is the gradient, and above 40 mmHg it is severe.',
    params: { ...standard, aorticValve: 0.13 },
  },
  {
    id: 'mitral-stenosis',
    name: 'Mitral stenosis',
    note: 'A narrowed inlet valve. Blood cannot get into the ventricle fast enough, so it stays small however high the atrial pressure goes.',
    params: { ...standard, mitralValve: 0.15, preload: 18 },
  },
  {
    id: 'hemorrhage',
    name: 'Hemorrhage',
    note: 'Blood loss drops the filling pressure. Less stretch means a weaker contraction: the Frank–Starling law working against the patient.',
    params: { ...standard, preload: 3 },
  },
  {
    id: 'exercise',
    name: 'Exercise',
    note: 'Faster, stronger, and the muscles open up. Everything moves at once and cardiac output more than triples.',
    params: { ...standard, heartRate: 150, emax: 3.6, svr: 0.5, preload: 11 },
  },
  {
    id: 'bradycardia',
    name: 'Bradycardia',
    note: 'A slow heart has longer to fill, so each beat is bigger. But even a large stroke volume cannot make up for so few beats.',
    params: { ...standard, heartRate: 45 },
  },
  {
    id: 'tachycardia',
    name: 'Tachycardia',
    note: 'Above about 150 beats a minute, diastole gets too short to fill properly. Stroke volume collapses and output eventually falls.',
    params: { ...standard, heartRate: 170 },
  },
];
