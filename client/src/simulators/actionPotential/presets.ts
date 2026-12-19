import type { HHParams } from '../../engine/models/hodgkinHuxley';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: HHParams;
}

export const standard: HHParams = {
  stimAmp: 10,
  stimDur: 1,
  stimStart: 5,
  pulses: 1,
  pulseGap: 15,
  naBlock: 0,
  kBlock: 0,
  temp: 6.3,
  duration: 50,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Single spike',
    note: 'A brief shock above threshold fires one action potential: sodium rushes in, then potassium carries the membrane back down and past rest.',
    params: standard,
  },
  {
    id: 'subthreshold',
    name: 'Below threshold',
    note: 'A weak shock only nudges the membrane. Sodium channels never open fast enough to take over, so nothing fires.',
    params: { ...standard, stimAmp: 2 },
  },
  {
    id: 'ttx',
    name: 'Sodium blocked (TTX)',
    note: 'Pufferfish toxin and local anaesthetics such as lidocaine block sodium channels. Even a strong shock cannot fire a spike, which is why the area goes numb.',
    params: { ...standard, stimAmp: 20, naBlock: 0.9 },
  },
  {
    id: 'tea',
    name: 'Potassium blocked (TEA)',
    note: 'With potassium blocked, repolarization is slow. The spike is much wider and the cell fires again and again.',
    params: { ...standard, kBlock: 0.8 },
  },
  {
    id: 'refractory',
    name: 'Refractory period',
    note: 'Two identical shocks 6 ms apart. The second falls while sodium channels are still inactivated, so only one spike appears.',
    params: { ...standard, stimAmp: 12, pulses: 2, pulseGap: 6, duration: 60 },
  },
  {
    id: 'recovered',
    name: 'After recovery',
    note: 'The same pair of shocks 25 ms apart. Sodium channels have recovered, so both fire.',
    params: { ...standard, stimAmp: 12, pulses: 2, pulseGap: 25, duration: 60 },
  },
  {
    id: 'train',
    name: 'Repetitive firing',
    note: 'A long steady current makes the neuron fire a train of spikes. A stronger current fires them faster: this is how neurons code intensity.',
    params: { ...standard, stimAmp: 15, stimDur: 40, duration: 60 },
  },
  {
    id: 'warm',
    name: 'Warmed up',
    note: 'Gating is faster at higher temperature, so the spike is narrower and smaller. Above about 25 °C the model stops firing altogether.',
    params: { ...standard, temp: 18 },
  },
];
