import { summarize, traceReflex, type ReflexParams } from '../../engine/models/reflex';
import { standard } from '../../simulators/reflex/presets';
import type { Lesson } from '../types';

const run = (patch: Partial<ReflexParams> = {}) => summarize({ ...standard, ...patch });
const trace = (patch: Partial<ReflexParams> = {}) => traceReflex({ ...standard, ...patch });

const NEUROPATHY: Partial<ReflexParams> = { afferentConduction: 0 };
const UMN: Partial<ReflexParams> = { descendingInhibition: 0 };

const lesson: Lesson = {
  id: 'reflex-localisation',
  title: 'What a tendon hammer can tell you',
  system: 'Nerves and signalling',
  blurb:
    'An absent reflex and a brisk one are both abnormal, and they point in opposite directions along the nervous system. That single contrast localises more lesions at the bedside than any scanner.',
  minutes: 12,
  simulators: ['reflex'],
  takeaway:
    'Absent means the arc is broken somewhere along it. Brisk means the arc is intact and the brain has stopped holding it back. Reduced means either a weak motor pool or a weak muscle — and the hammer cannot tell those two apart.',
  steps: [
    {
      id: 'arc',
      title: 'A reflex with one synapse in it',
      body: [
        'Tap the patellar tendon and you stretch the muscle. The spindle fires, a Ia afferent runs to the cord without stopping anywhere, crosses exactly one synapse onto a motor neuron, and the signal comes straight back out to the same muscle.',
        'One synapse is what makes the latency short enough to be worth measuring, and a chain is what makes it worth examining: if any link is broken, nothing arrives.',
      ],
      setup: {
        simulatorId: 'reflex',
        path: '#/simulators/reflex',
        params: { ...standard } as unknown as Record<string, number | boolean>,
        label: 'Open a normal reflex',
      },
      readout: () => {
        const s = run();
        const stations = trace();
        return [
          { label: 'Latency', value: `${s.latency.toFixed(1)} ms`, hint: 'Tap to twitch' },
          { label: 'Stations', value: `${stations.length}`, hint: stations.map((x) => x.name).join(' → ') },
          { label: 'Grade', value: `${s.grade} — ${s.gradeLabel}`, hint: 'The 0 to 4+ scale' },
        ];
      },
      question: {
        kind: 'value',
        prompt: 'How many milliseconds pass between the tap and the twitch in a normal adult knee?',
        unit: 'ms',
        tolerance: 0.3,
        resolve: () => ({ value: run().latency }),
        because:
          'About twenty-five, and it is arithmetic rather than a measured constant: roughly 60 cm up a nerve at 65 m/s, less than a millisecond across the one synapse, 60 cm back down at 55 m/s, and four milliseconds for the muscle to start moving. Nothing in that budget leaves room for a second synapse, which is how we know there is not one.',
      },
    },
    {
      id: 'absent',
      title: 'Absent: the chain is broken',
      body: [
        'Cut the sensory nerve and the tap is never reported. Cut the motor nerve and the instruction never arrives. Either way the reflex is gone — but the pathway tells you which.',
      ],
      setup: {
        simulatorId: 'reflex',
        path: '#/simulators/reflex',
        params: { ...standard, ...NEUROPATHY } as unknown as Record<string, number | boolean>,
        label: 'Open a peripheral neuropathy',
      },
      readout: () => {
        const sensory = trace(NEUROPATHY).find((x) => x.blocked);
        const motor = trace({ efferentConduction: 0 }).find((x) => x.blocked);
        const muscle = trace({ muscle: 0 }).find((x) => x.blocked);
        return [
          { label: 'Sensory nerve dead', value: sensory?.name ?? '—', hint: 'Where the signal stops' },
          { label: 'Motor nerve dead', value: motor?.name ?? '—', hint: 'Same absent reflex, different station' },
          { label: 'Muscle dead', value: muscle?.name ?? '—', hint: 'And again' },
        ];
      },
      question: {
        kind: 'choice',
        prompt: 'With the sensory nerve dead, what latency does the examination record?',
        choices: [
          { id: 'long', label: 'A long one, because the signal takes the slow route' },
          { id: 'normal', label: 'A normal one, with no twitch at the end' },
          { id: 'none', label: 'None at all — there is nothing to time' },
        ],
        resolve: () => ({ choiceId: Number.isNaN(run(NEUROPATHY).latency) ? 'none' : 'normal' }),
        because:
          'There is no latency, because there was no response to be late. It matters that the model refuses to print a number here rather than printing a large one: a measurement you did not make is not the same as a slow result, and a chart that records one as the other will mislead whoever reads it next.',
      },
    },
    {
      id: 'slow',
      title: 'Slow is not the same as absent',
      body: [
        'Demyelination strips the insulation from an axon without killing it. The signal still gets through — it just crawls.',
      ],
      readout: () => {
        const normal = run();
        const slow = run({ afferentConduction: 0.65, efferentConduction: 0.65 });
        const severe = run({ afferentConduction: 0.3, efferentConduction: 0.3 });
        return [
          { label: 'Normal', value: `${normal.latency.toFixed(1)} ms · grade ${normal.grade}`, hint: 'Intact myelin' },
          { label: 'Demyelinated', value: `${slow.latency.toFixed(1)} ms · grade ${slow.grade}`, hint: 'Same reflex, much later' },
          { label: 'Severe', value: `${severe.latency.toFixed(1)} ms · grade ${severe.grade}`, hint: 'Slower still, and now smaller too' },
        ];
      },
      question: {
        kind: 'choice',
        prompt: 'Demyelination changes which of these?',
        choices: [
          { id: 'size', label: 'The size of the reflex, not the timing' },
          { id: 'timing', label: 'The timing, while the reflex survives' },
          { id: 'both', label: 'Both equally' },
        ],
        resolve: () => {
          const normal = run();
          const slow = run({ afferentConduction: 0.65, efferentConduction: 0.65 });
          const later = slow.latency > normal.latency * 1.3;
          const smaller = slow.amplitude < normal.amplitude * 0.8;
          if (later && !smaller) return { choiceId: 'timing' };
          if (smaller && !later) return { choiceId: 'size' };
          return { choiceId: 'both' };
        },
        because:
          'The timing. Speed and size are separate findings with separate causes — losing myelin slows conduction, losing axons removes it — and that is exactly the distinction a nerve conduction study is built to make. Note the third row: push the slider far enough and the reflex shrinks as well, because one control here stands for both how fast a fibre conducts and how many fibres are still conducting at all. A real demyelinating neuropathy does eventually do both, through conduction block, but this model cannot separate the two causes.',
      },
    },
    {
      id: 'brisk',
      title: 'Brisk: the arc is fine',
      body: [
        'Now the other end of the scale, and the step most worth getting right. Leave every part of the arc completely intact and remove only the inhibition coming down from the brain.',
      ],
      setup: {
        simulatorId: 'reflex',
        path: '#/simulators/reflex',
        params: { ...standard, ...UMN } as unknown as Record<string, number | boolean>,
        label: 'Open an upper motor neuron lesion',
      },
      question: {
        kind: 'choice',
        prompt:
          'Nothing along the arc has changed and the reflex is much bigger. Where is the lesion?',
        choices: [
          { id: 'arc', label: 'Somewhere in the reflex arc itself' },
          { id: 'above', label: 'Above the cord segment — an upper motor neuron problem' },
          { id: 'muscle', label: 'In the muscle' },
        ],
        resolve: () => {
          const s = run(UMN);
          const broken = trace(UMN).some((x) => x.blocked);
          if (broken) return { choiceId: 'arc' };
          return { choiceId: s.amplitude > run().amplitude ? 'above' : 'muscle' };
        },
        because:
          'A brisk reflex is not a sign of a healthy nerve and it is not damage to the arc. The cord was always capable of this; the brain was holding it down, and something above has stopped. Absent points at the arc, brisk points above it — two findings from the same hammer, pointing in opposite directions.',
      },
    },
    {
      id: 'clonus',
      title: 'And where it tips over',
      body: [
        'Keep taking inhibition away and at some point the twitch itself re-stretches the muscle hard enough to set the whole reflex off again. That is clonus, and it does not creep in gradually.',
      ],
      readout: () => {
        const rows = [1, 0.6, 0.4, 0.2, 0].map((d) => {
          const s = run({ descendingInhibition: d });
          return {
            label: `Inhibition ${d.toFixed(1)}`,
            value: `grade ${s.grade}${s.grade === 4 ? '+' : ''} · amplitude ${(s.amplitude * 100).toFixed(0)}%`,
            hint: s.clonus ? 'clonus' : 'no clonus',
          };
        });
        return rows;
      },
      question: {
        kind: 'choice',
        prompt: 'As inhibition is removed steadily, clonus appears —',
        choices: [
          { id: 'gradual', label: 'gradually, getting a little stronger each step' },
          { id: 'threshold', label: 'all at once, past a threshold' },
        ],
        resolve: () => {
          // A gradual onset would mean clonus turning on at several
          // different settings; a threshold means one crossing.
          const steps = [1, 0.8, 0.6, 0.4, 0.2, 0].map((d) => run({ descendingInhibition: d }).clonus);
          let crossings = 0;
          for (let i = 1; i < steps.length; i++) if (steps[i] !== steps[i - 1]) crossings++;
          return { choiceId: crossings === 1 ? 'threshold' : 'gradual' };
        },
        because:
          'All at once. The reflex amplitude climbs smoothly, and then at one point the loop gain passes one and the system starts to sustain itself. A feedback loop does not become unstable gradually — it is stable until it is not, which is why clonus is a usefully binary sign.',
      },
    },
    {
      id: 'ambiguous',
      title: 'What the hammer cannot do',
      body: [
        'One honest limit to finish on. A reduced reflex has two quite different causes, and the examination cannot separate them.',
      ],
      readout: () => {
        const horn = run({ motorNeuronPool: 0.12 });
        const myo = run({ muscle: 0.3 });
        return [
          { label: 'Anterior horn cell loss', value: `grade ${horn.grade} · ${horn.latency.toFixed(1)} ms`, hint: 'The motor neurons are dying' },
          { label: 'Myopathy', value: `grade ${myo.grade} · ${myo.latency.toFixed(1)} ms`, hint: 'The nerves are fine, the muscle is not' },
        ];
      },
      question: {
        kind: 'choice',
        prompt: 'Comparing anterior horn cell loss with a myopathy at the bedside, the reflex findings are —',
        choices: [
          { id: 'distinct', label: 'clearly different' },
          { id: 'same', label: 'the same, so the test cannot separate them' },
        ],
        resolve: () => {
          const horn = run({ motorNeuronPool: 0.12 });
          const myo = run({ muscle: 0.3 });
          const sameGrade = horn.grade === myo.grade;
          const sameTiming = Math.abs(horn.latency - myo.latency) < 2;
          return { choiceId: sameGrade && sameTiming ? 'same' : 'distinct' };
        },
        because:
          'The same grade and the same latency. The reflex tells you the arc is weak and not which part of it — which is why the hammer narrows the question down rather than answering it, and why electromyography and a creatine kinase exist. Knowing what a test cannot do is part of knowing how to use it.',
      },
    },
    {
      id: 'reinforcement',
      title: 'Before you write "absent"',
      body: [
        'The commonest reason a normal reflex is recorded as reduced is that it was tested badly. Reinforcement — teeth clenched, hands hooked together and pulled apart — raises the excitability of the whole motor pool.',
      ],
      readout: () => {
        const weak = run({ tapStrength: 0.3 });
        const helped = run({ tapStrength: 0.3, jendrassik: true });
        const broken = run({ ...NEUROPATHY, jendrassik: true });
        return [
          { label: 'Gentle tap', value: `grade ${weak.grade} — ${weak.gradeLabel}`, hint: 'Looks abnormal' },
          { label: 'Gentle tap, reinforced', value: `grade ${helped.grade} — ${helped.gradeLabel}`, hint: 'Same patient, same hammer' },
          { label: 'A truly broken arc, reinforced', value: `grade ${broken.grade} — ${broken.gradeLabel}`, hint: 'Reinforcement cannot invent a reflex' },
        ];
      },
      question: {
        kind: 'choice',
        prompt: 'Reinforcement can —',
        choices: [
          { id: 'both', label: 'recover a weak reflex and a genuinely absent one' },
          { id: 'weak-only', label: 'recover a weak reflex but not a broken arc' },
          { id: 'neither', label: 'change nothing either way' },
        ],
        resolve: () => {
          const helped = run({ tapStrength: 0.3, jendrassik: true }).grade > run({ tapStrength: 0.3 }).grade;
          const broken = run({ ...NEUROPATHY, jendrassik: true }).grade > 0;
          if (helped && broken) return { choiceId: 'both' };
          if (helped) return { choiceId: 'weak-only' };
          return { choiceId: 'neither' };
        },
        because:
          'It lifts a reflex that was there and too small to see, and it does nothing for one that is genuinely not there. That is exactly what makes it worth doing: a reflex that survives reinforcement being attempted is a real finding, and one that does not was never absent in the first place.',
      },
    },
  ],
};

export default lesson;
