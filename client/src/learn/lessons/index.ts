import acidBaseLadder from './acid-base-ladder';
import cardiacStarling from './cardiac-starling';
import oxygenDelivery from './oxygen-delivery';
import reflexLocalisation from './reflex-localisation';
import synapseSafetyFactor from './synapse-safety-factor';
import thyroidClocks from './thyroid-clocks';
import type { Lesson } from '../types';

/** In the order they are meant to be worked through. */
export const lessons: Lesson[] = [
  synapseSafetyFactor,
  reflexLocalisation,
  cardiacStarling,
  oxygenDelivery,
  acidBaseLadder,
  thyroidClocks,
];

export const lessonById = (id: string): Lesson | undefined => lessons.find((x) => x.id === id);

/** How many of a lesson's steps actually ask something. */
export const questionCount = (lesson: Lesson) => lesson.steps.filter((s) => s.question).length;
