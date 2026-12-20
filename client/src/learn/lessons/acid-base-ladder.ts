import {
  NORMAL_PH,
  anionGapOf,
  phFrom,
  summarize,
  type AcidBaseParams,
} from '../../engine/models/acidBase';
import { standard } from '../../simulators/acidBase/presets';
import type { Lesson } from '../types';

const run = (patch: Partial<AcidBaseParams> = {}) => summarize({ ...standard, ...patch });

/** A diabetic ketoacidosis gas: acid made, bicarbonate consumed, breathing hard. */
const DKA: Partial<AcidBaseParams> = { bicarbonate: 8, pco2: 20, chloride: 100, sodium: 140 };
/** Diarrhoea: the same bicarbonate loss, but out of the gut, with chloride retained. */
const DIARRHOEA: Partial<AcidBaseParams> = { bicarbonate: 14, pco2: 29, chloride: 116, sodium: 140 };
/** Chronic CO2 retention, kidneys given time to answer. */
const COPD: Partial<AcidBaseParams> = { pco2: 65, bicarbonate: 33, chronic: true };

const lesson: Lesson = {
  id: 'acid-base-ladder',
  title: 'Reading a blood gas in four steps',
  system: 'Kidney and acid–base',
  blurb:
    'Blood gases look like a memory test and are not. Four questions, asked in order, will name almost any disorder — and the fourth one catches the case the first three miss.',
  minutes: 20,
  simulators: ['acidbase'],
  takeaway:
    'pH names the direction, the two numbers name the cause, the expected compensation says whether there is more than one disorder, and the anion gap says what kind of acid.',
  steps: [
    {
      id: 'equation',
      title: 'One equation holds it all up',
      body: [
        'Henderson–Hasselbalch is the whole of acid–base chemistry on one line: pH is set by the ratio of bicarbonate to dissolved carbon dioxide, not by either on its own.',
        'That ratio is the reason two patients with completely different chemistry can have the same pH, and the reason a normal pH does not mean nothing is wrong. Change both numbers in the same direction and the pH does not move.',
      ],
      setup: {
        simulatorId: 'acid-base',
        path: '#/simulators/acid-base',
        params: { ...standard } as unknown as Record<string, number | boolean>,
        label: 'Open a normal gas',
      },
      readout: () => [
        { label: 'Normal', value: `pH ${phFrom(24, 40).toFixed(2)}`, hint: 'Bicarbonate 24, PCO₂ 40' },
        { label: 'Both halved', value: `pH ${phFrom(12, 20).toFixed(2)}`, hint: 'Bicarbonate 12, PCO₂ 20 — the same ratio' },
        { label: 'Both raised', value: `pH ${phFrom(36, 60).toFixed(2)}`, hint: 'Bicarbonate 36, PCO₂ 60 — also the same ratio' },
        { label: 'Bicarbonate alone halved', value: `pH ${phFrom(12, 40).toFixed(2)}`, hint: 'Now the ratio has moved' },
      ],
      question: {
        kind: 'choice',
        prompt:
          'Two patients both have a pH of 7.40. One has a bicarbonate of 24 and a PCO₂ of 40; the other has 12 and 20. What can you say?',
        choices: [
          { id: 'same', label: 'They are in the same state' },
          { id: 'different', label: 'They have the same pH and very different chemistry' },
          { id: 'impossible', label: 'The second one is impossible' },
        ],
        resolve: () => {
          const a = phFrom(24, 40);
          const b = phFrom(12, 20);
          return { choiceId: Math.abs(a - b) < 0.02 ? 'different' : 'same' };
        },
        because:
          'The same pH, by the same ratio, out of two completely different sets of numbers. The second patient has lost half their buffer and is breathing hard to hide it. A pH on its own tells you almost nothing, which is why reading a gas has to start somewhere else.',
      },
    },
    {
      id: 'step-one',
      title: 'Step one: which way is the pH off?',
      body: [
        'Always the pH first, and only for its direction. Below 7.35 is an acidosis, above 7.45 an alkalosis. No cause yet — just which side.',
        'The point of going first is that it settles which disorder is the primary one. A patient can have both an acidosis and an alkalosis at once, and the pH tells you which is winning.',
      ],
      setup: {
        simulatorId: 'acid-base',
        path: '#/simulators/acid-base',
        params: { ...standard, ...DKA } as unknown as Record<string, number | boolean>,
        label: 'Open the case this lesson works through',
      },
      readout: () => {
        const s = run(DKA);
        return [
          { label: 'pH', value: s.ph.toFixed(2), hint: `Normal ${NORMAL_PH.toFixed(2)}` },
          { label: 'PCO₂', value: '20 mmHg', hint: 'Normal 40' },
          { label: 'Bicarbonate', value: '8 mmol/L', hint: 'Normal 24' },
          { label: 'Base excess', value: `${s.baseExcess.toFixed(0)} mmol/L`, hint: 'How much buffer is missing' },
        ];
      },
    },
    {
      id: 'step-two',
      title: 'Step two: which number explains it?',
      body: [
        'Now look at the two numbers that set the ratio and ask which of them has moved in the direction that would cause the pH you just found.',
        'An acidosis needs either a low bicarbonate or a high PCO₂. In this gas both are low — so the low bicarbonate is the cause, and the low PCO₂ must be a response to it rather than the problem.',
      ],
      question: {
        kind: 'choice',
        prompt: 'In this gas — pH 7.22, PCO₂ 20, bicarbonate 8 — the primary disorder is:',
        choices: [
          { id: 'metabolic acidosis', label: 'Metabolic acidosis' },
          { id: 'respiratory acidosis', label: 'Respiratory acidosis' },
          { id: 'metabolic alkalosis', label: 'Metabolic alkalosis' },
          { id: 'respiratory alkalosis', label: 'Respiratory alkalosis' },
        ],
        resolve: () => ({ choiceId: run(DKA).primary }),
        because:
          'A low PCO₂ pushes the pH up, so it cannot be what made this patient acidotic. Only the bicarbonate can. Whenever both numbers are low, or both high, the one pulling the wrong way is the compensation.',
      },
    },
    {
      id: 'step-three',
      title: 'Step three: is the compensation what you would expect?',
      body: [
        'Compensation is predictable. For a metabolic acidosis, Winter\u2019s formula says the PCO₂ should fall to about one and a half times the bicarbonate plus eight — and if it has not, something else is going on as well.',
        'This is the step people skip, and it is the one that finds the second disorder.',
      ],
      readout: () => {
        const s = run(DKA);
        const e = s.expected;
        return [
          { label: 'Expected PCO₂', value: e ? `${e.low.toFixed(0)}–${e.high.toFixed(0)} mmHg` : '—', hint: e?.label ?? '' },
          { label: 'Actual PCO₂', value: e ? `${e.actual.toFixed(0)} mmHg` : '—', hint: 'What the patient is doing' },
          { label: 'Verdict', value: s.compensation, hint: 'Appropriate, incomplete, overshooting, or a second disorder' },
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          'Take the same patient and put their PCO₂ at 38 instead of 20 — they are tiring, or have been sedated. What does the compensation check say?',
        choices: [
          { id: 'appropriate', label: 'Appropriate' },
          { id: 'incomplete', label: 'Incomplete' },
          { id: 'a second disorder', label: 'A second disorder' },
          { id: 'overshooting', label: 'Overshooting' },
        ],
        resolve: () => ({ choiceId: run({ ...DKA, pco2: 38 }).compensation }),
        because:
          'A PCO₂ of 38 looks perfectly normal and is dangerously wrong in this patient. They should be blowing it down to about twenty; a normal value means the respiratory compensation has failed, and there is now a respiratory acidosis on top of the metabolic one. A tiring patient in ketoacidosis has a normal PCO₂ shortly before they stop breathing — which is why this step exists.',
      },
    },
    {
      id: 'step-four',
      title: 'Step four: what kind of acid?',
      body: [
        'For a metabolic acidosis there is one more question. The anion gap asks whether the bicarbonate was consumed by an acid that brought its own unmeasured anion — ketones, lactate, a poison — or simply lost, with chloride taking its place.',
        'Two patients can lose exactly the same amount of bicarbonate for entirely different reasons, and this is the number that separates them.',
      ],
      readout: () => {
        const dka = run(DKA);
        const gut = run(DIARRHOEA);
        return [
          { label: 'Ketoacidosis', value: `gap ${dka.anionGap.toFixed(0)} · ${dka.primary}`, hint: 'Chloride 100 — acid added' },
          { label: 'Diarrhoea', value: `gap ${gut.anionGap.toFixed(0)} · ${gut.primary}`, hint: 'Chloride 116 — bicarbonate lost' },
          { label: 'Normal gap', value: `${anionGapOf(standard).toFixed(0)} mmol/L`, hint: 'Around 8–12' },
        ];
      },
      question: {
        kind: 'value',
        prompt:
          'The diarrhoea patient has lost bicarbonate from the gut and retained chloride instead. What is their anion gap, in mmol/L?',
        unit: 'mmol/L',
        tolerance: 0.25,
        resolve: () => ({ value: run(DIARRHOEA).anionGap }),
        because:
          'Normal. Nothing unmeasured was added — a bicarbonate ion left and a chloride ion took its place, so the books still balance. The ketoacidotic patient\u2019s gap is wide, because the ketone anion is in the blood and the panel does not measure it. Same pH, same direction, same organ system, and the gap is what tells you to look for a poison rather than a stoma.',
      },
    },
    {
      id: 'albumin',
      title: 'The trap in step four',
      body: [
        'Most of the normal anion gap is albumin, which is negatively charged. A sick patient with a low albumin therefore starts with a smaller gap — and a raised one can be hidden inside an apparently normal number.',
      ],
      question: {
        kind: 'choice',
        prompt:
          'A patient with an albumin of 2.0 g/dL has an anion gap of 12, which looks normal. Once corrected for the albumin, it is —',
        choices: [
          { id: 'same', label: 'still about 12' },
          { id: 'higher', label: 'meaningfully higher' },
          { id: 'lower', label: 'lower' },
        ],
        resolve: () => {
          const sick = { ...standard, albumin: 2, bicarbonate: 16, chloride: 112, sodium: 140 };
          const s = summarize(sick);
          if (s.correctedAnionGap > s.anionGap + 1) return { choiceId: 'higher' };
          if (s.correctedAnionGap < s.anionGap - 1) return { choiceId: 'lower' };
          return { choiceId: 'same' };
        },
        because:
          'Higher — roughly two and a half points for every gram per decilitre of albumin missing. The acid was always there; the thing that normally makes up the gap had gone, so it was hidden. In a critically ill patient, who is exactly the patient most likely to have a low albumin, an uncorrected gap is the one most likely to mislead you.',
      },
    },
    {
      id: 'chronic',
      title: 'Time changes the answer',
      body: [
        'One last thing the four steps need: how long the disorder has been there. The kidney takes days to answer a respiratory problem, so the same PCO₂ means something different on day one and in year ten.',
      ],
      setup: {
        simulatorId: 'acid-base',
        path: '#/simulators/acid-base',
        params: { ...standard, ...COPD } as unknown as Record<string, number | boolean>,
        label: 'Open a chronic CO₂ retainer',
      },
      readout: () => {
        const acute = run({ pco2: 65, bicarbonate: 33, chronic: false });
        const chronic = run(COPD);
        return [
          { label: 'Treated as acute', value: `pH ${acute.ph.toFixed(2)} · ${acute.compensation}`, hint: 'The kidney has had no time' },
          { label: 'Treated as chronic', value: `pH ${chronic.ph.toFixed(2)} · ${chronic.compensation}`, hint: 'Days of renal retention' },
        ];
      },
      question: {
        kind: 'choice',
        prompt:
          'Identical numbers — PCO₂ 65, bicarbonate 33 — read once as acute and once as chronic. The compensation verdict is:',
        choices: [
          { id: 'same', label: 'the same either way' },
          { id: 'different', label: 'different, because the expected bicarbonate depends on the duration' },
        ],
        resolve: () => {
          const a = run({ pco2: 65, bicarbonate: 33, chronic: false }).compensation;
          const c = run(COPD).compensation;
          return { choiceId: a === c ? 'same' : 'different' };
        },
        because:
          'Different. A bicarbonate of 33 is far more than a kidney could manage in an hour, so as an acute picture it does not add up and you should be looking for a second, metabolic problem. Over weeks it is exactly what you would expect. The gas does not carry the history; you have to bring it.',
      },
    },
  ],
};

export default lesson;
