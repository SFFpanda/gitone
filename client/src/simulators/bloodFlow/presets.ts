import type { FlowParams } from '../../engine/models/bloodFlow';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: FlowParams;
}

export const standard: FlowParams = {
  radius: 1.5,
  length: 10,
  pressureDrop: 2,
  hematocrit: 45,
  parallelVessels: 1,
  seriesSegments: 1,
};

export const presets: Preset[] = [
  {
    id: 'artery',
    name: 'Small artery',
    note: 'A small artery of 1.5 mm radius, 10 cm long, with 2 mmHg of pressure driving blood along it. Normal blood at a haematocrit of 45 is about four times as thick as water.',
    params: standard,
  },
  {
    id: 'stenosis',
    name: '50% stenosis',
    note: 'The same artery narrowed by half. Flow does not halve: it falls to a sixteenth, because flow goes with the fourth power of radius. This is why a plaque can be silent for years and then suddenly is not.',
    params: { ...standard, radius: 0.75 },
  },
  {
    id: 'critical',
    name: 'Critical narrowing',
    note: 'Narrowed to a third. A vessel you could still see on an angiogram now carries about 1% of its original flow.',
    params: { ...standard, radius: 0.5 },
  },
  {
    id: 'polycythaemia',
    name: 'Polycythaemia',
    note: 'A haematocrit of 65. Each millilitre carries more oxygen, but the blood is nearly twice as thick, so less of it arrives. More is not better.',
    params: { ...standard, hematocrit: 65 },
  },
  {
    id: 'anaemia',
    name: 'Anaemia',
    note: 'A haematocrit of 22. Thin blood flows easily, which is part of how the body copes — flow rises even though each millilitre carries less.',
    params: { ...standard, hematocrit: 22 },
  },
  {
    id: 'capillaries',
    name: 'Capillary bed',
    note: 'Ten thousand vessels of 0.3 mm in parallel. Each one is hopeless on its own, but resistances in parallel divide, so together they carry more than the single wide artery does.',
    params: { ...standard, radius: 0.3, parallelVessels: 10000 },
  },
  {
    id: 'turbulent',
    name: 'Turbulent flow',
    note: 'A wide vessel under a big pressure drop. Past a Reynolds number of about 2000 the flow breaks up into eddies, Poiseuille stops applying, and you can hear it with a stethoscope — that is what a bruit is.',
    params: { ...standard, radius: 4, pressureDrop: 40 },
  },
];
