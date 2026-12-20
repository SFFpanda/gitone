import { standardParams, type SynapseParams } from '../../engine/models/synapse';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: SynapseParams;
}

export const standard: SynapseParams = standardParams;

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Healthy junction',
    note: 'Four stimuli at 2 Hz, the test an anaesthetist uses. The endplate potential runs down by about a quarter across the train and the muscle does not notice, because the first one was four times what was needed. That margin is the safety factor.',
    params: standard,
  },
  {
    id: 'myasthenia',
    name: 'Myasthenia gravis',
    note: 'An antibody has removed most of the receptors. The same rundown happens — but now the fourth endplate potential falls below threshold for a lot of fibres, and the twitch fades. Fade is not an extra disease mechanism; it is the ordinary rundown with the margin gone.',
    params: { ...standard, receptorDensity: 0.28 },
  },
  {
    id: 'myasthenia-treated',
    name: 'Myasthenia on neostigmine',
    note: 'The receptors are still missing. Blocking the esterase leaves each released quantum in the cleft longer, so the remaining receptors are worked harder, and the twitch comes back.',
    params: { ...standard, receptorDensity: 0.28, esterase: 0.3 },
  },
  {
    id: 'lambert-eaton',
    name: 'Lambert–Eaton, slow',
    note: 'An antibody against the presynaptic calcium channel, so each impulse releases too little. At 2 Hz the patient is weak.',
    params: { ...standard, calciumEntry: 0.3 },
  },
  {
    id: 'lambert-eaton-fast',
    name: 'Lambert–Eaton, tetanic',
    note: 'The same patient at 50 Hz. Calcium builds up faster than it can leave the terminal, so release climbs through the train and the muscle gets stronger as you go. Myasthenia does the exact opposite at the same frequency — which is how the two are told apart at the bedside.',
    params: { ...standard, calciumEntry: 0.3, frequency: 50, impulses: 20 },
  },
  {
    id: 'curare',
    name: 'Curare',
    note: 'A competitive blocker sitting on the receptors. The muscle is paralysed, but the transmitter and the receptors are both intact — the block can be out-competed.',
    params: { ...standard, competitiveBlocker: 2.5 },
  },
  {
    id: 'curare-reversed',
    name: 'Curare, reversed',
    note: 'The same block plus neostigmine. More transmitter in the cleft beats the blocker off the receptor, and the muscle comes back. This is how a theatre reverses a relaxant at the end of an operation.',
    params: { ...standard, competitiveBlocker: 2.5, esterase: 0.2 },
  },
  {
    id: 'botulinum',
    name: 'Botulinum toxin',
    note: 'The release machinery is cut, so there is almost no transmitter to work with. Try neostigmine on this one: it does nothing. There is a difference between a blocked receptor and an empty cleft, and the drug only helps with the first.',
    params: { ...standard, releaseMachinery: 0.08 },
  },
  {
    id: 'nerve-agent',
    name: 'Nerve agent',
    note: 'The esterase is destroyed, so transmitter never clears. The first few impulses are enormous — and then the receptors, held open, stop responding at all. Too much agonist paralyses as surely as a blocker does.',
    params: { ...standard, esterase: 0.03, frequency: 20, impulses: 60 },
  },
  {
    id: 'magnesium',
    name: 'High magnesium',
    note: 'Magnesium competes with calcium at the terminal, which is why an obstetric magnesium infusion causes weakness and why it potentiates every relaxant given with it.',
    params: { ...standard, calciumEntry: 0.45 },
  },
];
