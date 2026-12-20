import { standardParams, type ReflexParams } from '../../engine/models/reflex';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: ReflexParams;
}

export const standard: ReflexParams = standardParams;

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Normal',
    note: 'Tap, twitch, about 25 milliseconds. Two conduction legs of roughly 60 cm and exactly one synapse in between — which is the whole reason the latency is short enough to be worth measuring.',
    params: standard,
  },
  {
    id: 'umn',
    name: 'Stroke (upper motor neuron)',
    note: 'The cord is intact and the brain has stopped inhibiting it. The reflex is not damaged, it is released: brisk, and it runs on by itself. A brisk reflex points up the nervous system, away from the arc entirely.',
    params: { ...standard, descendingInhibition: 0 },
  },
  {
    id: 'spastic-partial',
    name: 'Partial cord lesion',
    note: 'Some inhibition left. The reflex is brisk but does not sustain clonus — drag the inhibition slider down and watch it tip over.',
    params: { ...standard, descendingInhibition: 0.35 },
  },
  {
    id: 'neuropathy',
    name: 'Peripheral neuropathy',
    note: 'The sensory nerve is dead, so the tap never reaches the cord. Absent reflex, and the pathway diagram tells you exactly which station it died at.',
    params: { ...standard, afferentConduction: 0 },
  },
  {
    id: 'demyelination',
    name: 'Demyelination',
    note: 'The axon is intact but the insulation is gone, so the signal crawls instead of stopping. The reflex is still there and the latency is nearly doubled — which is what a nerve conduction study is for.',
    params: { ...standard, afferentConduction: 0.3, efferentConduction: 0.35 },
  },
  {
    id: 'anterior-horn',
    name: 'Anterior horn cell loss',
    note: 'Polio or motor neuron disease: the motor neurons themselves are gone. The reflex is reduced rather than absent, because some of the pool survives.',
    params: { ...standard, motorNeuronPool: 0.12 },
  },
  {
    id: 'myopathy',
    name: 'Myopathy',
    note: 'The nerves are fine and the muscle cannot answer. The reflex is reduced in exactly the same way as anterior horn cell loss — which is the honest limit of this test, and why it is never used alone.',
    params: { ...standard, muscle: 0.3 },
  },
  {
    id: 'gentle',
    name: 'Tapped too gently',
    note: 'Nothing is wrong with this patient. The reflex reads as reduced only because the tap was weak — the commonest reason a reflex gets written down as absent.',
    params: { ...standard, tapStrength: 0.3 },
  },
  {
    id: 'gentle-reinforced',
    name: 'Gentle tap, reinforced',
    note: 'The same weak tap with the patient clenching their teeth and pulling their hands apart. The Jendrassik manoeuvre lifts the same reflex into the normal range, which is why no reflex is called absent on one attempt.',
    params: { ...standard, tapStrength: 0.3, jendrassik: true },
  },
];
