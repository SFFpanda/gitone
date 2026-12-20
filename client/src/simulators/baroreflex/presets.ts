import { standardParams, type BaroParams } from '../../engine/models/baroreflex';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: BaroParams;
}

export const standard: BaroParams = standardParams;

export const presets: Preset[] = [
  {
    id: 'haemorrhage',
    name: 'Haemorrhage',
    note: 'A litre lost steadily over half a minute. Watch the pressure barely move while the cardiac output falls away underneath it — the reflex is spending heart rate to buy a normal-looking blood pressure.',
    params: { ...standard, challenge: 'haemorrhage', severity: 0.5 },
  },
  {
    id: 'open-loop',
    name: 'Same bleed, reflex off',
    note: 'The identical loss with the feedback cut. This is what the reflex was hiding, and the difference between the two settled pressures is exactly what it was worth.',
    params: { ...standard, challenge: 'haemorrhage', severity: 0.5, reflexOn: false },
  },
  {
    id: 'standing',
    name: 'Standing up',
    note: 'About 700 mL drops into the legs within two seconds of standing. The dip you see here is the lightheadedness, and the recovery is the reflex catching it.',
    params: { ...standard, challenge: 'standing', severity: 0.6 },
  },
  {
    id: 'elderly',
    name: 'Standing up, elderly',
    note: 'The same manoeuvre with a reflex gain of a quarter, as in ageing or diabetic autonomic neuropathy. The pressure never comes back, and this is what orthostatic hypotension is.',
    params: { ...standard, challenge: 'standing', severity: 0.6, gain: 0.25 },
  },
  {
    id: 'valsalva',
    name: 'Valsalva',
    note: 'Fifteen seconds of straining. Raised pressure in the chest throttles the blood coming back to the heart, then the release lets it flood in. The four phases of this response are a bedside test of the whole reflex arc.',
    params: { ...standard, challenge: 'valsalva', severity: 0.7 },
  },
  {
    id: 'hypertension',
    name: 'Reset set point',
    note: 'Chronic hypertension slides the whole sensor curve upward, so the brainstem now defends 125 mmHg and treats a normal pressure as an emergency. The reflex is not broken: it is defending the wrong number.',
    params: { ...standard, challenge: 'step', severity: 0.4, setPoint: 125 },
  },
  {
    id: 'unstable',
    name: 'Unstable loop',
    note: 'High gain with four seconds of delay. Every correction arrives after the moment it was needed, so the pressure hunts instead of settling. This is the control-systems failure mode, and slow waves like these are seen in real recordings.',
    params: { ...standard, challenge: 'step', severity: 0.5, gain: 4, delay: 4, tau: 2 },
  },
];
