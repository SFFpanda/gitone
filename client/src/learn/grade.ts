import type { Question } from './types';

export type Verdict = 'right' | 'close' | 'wrong';

export interface Graded {
  verdict: Verdict;
  /** What the model actually produced, for showing next to the answer. */
  answer: number | string;
  /** How far off, as a fraction, for value questions. */
  off?: number;
}

/** Default band for a numeric prediction: a fifth either way. */
export const DEFAULT_TOLERANCE = 0.2;
/** Outside the band but within twice it counts as close, not wrong. */
export const CLOSE_FACTOR = 2;

/**
 * Grades one answer by running the question's own resolver, which runs
 * the engine. Nothing here knows any physiology; it only compares.
 */
export function grade(question: Question, given: string): Graded {
  const answer = question.resolve();

  if (question.kind === 'choice') {
    const correct = answer.choiceId ?? '';
    return { verdict: given === correct ? 'right' : 'wrong', answer: correct };
  }

  const target = answer.value ?? 0;
  const value = Number(given);
  if (!Number.isFinite(value)) return { verdict: 'wrong', answer: target };

  const tolerance = question.tolerance ?? DEFAULT_TOLERANCE;
  // A target of zero has no meaningful fractional error, so the band is
  // absolute there instead.
  const scale = Math.abs(target) > 1e-9 ? Math.abs(target) : 1;
  const off = Math.abs(value - target) / scale;

  if (off <= tolerance) return { verdict: 'right', answer: target, off };
  if (off <= tolerance * CLOSE_FACTOR) return { verdict: 'close', answer: target, off };
  return { verdict: 'wrong', answer: target, off };
}
