import { THRESHOLD, summarize, type SynapseParams } from '../../engine/models/synapse';
import { standard } from '../../simulators/synapse/presets';
import type { Lesson } from '../types';

const run = (patch: Partial<SynapseParams> = {}) => summarize({ ...standard, ...patch });

const MYASTHENIA: Partial<SynapseParams> = { receptorDensity: 0.28 };
const LAMBERT: Partial<SynapseParams> = { calciumEntry: 0.3 };

const lesson: Lesson = {
  id: 'synapse-safety-factor',
  title: 'Why a myasthenic muscle fades',
  system: 'Nerves and signalling',
  blurb:
    'A healthy neuromuscular junction runs its transmitter store down exactly as fast as a diseased one. Only one of them gets weaker, and the reason is a margin rather than a mechanism.',
  minutes: 20,
  simulators: ['synapse'],
  takeaway:
    'Fade is not a separate disease process. It is ordinary vesicle depletion seen through a threshold, once the safety factor is gone.',
  steps: [
    {
      id: 'margin',
      title: 'The margin',
      body: [
        'Every nerve impulse that arrives at a neuromuscular junction releases far more acetylcholine than is needed. The endplate potential it produces is about four times the threshold for firing the muscle fibre, and that ratio is called the safety factor.',
        'It is an odd piece of engineering — four times the necessary signal, at every synapse, on every impulse. Almost everything that goes wrong here is a different way of spending that margin.',
      ],
      setup: {
        simulatorId: 'synapse',
        path: '#/simulators/synapse',
        params: { ...standard } as unknown as Record<string, number>,
        label: 'Open a healthy junction',
      },
      readout: () => {
        const s = run();
        return [
          { label: 'First endplate potential', value: `${s.firstEpp.toFixed(1)} mV`, hint: 'What one impulse produces' },
          { label: 'Threshold', value: `${THRESHOLD} mV`, hint: 'What is needed to fire the fibre' },
          { label: 'Safety factor', value: `${s.safetyFactor.toFixed(1)}×`, hint: 'The first divided by the second' },
        ];
      },
    },
    {
      id: 'rundown',
      title: 'A healthy junction runs down too',
      body: [
        'Stimulate four times in two seconds — the train-of-four an anaesthetist uses — and the store of ready vesicles does not keep up. Each impulse releases a little less than the one before it.',
        'Predict how much smaller the fourth endplate potential is than the first, in a completely healthy junction.',
      ],
      question: {
        kind: 'value',
        prompt:
          'Across a healthy train-of-four, the fourth endplate potential is what percentage of the first?',
        unit: '%',
        tolerance: 0.12,
        resolve: () => {
          const s = run();
          return { value: (s.fourthEpp / s.firstEpp) * 100 };
        },
        because:
          'Roughly three-quarters. The vesicle pool is finite and refills slowly, so rundown is simply what a synapse does when you use it. Nothing is wrong with this junction — and if you had been measuring the endplate potential, you would have called this fade.',
      },
    },
    {
      id: 'no-fade',
      title: 'And nothing happens',
      body: [
        'Now look at the muscle rather than the electrode. A nerve stimulator does not measure endplate potentials; it measures twitches.',
      ],
      question: {
        kind: 'value',
        prompt:
          'With that same rundown in the endplate potential, what is the train-of-four ratio measured on the twitch?',
        unit: '',
        tolerance: 0.08,
        resolve: () => ({ value: run().trainOfFourRatio }),
        because:
          'One. Every impulse, even the smallest, is still several times over threshold — so every fibre fires every time and the muscle cannot tell that anything happened. The margin absorbed the whole rundown.',
      },
    },
    {
      id: 'myasthenia',
      title: 'Take the margin away',
      body: [
        'In myasthenia gravis an antibody destroys acetylcholine receptors. Less of the transmitter released has anywhere to bind, so the endplate potential is smaller. The release machinery is untouched.',
        'Set the receptor density to under a third of normal and look at the safety factor before predicting anything else.',
      ],
      setup: {
        simulatorId: 'synapse',
        path: '#/simulators/synapse',
        params: { ...standard, ...MYASTHENIA } as unknown as Record<string, number>,
        label: 'Open a myasthenic junction',
      },
      readout: () => {
        const well = run();
        const sick = run(MYASTHENIA);
        return [
          { label: 'Healthy safety factor', value: `${well.safetyFactor.toFixed(2)}×`, hint: `First EPP ${well.firstEpp.toFixed(1)} mV` },
          { label: 'Myasthenic safety factor', value: `${sick.safetyFactor.toFixed(2)}×`, hint: `First EPP ${sick.firstEpp.toFixed(1)} mV` },
          { label: 'Healthy rundown', value: `${((well.fourthEpp / well.firstEpp) * 100).toFixed(0)}%`, hint: 'Fourth EPP as a share of the first' },
          { label: 'Myasthenic rundown', value: `${((sick.fourthEpp / sick.firstEpp) * 100).toFixed(0)}%`, hint: 'The same figure, in the disease' },
        ];
      },
      question: {
        kind: 'choice',
        prompt: 'Compared with a healthy junction, the myasthenic one runs its vesicle store down —',
        choices: [
          { id: 'faster', label: 'faster, which is what causes the fade' },
          { id: 'same', label: 'at the same rate' },
          { id: 'slower', label: 'more slowly, because less is released' },
        ],
        resolve: () => {
          const well = run().fourthEpp / run().firstEpp;
          const sick = run(MYASTHENIA).fourthEpp / run(MYASTHENIA).firstEpp;
          if (sick < well * 0.95) return { choiceId: 'faster' };
          if (sick > well * 1.05) return { choiceId: 'slower' };
          return { choiceId: 'same' };
        },
        because:
          'At exactly the same rate. This is the step that matters. The presynaptic terminal is normal, so it depletes normally — the electrical rundown is identical in the two junctions. Whatever is different about the myasthenic patient, it is not how fast their synapse runs down.',
      },
    },
    {
      id: 'fade',
      title: 'The same rundown, a different muscle',
      body: [
        'Identical rundown, and now watch the twitch.',
      ],
      question: {
        kind: 'value',
        prompt: 'What is the train-of-four ratio in the myasthenic patient?',
        unit: '',
        tolerance: 0.15,
        resolve: () => ({ value: run(MYASTHENIA).trainOfFourRatio }),
        because:
          'About half. Nothing new was added to the model to produce that. The first impulse was only just over threshold, so the ordinary quarter of rundown pushed the later ones under it, and fibre after fibre stopped answering. Fade is depletion seen through a threshold — and a junction with margin to spare never shows it.',
      },
    },
    {
      id: 'daily',
      title: 'Why the patient is worse in the evening',
      body: [
        'That explanation makes a prediction about the patient rather than the preparation. If fade is rundown meeting a threshold, then anything that keeps using the junction should make a myasthenic patient weaker, and rest should restore them.',
        'This is exactly the history: ptosis that is absent at breakfast and marked by evening, a voice that fades through a sentence, and a patient who cannot hold their arms up for two minutes but can lift them perfectly once.',
      ],
      question: {
        kind: 'choice',
        prompt:
          'On the same model, which patient gets relatively weaker over a long train of stimuli — the one with few receptors, or the one with a normal junction?',
        choices: [
          { id: 'myasthenic', label: 'The one with few receptors' },
          { id: 'healthy', label: 'The one with a normal junction' },
          { id: 'both', label: 'Both, by about the same amount' },
        ],
        resolve: () => {
          const long = { frequency: 3, impulses: 20 };
          const well = run(long).trainOfFourRatio;
          const sick = run({ ...MYASTHENIA, ...long }).trainOfFourRatio;
          if (sick < well * 0.9) return { choiceId: 'myasthenic' };
          if (well < sick * 0.9) return { choiceId: 'healthy' };
          return { choiceId: 'both' };
        },
        because:
          'The patient with no margin. A healthy junction can be worked all day and never falls below threshold; a myasthenic one spends what little margin it has within a few impulses. The clinical history is the safety factor, written out over the course of a day.',
      },
    },
    {
      id: 'treatment',
      title: 'Treating a margin you cannot restore',
      body: [
        'The antibody cannot be argued with in the short term, and the receptors are gone. So the treatment does not try to replace them — it makes each one work harder, by blocking the enzyme that clears acetylcholine out of the cleft. The transmitter stays longer, binds more often, and the endplate potential comes back up.',
      ],
      setup: {
        simulatorId: 'synapse',
        path: '#/simulators/synapse',
        params: { ...standard, ...MYASTHENIA, esterase: 0.3 } as unknown as Record<string, number>,
        label: 'Open the treated patient',
      },
      question: {
        kind: 'choice',
        prompt:
          'Blocking the esterase in the myasthenic patient, with the receptor density left exactly where it was, does what to the fade?',
        choices: [
          { id: 'better', label: 'Reduces it — the ratio moves back towards one' },
          { id: 'none', label: 'Nothing, because the receptors are still missing' },
          { id: 'worse', label: 'Makes it worse' },
        ],
        resolve: () => {
          const before = run(MYASTHENIA).trainOfFourRatio;
          const after = run({ ...MYASTHENIA, esterase: 0.3 }).trainOfFourRatio;
          if (after > before * 1.05) return { choiceId: 'better' };
          if (after < before * 0.95) return { choiceId: 'worse' };
          return { choiceId: 'none' };
        },
        because:
          'The fade improves without a single receptor being replaced. Pyridostigmine treats the margin, not the cause — which is why it works from the first dose, why it never cures anyone, and why the immunosuppression that does address the antibody is a separate decision.',
      },
    },
    {
      id: 'opposite',
      title: 'The same margin, spent at the other end',
      body: [
        'One more disease, to check that the idea generalises. In Lambert–Eaton syndrome the antibody is against the presynaptic calcium channel, so too little transmitter is released. The receptors are intact.',
        'Both diseases start with a weak first twitch. Stimulate fast — fifty a second — and they separate completely, because calcium accumulates in the terminal faster than it can be pumped out.',
      ],
      readout: () => {
        const fast = { frequency: 50, impulses: 20 };
        const mg = run({ ...MYASTHENIA, ...fast });
        const le = run({ ...LAMBERT, ...fast });
        return [
          { label: 'Myasthenia at 50 Hz', value: `ratio ${mg.trainOfFourRatio.toFixed(2)} · ${mg.pattern}`, hint: 'Gets weaker through the train' },
          { label: 'Lambert–Eaton at 50 Hz', value: `ratio ${le.trainOfFourRatio.toFixed(2)} · ${le.pattern}`, hint: 'Gets stronger through the train' },
          { label: 'Lambert–Eaton at 2 Hz', value: `first twitch ${(run(LAMBERT).firstTwitch * 100).toFixed(0)}%`, hint: 'Reduced when tested slowly' },
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          'A weak patient gets stronger during a tetanic stimulus. Where is the lesion?',
        choices: [
          { id: 'post', label: 'After the cleft — the receptors' },
          { id: 'pre', label: 'Before the cleft — the release of transmitter' },
        ],
        resolve: () => {
          const fast = { frequency: 50, impulses: 20 };
          const le = run({ ...LAMBERT, ...fast }).trainOfFourRatio;
          const mg = run({ ...MYASTHENIA, ...fast }).trainOfFourRatio;
          return { choiceId: le > mg ? 'pre' : 'post' };
        },
        because:
          'Before the cleft. Facilitation is a presynaptic phenomenon — residual calcium building up in the terminal and raising the chance each vesicle goes — so only a presynaptic problem can be improved by using the synapse harder. One bedside test, two diseases, and the answers point in opposite directions.',
      },
    },
  ],
};

export default lesson;
