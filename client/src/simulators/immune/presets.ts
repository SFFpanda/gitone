import { standardParams, type ImmuneParams } from '../../engine/models/immune';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: ImmuneParams;
}

export const standard: ImmuneParams = standardParams;

export const presets: Preset[] = [
  {
    id: 'primary',
    name: 'First infection',
    note: 'A naive host meeting this pathogen for the first time. The pathogen gets three or four days of almost free growth before anything specific arrives, which is exactly how long the patient is ill for.',
    params: standard,
  },
  {
    id: 'secondary',
    name: 'Second infection',
    note: 'The same dose of the same pathogen in a host with memory. Antibody is already there on day zero, the pathogen never gets its head start, and the illness is a fraction of the first. This single comparison is the entire argument for vaccination.',
    params: { ...standard, priorMemory: 2.1 },
  },
  {
    id: 'vaccinated',
    name: 'Vaccinated',
    note: 'Memory without ever having had the disease. Same protection as the second infection, bought without the first one.',
    params: { ...standard, priorMemory: 3 },
  },
  {
    id: 'aggressive',
    name: 'Aggressive pathogen',
    note: 'A faster-replicating organism against the same immune system. It reaches a far higher peak before the response catches up, and the host is sicker for it — the race is between two exponentials.',
    params: { ...standard, growthRate: 3.6 },
  },
  {
    id: 'elderly',
    name: 'Weak innate response',
    note: 'An older or malnourished host. The innate system was never going to clear this alone, but it was buying time, and without it the pathogen climbs much higher before the lymphocytes arrive.',
    params: { ...standard, innateStrength: 0.3 },
  },
  {
    id: 'hiv',
    name: 'Advanced HIV',
    note: 'T cell help is nearly gone. Innate immunity holds a line and never wins, antibody is never made, and the infection becomes chronic. One missing cell type takes the whole response down with it.',
    params: { ...standard, tCellHelp: 0.15 },
  },
  {
    id: 'slow',
    name: 'Slow adaptive response',
    note: 'The lymphocytes get there in the end, weeks late. Compare the illness burden with the first infection: the response arriving is not enough, it has to arrive in time.',
    params: { ...standard, adaptiveSpeed: 0.35 },
  },
  {
    id: 'low-affinity',
    name: 'Poorly matched antibody',
    note: 'Plenty of antibody, badly matched to the pathogen — a drifted influenza strain against last year’s vaccine. The titre looks reassuring and does much less than it should.',
    params: { ...standard, priorMemory: 2.1, antibodyEfficacy: 0.2 },
  },
];
