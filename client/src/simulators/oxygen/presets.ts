import type { OxygenParams } from '../../engine/models/oxygen';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: OxygenParams;
}

export const standard: OxygenParams = {
  ph: 7.4,
  pco2: 40,
  temp: 37,
  bpg: 5,
  hemoglobin: 15,
  fio2: 0.21,
  barometric: 760,
  rq: 0.8,
  carboxy: 0,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Healthy adult',
    note: 'Room air at sea level. P50 is 27 mmHg, arterial blood is 97% saturated, and the tissues take about a quarter of the oxygen carried.',
    params: standard,
  },
  {
    id: 'exercise',
    name: 'Exercising muscle',
    note: 'Hot, acidic and full of CO₂. Every one of the four modifiers pushes the curve right, so haemoglobin hands over far more oxygen exactly where it is needed.',
    params: { ...standard, ph: 7.25, pco2: 55, temp: 40, bpg: 7 },
  },
  {
    id: 'acidosis',
    name: 'Respiratory acidosis',
    note: 'CO₂ builds up and pH falls. The curve shifts right, which helps unloading, but alveolar oxygen falls too, so arterial saturation drops.',
    params: { ...standard, ph: 7.2, pco2: 60 },
  },
  {
    id: 'alkalosis',
    name: 'Hyperventilation',
    note: 'Blowing off CO₂ raises pH and shifts the curve left. Loading in the lungs is easy, but the tissues find it harder to pull oxygen off.',
    params: { ...standard, ph: 7.55, pco2: 25 },
  },
  {
    id: 'anemia',
    name: 'Anaemia',
    note: 'The curve does not move at all: saturation stays 97%. But with half the haemoglobin there is half the oxygen. Saturation alone would miss this entirely.',
    params: { ...standard, hemoglobin: 7.5 },
  },
  {
    id: 'co',
    name: 'Carbon monoxide poisoning',
    note: 'CO occupies the binding sites. A pulse oximeter still reads 97%, yet a third of the carrying capacity is gone. This is why oximetry is dangerous here.',
    params: { ...standard, carboxy: 0.4 },
  },
  {
    id: 'altitude',
    name: 'High altitude',
    note: 'At 400 mmHg barometric pressure, about 5000 m, there is simply less oxygen to breathe. Hyperventilation lowers CO₂ and helps a little.',
    params: { ...standard, barometric: 400, pco2: 30, ph: 7.45 },
  },
  {
    id: 'oxygen',
    name: 'Oxygen therapy',
    note: '50% oxygen by mask. Saturation is already near its ceiling, so most of the gain is dissolved oxygen: the flat top of the curve limits what you can add.',
    params: { ...standard, fio2: 0.5 },
  },
  {
    id: 'stored',
    name: 'Stored blood',
    note: 'Banked blood loses 2,3-BPG, so the curve shifts far left. It is fully saturated but reluctant to let go, which matters in a large transfusion.',
    params: { ...standard, bpg: 1 },
  },
  {
    id: 'fever',
    name: 'Fever',
    note: 'Heat alone shifts the curve right. A hot tissue extracts more oxygen, which is useful, but it also raises demand.',
    params: { ...standard, temp: 40.5 },
  },
];
