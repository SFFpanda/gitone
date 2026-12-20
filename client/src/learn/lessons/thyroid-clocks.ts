import {
  FT4_RANGE,
  T4_HALFLIFE,
  TSH_HALFLIFE,
  TSH_RANGE,
  equilibrate,
  simulateThyroid,
  summarize,
  type ThyroidParams,
} from '../../engine/models/thyroid';
import { standard } from '../../simulators/thyroid/presets';
import type { Lesson } from '../types';

const run = (patch: Partial<ThyroidParams> = {}) => summarize({ ...standard, ...patch });

/** Most of the gland destroyed, untreated — where a treatment lesson starts. */
const HYPO: Partial<ThyroidParams> = { thyroidCapacity: 0.15 };
const TREATED: Partial<ThyroidParams> = { thyroidCapacity: 0.15, levothyroxine: 112 };

/** The patient as they were before treatment, so the clock starts there. */
const untreated = () => equilibrate({ ...standard, ...HYPO });

const at = (day: number, patch: Partial<ThyroidParams>) => {
  const trace = simulateThyroid({ ...standard, ...patch }, 180, untreated());
  return trace.find((x) => x.t >= day) ?? trace[trace.length - 1];
};

const lesson: Lesson = {
  id: 'thyroid-clocks',
  title: 'Why a thyroid test is booked six weeks out',
  system: 'Hormones and metabolism',
  blurb:
    'Three hormones in one feedback loop, running on three clocks that differ by a factor of two hundred. Almost every confusing thing about thyroid testing comes from that mismatch.',
  minutes: 15,
  simulators: ['thyroid'],
  takeaway:
    'TSH is the fastest signal about the slowest hormone. It moves first, it finishes last, and checking it early will have you changing a dose that was already right.',
  steps: [
    {
      id: 'clocks',
      title: 'Three clocks',
      body: [
        'The axis is a straightforward negative feedback loop: the pituitary makes TSH, TSH drives the thyroid to make T4, T4 turns the pituitary down. What makes it awkward is that the three hormones turn over at wildly different speeds.',
        'Look at the half-lives before anything else. Everything else in this lesson follows from them.',
      ],
      setup: {
        simulatorId: 'thyroid',
        path: '#/simulators/thyroid',
        params: { ...standard } as unknown as Record<string, number>,
        label: 'Open a healthy axis',
      },
      readout: () => [
        { label: 'TSH half-life', value: `${(TSH_HALFLIFE * 24).toFixed(0)} hour`, hint: 'The thing the clinic measures' },
        { label: 'T3 half-life', value: '1 day', hint: 'The active hormone' },
        { label: 'T4 half-life', value: `${T4_HALFLIFE} days`, hint: 'The one the gland mostly makes — and the one you prescribe' },
        { label: 'Ratio', value: `${(T4_HALFLIFE / TSH_HALFLIFE).toFixed(0)}×`, hint: 'Between the fastest and the slowest' },
      ],
    },
    {
      id: 'sensitive',
      title: 'Why TSH is the screening test',
      body: [
        'The feedback curve is steep. A small fall in T4 produces a large rise in TSH, which is what makes TSH the most sensitive test in the panel — it leaves its reference range long before the hormone it is reporting on leaves its own.',
        'Drag the thyroid capacity down slowly in the simulator and watch which number goes abnormal first.',
      ],
      setup: {
        simulatorId: 'thyroid',
        path: '#/simulators/thyroid',
        params: { ...standard, thyroidCapacity: 0.4 } as unknown as Record<string, number>,
        label: 'Open an early Hashimoto patient',
      },
      readout: () => {
        const s = run({ thyroidCapacity: 0.4 });
        return [
          { label: 'TSH', value: `${s.tsh.toFixed(1)} mU/L`, hint: `Reference ${TSH_RANGE[0]}–${TSH_RANGE[1]}` },
          { label: 'Free T4', value: `${s.freeT4.toFixed(1)} pmol/L`, hint: `Reference ${FT4_RANGE[0]}–${FT4_RANGE[1]}` },
          { label: 'Diagnosis', value: s.diagnosis, hint: 'From the pattern, never from one number' },
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          'This patient has lost most of their thyroid and their free T4 is still inside the reference range. What is this called?',
        choices: [
          { id: 'euthyroid', label: 'Normal — the T4 is in range' },
          { id: 'subclinical hypothyroidism', label: 'Subclinical hypothyroidism' },
          { id: 'primary hypothyroidism', label: 'Primary hypothyroidism' },
          { id: 'central hypothyroidism', label: 'Central hypothyroidism' },
        ],
        resolve: () => ({ choiceId: run({ thyroidCapacity: 0.4 }).diagnosis }),
        because:
          'The gland is failing and the pituitary is shouting loudly enough to keep the T4 normal. That gap — an abnormal TSH with normal thyroid hormones — is the earliest detectable stage of the disease, and it only exists because the feedback is steep enough to amplify a small deficit into an obvious signal.',
      },
    },
    {
      id: 'treat',
      title: 'Start treatment and start a clock',
      body: [
        'Now take a patient whose gland is mostly gone and give them a full replacement dose of levothyroxine. The question is not whether the dose is right — it is when you are allowed to find out.',
        'The readout follows the same patient day by day from the moment the tablet is started.',
      ],
      setup: {
        simulatorId: 'thyroid',
        path: '#/simulators/thyroid',
        params: { ...standard, ...TREATED } as unknown as Record<string, number>,
        label: 'Open the treated patient',
      },
      readout: () => {
        const settled = run(TREATED);
        return [
          { label: 'Day 7', value: `TSH ${at(7, TREATED).tsh.toFixed(1)} · T4 ${at(7, TREATED).freeT4.toFixed(1)}`, hint: 'One week in' },
          { label: 'Day 21', value: `TSH ${at(21, TREATED).tsh.toFixed(1)} · T4 ${at(21, TREATED).freeT4.toFixed(1)}`, hint: 'Three weeks' },
          { label: 'Day 42', value: `TSH ${at(42, TREATED).tsh.toFixed(1)} · T4 ${at(42, TREATED).freeT4.toFixed(1)}`, hint: 'Six weeks — when the test is booked' },
          { label: 'Settled', value: `TSH ${settled.tsh.toFixed(1)} · T4 ${settled.freeT4.toFixed(1)}`, hint: 'Where it eventually lands' },
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          'At one week this patient\u2019s TSH is still around 3, near the top of the reference range. On that result, is the dose too low?',
        choices: [
          { id: 'low', label: 'Yes — raise it' },
          { id: 'right', label: 'No — the dose is right and has not finished arriving' },
          { id: 'high', label: 'No — it is already too high' },
        ],
        resolve: () => {
          // Resolved by asking where this same dose finally settles, which
          // is the question the one-week result cannot answer.
          const settled = run(TREATED);
          if (settled.tsh > TSH_RANGE[1]) return { choiceId: 'low' };
          if (settled.tsh < TSH_RANGE[0]) return { choiceId: 'high' };
          return { choiceId: 'right' };
        },
        because:
          'This dose lands the patient squarely in range — but not for another month. At one week the T4 is only about three-quarters of the way there and the TSH has only come down as far as the T4 has let it. Act on that result and you raise a dose that was already correct, and the patient comes back overtreated. The number is not wrong; it is unfinished.',
      },
    },
    {
      id: 'six-weeks',
      title: 'Where six weeks comes from',
      body: [
        'The interval is not a convention. T4 has a half-life of a week, and any first-order system takes about five half-lives to finish arriving somewhere new. Five sevens is thirty-five days, rounded up to the next clinic appointment.',
        'The model is told none of that — it only knows the half-life, and the waiting time falls out of the arithmetic. Predict it for this patient before you look, and then read why the answer is shorter than thirty-five days.',
      ],
      question: {
        kind: 'value',
        prompt:
          'Starting treatment in this patient, how many days does the free T4 take to come within 5% of where it finally settles?',
        unit: 'days',
        tolerance: 0.3,
        resolve: () => ({ value: summarize({ ...standard, ...TREATED }, untreated()).timeToSteady }),
        because:
          'Around twenty days — about three half-lives, not five. The five-half-life figure assumes you are starting from nothing, and this patient was not: their failing gland was still making some T4, so there was less distance to cover. Six weeks is the rule because it is long enough for the worst case, the patient starting from zero. Any dose change restarts the same clock, which is why a patient who has had three dose changes in six weeks has had no useful blood test at all.',
      },
    },
    {
      id: 'graves',
      title: 'When the signal stops meaning anything',
      body: [
        'In Graves\u2019 disease an antibody binds the TSH receptor and drives the gland directly. The pituitary does what it should — it switches off completely — and the gland carries on, because nothing is listening to the pituitary any more.',
        'The loop is open. Predict what happens if you then destroy the pituitary signal entirely.',
      ],
      setup: {
        simulatorId: 'thyroid',
        path: '#/simulators/thyroid',
        params: { ...standard, tshReceptorAntibody: 1.2 } as unknown as Record<string, number>,
        label: "Open a Graves' patient",
      },
      readout: () => {
        const graves = run({ tshReceptorAntibody: 1.2 });
        const noPituitary = run({ tshReceptorAntibody: 1.2, pituitaryFunction: 0 });
        return [
          { label: "Graves'", value: `TSH ${graves.tsh.toFixed(2)} · T4 ${graves.freeT4.toFixed(1)}`, hint: 'Pituitary suppressed, gland driven' },
          { label: 'With no pituitary at all', value: `TSH ${noPituitary.tsh.toFixed(2)} · T4 ${noPituitary.freeT4.toFixed(1)}`, hint: 'The same T4' },
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          "In a Graves' patient, turning the pituitary off completely changes the free T4 by:",
        choices: [
          { id: 'none', label: 'almost nothing' },
          { id: 'down', label: 'a large fall' },
          { id: 'up', label: 'a large rise' },
        ],
        resolve: () => {
          const withP = run({ tshReceptorAntibody: 1.2 }).freeT4;
          const without = run({ tshReceptorAntibody: 1.2, pituitaryFunction: 0 }).freeT4;
          const change = (without - withP) / withP;
          if (change < -0.1) return { choiceId: 'down' };
          if (change > 0.1) return { choiceId: 'up' };
          return { choiceId: 'none' };
        },
        because:
          'Nothing, because the pituitary had already stopped and the antibody never cared. This is why TSH is useless for following treatment in Graves\u2019 disease: it stays suppressed for months after the hormones have been brought back into range, and a clinician steering by it will keep increasing a blocking drug they should be reducing.',
      },
    },
    {
      id: 'central',
      title: 'The one case where the screening test lies',
      body: [
        'Every argument for TSH as the screening test assumes the pituitary is working. If the pituitary itself is the problem, the whole logic inverts — and the trap is that a low TSH normally suggests too much thyroid hormone, while here it sits beside far too little.',
      ],
      setup: {
        simulatorId: 'thyroid',
        path: '#/simulators/thyroid',
        params: { ...standard, pituitaryFunction: 0.02 } as unknown as Record<string, number>,
        label: 'Open a pituitary failure',
      },
      question: {
        kind: 'choice',
        prompt:
          'A patient has a frankly low free T4 and a TSH of about 0.5 — unremarkable on its own. This is:',
        choices: [
          { id: 'euthyroid', label: 'Normal' },
          { id: 'primary hypothyroidism', label: 'Primary hypothyroidism' },
          { id: 'central hypothyroidism', label: 'Central hypothyroidism' },
          { id: 'non-thyroidal illness', label: 'Non-thyroidal illness' },
        ],
        resolve: () => ({ choiceId: run({ pituitaryFunction: 0.02 }).diagnosis }),
        because:
          'The pituitary cannot raise a TSH, so the one test that should have screamed sits quietly in the middle of its range while the patient is profoundly hypothyroid. A TSH-only screen misses this entirely — which is the argument for measuring free T4 alongside it in anyone with pituitary disease, head injury or unexplained fatigue with a flat TSH.',
      },
    },
  ],
};

export default lesson;
