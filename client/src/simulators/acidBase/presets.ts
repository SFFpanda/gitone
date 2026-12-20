import type { AcidBaseParams } from '../../engine/models/acidBase';

export interface Preset {
  id: string;
  name: string;
  note: string;
  params: AcidBaseParams;
}

export const standard: AcidBaseParams = {
  pco2: 40,
  bicarbonate: 24,
  sodium: 140,
  chloride: 104,
  albumin: 4,
  chronic: false,
};

export const presets: Preset[] = [
  {
    id: 'normal',
    name: 'Normal',
    note: 'pH 7.40 on a PCO₂ of 40 and a bicarbonate of 24. Remember the ratio, not the numbers: it is 20 parts bicarbonate to 1 part dissolved CO₂ that fixes the pH.',
    params: standard,
  },
  {
    id: 'dka',
    name: 'Ketoacidosis',
    note: 'Ketoacids have eaten the bicarbonate and opened the anion gap wide. The patient is breathing hard — that is Kussmaul respiration — and has blown the CO₂ down to exactly where Winter\u2019s formula predicts.',
    params: { ...standard, pco2: 22, bicarbonate: 8, chloride: 96 },
  },
  {
    id: 'lactic',
    name: 'Lactic acidosis, tiring',
    note: 'The same size of acidosis, but the patient has stopped compensating. A PCO₂ of 40 looks reassuringly normal and is the most dangerous number on the sheet: it means a second, respiratory acidosis on top.',
    params: { ...standard, pco2: 40, bicarbonate: 10, chloride: 100 },
  },
  {
    id: 'diarrhoea',
    name: 'Diarrhoea',
    note: 'Bicarbonate is lost through the gut and the kidney holds chloride to replace it, so the gap stays normal. Same pH as a ketoacidosis, completely different cause and treatment.',
    params: { ...standard, pco2: 30, bicarbonate: 15, chloride: 115 },
  },
  {
    id: 'copd',
    name: 'COPD, chronic',
    note: 'Days of CO₂ retention have given the kidney time to retain bicarbonate, so the pH is nearly back to normal at a PCO₂ of 70. Chloride falls as bicarbonate rises.',
    params: { ...standard, pco2: 70, bicarbonate: 34, chloride: 94, chronic: true },
  },
  {
    id: 'acute-resp',
    name: 'Acute CO₂ retention',
    note: 'The same PCO₂, but it happened in minutes — an opioid overdose, say. The kidney has not had time to do anything, so the pH is dangerous.',
    params: { ...standard, pco2: 70, bicarbonate: 26 },
  },
  {
    id: 'panic',
    name: 'Hyperventilation',
    note: 'Blowing off CO₂ faster than it is made. The pH climbs, and the tingling and spasm come from calcium binding to albumin as the blood turns alkaline.',
    params: { ...standard, pco2: 24, bicarbonate: 22 },
  },
  {
    id: 'vomiting',
    name: 'Vomiting',
    note: 'Litres of stomach acid lost. Bicarbonate rises, the base excess goes strongly positive, and chloride falls — this one is treated with saline, not with anything clever.',
    params: { ...standard, pco2: 48, bicarbonate: 38, chloride: 88 },
  },
  {
    id: 'hidden-gap',
    name: 'Hidden anion gap',
    note: 'A critically ill patient with an albumin of 1.5. The measured gap looks normal, but albumin is most of what makes the gap in the first place. Correct for it and the real gap is there.',
    params: { ...standard, pco2: 32, bicarbonate: 16, chloride: 110, albumin: 1.5 },
  },
];
