import { saturation, p50, summarize, type OxygenParams } from '../../engine/models/oxygen';
import { standard } from '../../simulators/oxygen/presets';
import type { Lesson } from '../types';

const run = (patch: Partial<OxygenParams> = {}) => summarize({ ...standard, ...patch });
const satAt = (po2: number, patch: Partial<OxygenParams> = {}) =>
  saturation(po2, p50({ ...standard, ...patch }));

const lesson: Lesson = {
  id: 'oxygen-delivery',
  title: 'Why the oxygen curve is an S',
  system: 'Lungs',
  blurb:
    'A sigmoid is an odd shape for a carrier molecule to have. Everything useful about oxygen transport comes out of that shape — and out of the fact that saturation is not the same thing as delivery.',
  minutes: 15,
  simulators: ['o2'],
  takeaway:
    'The flat top makes the lungs forgiving and the steep middle makes the tissues easy to supply. Saturation tells you about the lung; content and delivery tell you whether the tissues are getting anything.',
  steps: [
    {
      id: 'flat-top',
      title: 'The flat top is a safety margin',
      body: [
        'Start at the top of the curve, where arterial blood sits. An alveolar oxygen tension of about 100 mmHg saturates haemoglobin almost completely — and so does a considerably worse one.',
        'That flatness is not a detail. It is why a healthy person can go up a mountain, or have mild lung disease, and stay pink.',
      ],
      setup: {
        simulatorId: 'oxygen-curve',
        path: '#/simulators/oxygen-curve',
        params: { ...standard } as unknown as Record<string, number>,
        label: 'Open the curve at room air',
      },
      readout: () => [
        { label: 'Saturation at 100 mmHg', value: `${satAt(100).toFixed(1)}%`, hint: 'Normal arterial blood' },
        { label: 'Saturation at 80 mmHg', value: `${satAt(80).toFixed(1)}%`, hint: 'A fifth less pressure' },
        { label: 'Saturation at 60 mmHg', value: `${satAt(60).toFixed(1)}%`, hint: 'The knee of the curve' },
        { label: 'Saturation at 40 mmHg', value: `${satAt(40).toFixed(1)}%`, hint: 'Mixed venous blood' },
      ],
      question: {
        kind: 'value',
        prompt:
          'The oxygen tension falls from 100 to 80 mmHg — a fifth of the pressure gone. How many percentage points of saturation are lost?',
        unit: 'points',
        tolerance: 0.35,
        resolve: () => ({ value: satAt(100) - satAt(80) }),
        because:
          'Almost nothing. Haemoglobin was already nearly full, so there was very little left to lose. This is the flat top doing its job — and the trap in it is that a saturation probe will keep reading 95% while the lung quietly deteriorates. The saturation only starts to move once the tension has fallen a long way.',
      },
    },
    {
      id: 'knee',
      title: 'And then it falls off a cliff',
      body: [
        'Keep going down. Below about 60 mmHg the curve turns the corner and saturation starts to drop fast — the same twenty millimetres of pressure now costs far more than it did at the top.',
        'This is why 60 mmHg, or a saturation near 90%, is the number that appears in every oxygen-therapy guideline. It is not an arbitrary threshold; it is where the curve bends.',
      ],
      question: {
        kind: 'choice',
        prompt:
          'Twenty mmHg lost from 100 costs very little saturation. Twenty lost from 60 costs —',
        choices: [
          { id: 'less', label: 'less, because there is less oxygen to lose' },
          { id: 'same', label: 'about the same' },
          { id: 'more', label: 'several times more' },
        ],
        resolve: () => {
          const top = satAt(100) - satAt(80);
          const knee = satAt(60) - satAt(40);
          if (knee > top * 2) return { choiceId: 'more' };
          if (knee < top * 0.8) return { choiceId: 'less' };
          return { choiceId: 'same' };
        },
        because:
          'Several times more. The same drop in pressure that was harmless at the top of the curve is dangerous below the knee, and a patient sliding down the steep part gets worse much faster than the earlier part of their chart suggested they would.',
      },
    },
    {
      id: 'steep-middle',
      title: 'The steep part is how the tissues get fed',
      body: [
        'The curve is not steep by accident. Tissues sit around 40 mmHg, right on the steep part, and that is what lets them unload oxygen easily: a small fall in tension releases a large amount of oxygen.',
        'Compare arterial and venous blood in the readout. Only about a quarter of the oxygen carried is actually handed over at rest — the rest is reserve.',
      ],
      readout: () => {
        const s = run();
        return [
          { label: 'Arterial', value: `${s.arterialSat.toFixed(0)}% · ${s.arterialContent.toFixed(1)} mL/dL`, hint: 'Leaving the lung' },
          { label: 'Mixed venous', value: `${s.venousSat.toFixed(0)}% · ${s.venousContent.toFixed(1)} mL/dL`, hint: 'Coming back' },
          { label: 'Handed over', value: `${s.delivered.toFixed(1)} mL/dL`, hint: 'The difference — what the tissues took' },
          { label: 'Extraction', value: `${((s.delivered / s.arterialContent) * 100).toFixed(0)}%`, hint: 'Of what was carried. The rest is reserve' },
        ];
      },
    },
    {
      id: 'anaemia',
      title: 'Saturation is not delivery',
      body: [
        'Here is the single most useful thing on this page. Halve the haemoglobin and leave the lungs completely alone.',
        'Predict the saturation first, then the content.',
      ],
      setup: {
        simulatorId: 'oxygen-curve',
        path: '#/simulators/oxygen-curve',
        params: { ...standard, hemoglobin: 7.5 } as unknown as Record<string, number>,
        label: 'Open with the haemoglobin halved',
      },
      question: {
        kind: 'value',
        prompt: 'Haemoglobin falls from 15 to 7.5 g/dL. What is the arterial saturation now, as a percentage?',
        unit: '%',
        tolerance: 0.05,
        resolve: () => ({ value: run({ hemoglobin: 7.5 }).arterialSat }),
        because:
          'Unchanged. Saturation is the fraction of the haemoglobin present that is carrying oxygen — and if there is half as much haemoglobin, half of it is still full. A pulse oximeter cannot see anaemia at all.',
      },
    },
    {
      id: 'anaemia-content',
      title: 'What the oximeter could not see',
      body: [
        'Now look at the quantity that actually matters: how much oxygen is in a decilitre of that blood.',
        'The readout also shows where the body hides the problem. The tissues still need the same five millilitres per decilitre, so they take a far larger share of what arrives — and the blood coming back is much emptier than it should be.',
      ],
      readout: () => {
        const row = (label: string, hb: number) => {
          const s = run({ hemoglobin: hb });
          return {
            label,
            value: `sat ${s.arterialSat.toFixed(0)}% · content ${s.arterialContent.toFixed(1)} mL/dL · venous sat ${s.venousSat.toFixed(0)}%`,
            hint: `${hb} g/dL of haemoglobin`,
          };
        };
        return [row('Normal', 15), row('Moderate anaemia', 10), row('Haemoglobin halved', 7.5)];
      },
      question: {
        kind: 'value',
        prompt: 'With the haemoglobin halved, what is the arterial oxygen content, in mL per dL?',
        unit: 'mL/dL',
        tolerance: 0.15,
        resolve: () => ({ value: run({ hemoglobin: 7.5 }).arterialContent }),
        because:
          'Halved, near enough — the small amount dissolved in plasma is all that keeps it from being exactly half. A patient with a saturation of 97% can be carrying half the oxygen they should be, and the number on the monitor will never tell you. The one measurement that does give it away is the mixed venous saturation, which falls from about 72% to under 50% because the tissues are extracting a far larger share of a much smaller supply. That is why the intensive care unit measures it.',
      },
    },
    {
      id: 'carbon-monoxide',
      title: 'The same trick, more dangerous',
      body: [
        'Carbon monoxide takes haemoglobin out of service without removing it from the blood. A patient poisoned with it is not anaemic on a blood count and is not hypoxic on a blood gas.',
      ],
      setup: {
        simulatorId: 'oxygen-curve',
        path: '#/simulators/oxygen-curve',
        params: { ...standard, carboxy: 0.4 } as unknown as Record<string, number>,
        label: 'Open with 40% carboxyhaemoglobin',
      },
      question: {
        kind: 'choice',
        prompt:
          'With 40% of the haemoglobin bound to carbon monoxide, the oxygen content of arterial blood is —',
        choices: [
          { id: 'normal', label: 'normal, because the lungs are fine' },
          { id: 'low', label: 'substantially lower than normal' },
          { id: 'high', label: 'higher, because carbon monoxide binds so tightly' },
        ],
        resolve: () => {
          const base = run().arterialContent;
          const co = run({ carboxy: 0.4 }).arterialContent;
          if (co < base * 0.9) return { choiceId: 'low' };
          if (co > base * 1.1) return { choiceId: 'high' };
          return { choiceId: 'normal' };
        },
        because:
          'Substantially lower, and in a way that is almost invisible: the oxygen tension is normal, the haemoglobin count is normal, and an ordinary pulse oximeter reads carboxyhaemoglobin as though it were carrying oxygen. Only content gives it away.',
      },
    },
    {
      id: 'shifts',
      title: 'What moves the curve sideways',
      body: [
        'Four things shift the whole curve: pH, carbon dioxide, temperature and 2,3-BPG. The convention is P50, the tension at which haemoglobin is half full — higher P50 means the curve has moved right and oxygen is held less tightly.',
        'Notice where these four conditions all occur together.',
      ],
      readout: () => [
        { label: 'Normal', value: `P50 ${p50(standard).toFixed(1)} mmHg`, hint: 'pH 7.40, 37 °C, PCO₂ 40' },
        { label: 'Acidotic, pH 7.20', value: `P50 ${p50({ ...standard, ph: 7.2 }).toFixed(1)} mmHg`, hint: 'The Bohr effect' },
        { label: 'Febrile, 40 °C', value: `P50 ${p50({ ...standard, temp: 40 }).toFixed(1)} mmHg`, hint: 'Warm tissue' },
        { label: 'High CO₂, 60 mmHg', value: `P50 ${p50({ ...standard, pco2: 60 }).toFixed(1)} mmHg`, hint: 'Working tissue makes it' },
        { label: 'All three together', value: `P50 ${p50({ ...standard, ph: 7.2, temp: 40, pco2: 60 }).toFixed(1)} mmHg`, hint: 'Exercising muscle' },
      ],
      question: {
        kind: 'choice',
        prompt:
          'Acid, warmth and carbon dioxide all shift the curve the same way. Where in the body are all three found at once, and what does the shift do there?',
        choices: [
          { id: 'lung-hold', label: 'In the lung — it helps haemoglobin pick oxygen up' },
          { id: 'tissue-release', label: 'In exercising tissue — it helps haemoglobin let oxygen go' },
          { id: 'tissue-hold', label: 'In exercising tissue — it helps haemoglobin hold oxygen tighter' },
        ],
        resolve: () => {
          // Resolved from the model: does the combined shift raise P50
          // (less tightly held) or lower it?
          const shifted = p50({ ...standard, ph: 7.2, temp: 40, pco2: 60 });
          return { choiceId: shifted > p50(standard) ? 'tissue-release' : 'tissue-hold' };
        },
        because:
          'Exercising muscle is acidic, warm and full of carbon dioxide, and every one of those tells haemoglobin to let go. The tissue that needs oxygen most is the tissue that asks for it, in a chemical language, without anything having to coordinate it. The same mechanism runs backwards in the lung, where the blood cools, loses its carbon dioxide and picks oxygen up more readily.',
      },
    },
  ],
};

export default lesson;
