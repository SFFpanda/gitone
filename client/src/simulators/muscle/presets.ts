import { standardParams, type MuscleParams } from '../../engine/models/muscle';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: MuscleParams;
}

export const standard: MuscleParams = standardParams;

export const presets: Preset[] = [
  {
    id: 'optimal',
    name: 'Optimal length',
    note: 'Sarcomeres at 2.2 µm, fully recruited, fully tetanised, holding still. Every myosin head can reach a binding site and nothing is being wasted — this is the 100% that every other number on this page is a fraction of.',
    params: standard,
  },
  {
    id: 'short',
    name: 'Over-shortened',
    note: 'The muscle has shortened until the thin filaments overlap each other and the thick filament is jamming against the Z disc. This is why you are weak at the very end of a biceps curl.',
    params: { ...standard, sarcomereLength: 1.6 },
  },
  {
    id: 'stretched',
    name: 'Over-stretched',
    note: 'Pulled out until the filaments barely overlap. Active force is falling away while passive elastic force climbs to replace it — so the total can look respectable while the muscle is doing less and less of the work.',
    params: { ...standard, sarcomereLength: 3.0 },
  },
  {
    id: 'twitch',
    name: 'Single twitches',
    note: 'Two stimuli a second: each twitch relaxes completely before the next arrives, so the muscle only ever reaches about a quarter of its force. Firing rate is a volume control, not a switch.',
    params: { ...standard, frequency: 2 },
  },
  {
    id: 'unfused',
    name: 'Unfused tetanus',
    note: 'Twenty a second. The twitches are summing but the muscle still relaxes a little between them. Keep raising the frequency and the ripples disappear.',
    params: { ...standard, frequency: 20 },
  },
  {
    id: 'power',
    name: 'Peak power',
    note: 'Shortening at about a third of maximum velocity. Not the most force and not the most speed — but force times velocity is greatest here, which is the gear a cyclist is trying to find.',
    params: { ...standard, velocity: 0.31 },
  },
  {
    id: 'fast',
    name: 'Shortening fast',
    note: 'Almost at maximum velocity, so almost no force is left. This is the far end of Hill’s curve: at top speed a muscle can move nothing but itself.',
    params: { ...standard, velocity: 0.9 },
  },
  {
    id: 'half-recruited',
    name: 'Half recruited',
    note: 'The same muscle with half its motor units called up. Recruitment scales force directly, which is the other half of how the nervous system grades a contraction.',
    params: { ...standard, recruitment: 0.5 },
  },
  {
    id: 'sprinter',
    name: 'Sprinter, a minute in',
    note: 'Mostly fast fibres: more force per unit area, and gone within a minute. This is why a sprint cannot be held.',
    params: { ...standard, fastTwitchFraction: 0.9, activityDuration: 60 },
  },
  {
    id: 'marathoner',
    name: 'Marathoner, a minute in',
    note: 'Mostly slow fibres: less force, and still almost all of it after a minute of work. Same model, opposite fibre mix.',
    params: { ...standard, fastTwitchFraction: 0.1, activityDuration: 60 },
  },
];
