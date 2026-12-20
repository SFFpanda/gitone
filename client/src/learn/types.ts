/**
 * A lesson is a sequence of steps that walk a student through one idea,
 * using the simulators they already have.
 *
 * The one rule that shapes everything here: a lesson never stores the
 * answer to its own question. It stores a function that works the answer
 * out by running the same engine model the simulator runs. That costs a
 * little indirection and buys two things — a lesson cannot drift out of
 * date when a model is corrected, and a test can check every lesson
 * against the models it teaches, so a change that breaks a lesson fails
 * before anyone sees it.
 */

import type { Params } from '../api/preload';

export interface Choice {
  id: string;
  label: string;
}

/** What a question's grader decided the right answer is. */
export interface Answer {
  /** For a choice question: the id of the correct option. */
  choiceId?: string;
  /** For a value question: the number the model produces. */
  value?: number;
}

export interface Question {
  kind: 'choice' | 'value';
  prompt: string;
  /** Choice questions only. */
  choices?: Choice[];
  /** Value questions only: what the student is typing, e.g. 'mmHg'. */
  unit?: string;
  /**
   * Value questions only: how far off the student may be, as a fraction
   * of the right answer. A prediction is a prediction, not a calculation.
   */
  tolerance?: number;
  /** Runs the model and returns the answer. Never a stored constant. */
  resolve: () => Answer;
  /** Shown once the question has been answered, right or wrong. */
  because: string;
}

/** A row of live numbers, read from the model rather than written down. */
export interface Readout {
  label: string;
  value: string;
  hint?: string;
}

export interface Step {
  id: string;
  title: string;
  /** Paragraphs of prose before the question. */
  body: string[];
  /** Opens a simulator with these parameters already loaded. */
  setup?: {
    simulatorId: string;
    path: string;
    params: Params;
    label: string;
  };
  /** Figures computed from the model at render time, never hard-coded. */
  readout?: () => Readout[];
  question?: Question;
}

export interface Lesson {
  id: string;
  title: string;
  system: string;
  blurb: string;
  /** Roughly how long it takes, for the catalog card. */
  minutes: number;
  /** Simulator ids this lesson sends the student to. */
  simulators: string[];
  /** The one sentence a student should be able to say afterwards. */
  takeaway: string;
  steps: Step[];
}
