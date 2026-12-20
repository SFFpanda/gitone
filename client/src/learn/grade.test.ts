import { describe, expect, it } from 'vitest';
import { CLOSE_FACTOR, DEFAULT_TOLERANCE, grade } from './grade';
import type { Question } from './types';

const choice = (correct: string): Question => ({
  kind: 'choice',
  prompt: 'Which one?',
  choices: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }],
  resolve: () => ({ choiceId: correct }),
  because: 'Because.',
});

const value = (target: number, tolerance?: number): Question => ({
  kind: 'value',
  prompt: 'How much?',
  tolerance,
  resolve: () => ({ value: target }),
  because: 'Because.',
});

describe('choice questions', () => {
  it('accepts the resolved option and rejects the rest', () => {
    expect(grade(choice('a'), 'a').verdict).toBe('right');
    expect(grade(choice('a'), 'b').verdict).toBe('wrong');
  });

  it('rejects an empty answer', () => {
    expect(grade(choice('a'), '').verdict).toBe('wrong');
  });

  it('reports what the right answer was', () => {
    expect(grade(choice('b'), 'a').answer).toBe('b');
  });

  it('asks the resolver every time, so a model change is picked up', () => {
    let swing = 'a';
    const q: Question = { ...choice('a'), resolve: () => ({ choiceId: swing }) };
    expect(grade(q, 'a').verdict).toBe('right');
    swing = 'b';
    expect(grade(q, 'a').verdict).toBe('wrong');
  });
});

describe('value questions', () => {
  it('accepts the exact answer', () => {
    expect(grade(value(70), '70').verdict).toBe('right');
  });

  it('accepts anything inside the band', () => {
    // A prediction is a prediction. 20% either way by default.
    expect(grade(value(100), '85').verdict).toBe('right');
    expect(grade(value(100), '119').verdict).toBe('right');
  });

  it('calls the next band out close rather than wrong', () => {
    expect(grade(value(100), '130').verdict).toBe('close');
    expect(grade(value(100), '70').verdict).toBe('close');
  });

  it('calls a wild answer wrong', () => {
    expect(grade(value(100), '500').verdict).toBe('wrong');
    expect(grade(value(100), '0').verdict).toBe('wrong');
  });

  it('honours a tighter tolerance', () => {
    expect(grade(value(100, 0.02), '90').verdict).not.toBe('right');
    expect(grade(value(100, 0.02), '101').verdict).toBe('right');
  });

  it('uses an absolute band when the answer is zero', () => {
    // A fractional error against zero is meaningless, so it would either
    // accept everything or nothing.
    expect(grade(value(0), '0.1').verdict).toBe('right');
    expect(grade(value(0), '5').verdict).toBe('wrong');
  });

  it('handles a negative answer, such as a base excess', () => {
    expect(grade(value(-17), '-16').verdict).toBe('right');
    expect(grade(value(-17), '17').verdict).toBe('wrong');
  });

  it('rejects text and blanks rather than treating them as zero', () => {
    for (const bad of ['', '   ', 'about seventy', 'NaN']) {
      expect(grade(value(70), bad).verdict, bad).toBe('wrong');
    }
  });

  it('reports how far off the student was', () => {
    expect(grade(value(100), '110').off).toBeCloseTo(0.1, 6);
  });

  it('puts the band boundaries exactly where the constants say', () => {
    const edge = 100 * (1 + DEFAULT_TOLERANCE);
    expect(grade(value(100), String(edge - 0.001)).verdict).toBe('right');
    expect(grade(value(100), String(edge + 0.001)).verdict).toBe('close');
    const far = 100 * (1 + DEFAULT_TOLERANCE * CLOSE_FACTOR);
    expect(grade(value(100), String(far + 0.001)).verdict).toBe('wrong');
  });
});
