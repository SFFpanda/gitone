export interface SimulatorEntry {
  id: string;
  name: string;
  system: string;
  blurb: string;
  model: string;
  status: 'ready' | 'planned';
  path?: string;
}

/** The 15 simulators from the project plan. Built ones link to a page. */
export const simulators: SimulatorEntry[] = [
  { id: 'pk', name: 'Pharmacokinetics', system: 'Drugs', blurb: 'Dose, interval and half-life against the therapeutic window.', model: 'One-compartment model', status: 'ready', path: '#/simulators/pharmacokinetics' },
  { id: 'cardiac', name: 'Cardiac cycle', system: 'Heart and circulation', blurb: 'Animated heart with ECG, Wiggers diagram and pressure–volume loop.', model: 'Time-varying elastance', status: 'ready', path: '#/simulators/cardiac-cycle' },
  { id: 'baro', name: 'Blood pressure reflex', system: 'Heart and circulation', blurb: 'Hemorrhage and standing up, corrected by the baroreceptor reflex.', model: 'Feedback control loop', status: 'ready', path: '#/simulators/baroreflex' },
  { id: 'flow', name: 'Blood flow', system: 'Heart and circulation', blurb: 'Vessel radius, viscosity and resistance against flow.', model: "Poiseuille's law", status: 'ready', path: '#/simulators/blood-flow' },
  { id: 'ap', name: 'Action potential', system: 'Nervous system', blurb: 'Stimulate a neuron and block sodium or potassium channels.', model: 'Hodgkin–Huxley', status: 'ready', path: '#/simulators/action-potential' },
  { id: 'synapse', name: 'Synapse', system: 'Nervous system', blurb: 'Transmitter release, receptor binding and the drugs that interfere.', model: 'Kinetic binding', status: 'ready',
    path: '#/simulators/synapse' },
  { id: 'reflex', name: 'Reflex arc', system: 'Nervous system', blurb: 'Trace a knee-jerk through the spinal cord, with lesions.', model: 'Animated pathway', status: 'ready',
    path: '#/simulators/reflex' },
  { id: 'o2', name: 'O₂ dissociation curve', system: 'Lungs', blurb: 'Shift the curve with pH, CO₂, temperature and 2,3-BPG.', model: 'Hill equation', status: 'ready', path: '#/simulators/oxygen-curve' },
  { id: 'spiro', name: 'Spirometry', system: 'Lungs', blurb: 'Flow–volume loops for asthma, COPD and fibrosis.', model: 'Parametric lung', status: 'ready', path: '#/simulators/spirometry' },
  { id: 'nephron', name: 'Nephron', system: 'Kidney and acid–base', blurb: 'Water intake, ADH and aldosterone against urine output.', model: 'Compartment model', status: 'ready', path: '#/simulators/nephron' },
  { id: 'acidbase', name: 'Acid–base balance', system: 'Kidney and acid–base', blurb: 'Name the disorder from CO₂ and bicarbonate, and see compensation.', model: 'Henderson–Hasselbalch', status: 'ready', path: '#/simulators/acid-base' },
  { id: 'glucose', name: 'Glucose–insulin', system: 'Hormones and metabolism', blurb: 'Eat a meal or inject insulin, with Type 1 and Type 2 modes.', model: 'Bergman minimal model', status: 'ready', path: '#/simulators/glucose-insulin' },
  { id: 'thyroid', name: 'Thyroid axis', system: 'Hormones and metabolism', blurb: 'Hypothalamus, pituitary and thyroid in a feedback loop.', model: 'Negative feedback', status: 'ready', path: '#/simulators/thyroid' },
  { id: 'muscle', name: 'Muscle contraction', system: 'Muscle and immunity', blurb: 'Sliding filaments, the length–tension curve and fatigue.', model: 'Hill muscle model', status: 'ready',
    path: '#/simulators/muscle' },
  { id: 'immune', name: 'Immune response', system: 'Muscle and immunity', blurb: 'Infection against vaccination, primary against secondary response.', model: 'Population dynamics', status: 'ready',
    path: '#/simulators/immune' },
];
