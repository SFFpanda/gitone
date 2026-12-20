import { simulateCardiac, summarize, type CardiacParams } from '../../engine/models/cardiac';
import { standard } from '../../simulators/cardiac/presets';
import type { Lesson } from '../types';

/** Runs one beat and summarises it, which is what every answer here needs. */
const run = (patch: Partial<CardiacParams> = {}) => {
  const p = { ...standard, ...patch };
  return summarize(simulateCardiac(p), p);
};

const lesson: Lesson = {
  id: 'cardiac-starling',
  title: 'Preload, afterload and contractility',
  system: 'Heart and circulation',
  blurb:
    'Three words that get used as if they were interchangeable. They are not, and the pressure–volume loop shows exactly how they differ.',
  minutes: 15,
  simulators: ['cardiac'],
  takeaway:
    'Preload moves the filling corner, afterload moves the ejection corner, and contractility tilts the line the loop has to end on. Only the third one changes how good the heart is.',
  steps: [
    {
      id: 'baseline',
      title: 'The loop you are starting from',
      body: [
        'Everything in this lesson is one picture: the pressure–volume loop. The ventricle fills along the bottom, contracts up the right-hand side with both valves shut, ejects along the top, and relaxes down the left. One lap is one beat, and it runs anticlockwise.',
        'Two numbers are worth holding on to before anything is changed. The loop is 120 mL wide at the bottom and 50 mL at the left, so about 70 mL leaves per beat — and that difference, the width of the loop, is the stroke volume.',
      ],
      setup: {
        simulatorId: 'cardiac-cycle',
        path: '#/simulators/cardiac-cycle',
        params: { ...standard } as unknown as Record<string, number>,
        label: 'Open a healthy heart',
      },
      readout: () => {
        const s = run();
        return [
          { label: 'End-diastolic volume', value: `${s.edv.toFixed(0)} mL`, hint: 'The fullest the ventricle gets' },
          { label: 'End-systolic volume', value: `${s.esv.toFixed(0)} mL`, hint: 'What is left after a beat' },
          { label: 'Stroke volume', value: `${s.strokeVolume.toFixed(0)} mL`, hint: 'The difference, and the width of the loop' },
          { label: 'Ejection fraction', value: `${s.ejectionFraction.toFixed(0)}%`, hint: 'Stroke volume over end-diastolic volume' },
        ];
      },
    },
    {
      id: 'preload',
      title: 'Preload: how full it is before it squeezes',
      body: [
        'Preload is the filling pressure — how hard blood is being pushed into the ventricle while it relaxes. Raise it and the ventricle ends diastole fuller, so the bottom right corner of the loop moves right.',
        'Starling\u2019s law says a fuller ventricle ejects more, without being told to and without working any harder per unit of muscle. Predict what happens before you look.',
      ],
      setup: {
        simulatorId: 'cardiac-cycle',
        path: '#/simulators/cardiac-cycle',
        params: { ...standard, preload: 10 } as unknown as Record<string, number>,
        label: 'Open with a higher filling pressure',
      },
      question: {
        kind: 'value',
        prompt:
          'The filling pressure goes from 8 to 10 mmHg and nothing else is touched. What is the stroke volume now, in mL?',
        unit: 'mL',
        tolerance: 0.15,
        resolve: () => ({ value: run({ preload: 10 }).strokeVolume }),
        because:
          'More in, more out. The ventricle was not made stronger — it was made fuller, and a fuller ventricle ejects more for free. This is why a litre of fluid helps a patient who is dry and does nothing at all for one who is not.',
      },
    },
    {
      id: 'preload-limit',
      title: 'Where this model stops being true',
      body: [
        'In a real patient Starling\u2019s curve flattens. Each extra millimetre of filling buys less stroke volume than the one before it, because a relaxed ventricle gets stiffer the more it is stretched — and that flattening is the whole difference between a fluid challenge that helps and one that only causes oedema.',
        'Before trusting a model, find the place where it stops agreeing with the thing it stands for. Compare two equal steps in filling pressure and see whether the second buys less than the first.',
      ],
      readout: () => {
        const at = (x: number) => run({ preload: x }).strokeVolume;
        return [
          { label: '4 → 8 mmHg', value: `+${(at(8) - at(4)).toFixed(0)} mL`, hint: 'The first step' },
          { label: '8 → 12 mmHg', value: `+${(at(12) - at(8)).toFixed(0)} mL`, hint: 'The second, equal step' },
          { label: 'End-diastolic volume at 12 mmHg', value: `${run({ preload: 12 }).edv.toFixed(0)} mL`, hint: 'Already a dilated ventricle' },
        ];
      },
      question: {
        kind: 'choice',
        prompt: 'In this model, the second equal step in filling pressure buys —',
        choices: [
          { id: 'less', label: 'less than the first, as a real ventricle would' },
          { id: 'same', label: 'exactly the same as the first' },
          { id: 'more', label: 'more than the first' },
        ],
        resolve: () => {
          const at = (x: number) => run({ preload: x }).strokeVolume;
          const first = at(8) - at(4);
          const second = at(12) - at(8);
          if (second > first * 1.05) return { choiceId: 'more' };
          if (second < first * 0.95) return { choiceId: 'less' };
          return { choiceId: 'same' };
        },
        because:
          'Exactly the same — and a real heart does not behave like that. The model fills the ventricle along a straight line, so volume is simply the filling pressure divided by a fixed stiffness and Starling never flattens. A real relaxed ventricle is an exponential spring, not a linear one. Everything this lesson says about the directions of preload, afterload and contractility holds; the shape of the far end of the Starling curve does not, and that is a limit to carry with you rather than a bug to work around.',
      },
    },
    {
      id: 'afterload',
      title: 'Afterload: what it has to push against',
      body: [
        'Afterload is the load the ventricle meets once the aortic valve opens. Raise the systemic resistance and the pressure the ventricle has to beat before it can eject anything goes up with it.',
        'This is where intuition usually goes wrong, so predict the direction first.',
      ],
      setup: {
        simulatorId: 'cardiac-cycle',
        path: '#/simulators/cardiac-cycle',
        params: { ...standard, svr: 2.2 } as unknown as Record<string, number>,
        label: 'Open with the resistance doubled',
      },
      question: {
        kind: 'choice',
        prompt: 'Systemic vascular resistance doubles and nothing else changes. The stroke volume —',
        choices: [
          { id: 'up', label: 'rises, because the pressure is higher' },
          { id: 'flat', label: 'does not change, because the heart compensates' },
          { id: 'down', label: 'falls, because less gets out against the higher pressure' },
        ],
        resolve: () => {
          const base = run().strokeVolume;
          const loaded = run({ svr: 2.2 }).strokeVolume;
          if (loaded > base * 1.03) return { choiceId: 'up' };
          if (loaded < base * 0.97) return { choiceId: 'down' };
          return { choiceId: 'flat' };
        },
        because:
          'A higher pressure is not a stronger heart — it is a heavier load. The ventricle cannot eject as far against it, so it stops sooner and leaves more behind. Blood pressure went up and output went down at the same time, which is why blood pressure is a poor substitute for cardiac output.',
      },
    },
    {
      id: 'afterload-esv',
      title: 'Where the extra blood went',
      body: [
        'If less left the ventricle, it is still in there. Look at the left-hand corner of the loop — the end-systolic volume — rather than the width.',
      ],
      question: {
        kind: 'value',
        prompt: 'With the resistance doubled, how much blood is left in the ventricle at the end of systole, in mL?',
        unit: 'mL',
        tolerance: 0.15,
        resolve: () => ({ value: run({ svr: 2.2 }).esv }),
        because:
          'The residual volume climbs. Nothing was lost; it simply did not get out. In a failing heart this is where the trouble starts, and it is why reducing afterload — an ACE inhibitor, say — raises output without touching the muscle at all.',
      },
    },
    {
      id: 'contractility',
      title: 'Contractility: the only one that is about the muscle',
      body: [
        'Preload and afterload are both about the circulation the heart is plumbed into. Contractility is the heart itself — how hard the muscle squeezes for a given amount of stretch.',
        'In the model it is the end-systolic elastance, and on the loop it is the slope of the line the top-left corner has to land on. Steepen that line and the corner slides down and left.',
      ],
      setup: {
        simulatorId: 'cardiac-cycle',
        path: '#/simulators/cardiac-cycle',
        params: { ...standard, emax: 1.0 } as unknown as Record<string, number>,
        label: 'Open a failing ventricle',
      },
      question: {
        kind: 'value',
        prompt:
          'Contractility falls from 2.3 to 1.0 mmHg/mL — a failing ventricle. What is the ejection fraction now, as a percentage?',
        unit: '%',
        tolerance: 0.2,
        resolve: () => ({ value: run({ emax: 1.0 }).ejectionFraction }),
        because:
          'This is the one that makes the heart worse rather than differently loaded. Note that the ventricle also ends up bigger: a weak ventricle dilates, and a dilated ventricle is partly Starling trying to make up the difference.',
      },
    },
    {
      id: 'telling-apart',
      title: 'Telling them apart',
      body: [
        'Here is the point of the whole lesson. All three of these can present with a low stroke volume, and the loop tells you which one you are looking at without any other information.',
      ],
      readout: () => {
        const base = run();
        const pre = run({ preload: 4 });
        const after = run({ svr: 2.2 });
        const contract = run({ emax: 1.0 });
        const row = (label: string, s: typeof base, hint: string) => ({
          label,
          value: `SV ${s.strokeVolume.toFixed(0)} · EDV ${s.edv.toFixed(0)} · ESV ${s.esv.toFixed(0)} · EF ${s.ejectionFraction.toFixed(0)}%`,
          hint,
        });
        return [
          row('Healthy', base, 'What normal looks like'),
          row('Low preload', pre, 'Everything is smaller. The ventricle never filled'),
          row('High afterload', after, 'Fills normally, empties badly, pressure high'),
          row('Low contractility', contract, 'Fills more than normal and still empties badly'),
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          'A patient has a low stroke volume. Their ventricle is filling to a larger volume than normal and the blood pressure is not high. Which is it?',
        choices: [
          { id: 'preload', label: 'Too little preload' },
          { id: 'afterload', label: 'Too much afterload' },
          { id: 'contractility', label: 'Poor contractility' },
        ],
        resolve: () => {
          // Decided by the model, not asserted: of the three, pick the one
          // whose loop actually has a raised end-diastolic volume and a
          // mean pressure that is not high.
          const base = run();
          const candidates = [
            { id: 'preload', s: run({ preload: 4 }) },
            { id: 'afterload', s: run({ svr: 2.2 }) },
            { id: 'contractility', s: run({ emax: 1.0 }) },
          ];
          const match = candidates.find(
            (c) =>
              c.s.strokeVolume < base.strokeVolume &&
              c.s.edv > base.edv &&
              c.s.meanArterial <= base.meanArterial * 1.1,
          );
          return { choiceId: match?.id ?? 'contractility' };
        },
        because:
          'A big ventricle rules out low preload, which makes everything small. A normal blood pressure rules out high afterload, which raises it. What is left is a muscle that is not squeezing well — and you worked that out from the shape of one loop.',
      },
    },
  ],
};

export default lesson;
