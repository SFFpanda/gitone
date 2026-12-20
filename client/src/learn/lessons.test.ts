import { describe, expect, it } from 'vitest';
import { grade } from './grade';
import { lessonById, lessons, questionCount } from './lessons';
import { simulators } from '../data/simulators';

/**
 * These tests are the reason lesson answers are functions rather than
 * stored constants. Every question is resolved against the live engine,
 * so a change to a model that invalidates a lesson fails here instead of
 * being discovered by a student.
 */

describe('the lesson catalog', () => {
  it('has lessons, with unique ids', () => {
    expect(lessons.length).toBeGreaterThan(0);
    const ids = lessons.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('finds a lesson by id and misses cleanly', () => {
    expect(lessonById(lessons[0].id)).toBe(lessons[0]);
    expect(lessonById('no-such-lesson')).toBeUndefined();
  });

  it('only sends students to simulators that exist and are built', () => {
    const ready = new Set(simulators.filter((s) => s.status === 'ready').map((s) => s.id));
    for (const lesson of lessons) {
      for (const id of lesson.simulators) {
        expect(ready, `${lesson.id} names simulator ${id}`).toContain(id);
      }
    }
  });

  it('points every setup at a real route', () => {
    // A simulator reads its preloaded parameters under its own route
    // slug, so the slug and the path have to agree or the lesson opens
    // the right page with none of its settings. Checking the invariant
    // is better than keeping a second table of ids in step with the
    // first one.
    const paths = new Set(simulators.filter((s) => s.path).map((s) => s.path));
    for (const lesson of lessons) {
      for (const step of lesson.steps) {
        if (!step.setup) continue;
        expect(step.setup.path, `${lesson.id}/${step.id}`).toBe(`#/simulators/${step.setup.simulatorId}`);
        expect(paths, `${lesson.id}/${step.id}`).toContain(step.setup.path);
        expect(Object.keys(step.setup.params).length, `${lesson.id}/${step.id}`).toBeGreaterThan(0);
        expect(step.setup.label.length).toBeGreaterThan(4);
      }
    }
  });
});

describe('every lesson is well formed', () => {
  for (const lesson of lessons) {
    describe(lesson.id, () => {
      it('has the fields a card and a player need', () => {
        expect(lesson.title.length).toBeGreaterThan(3);
        expect(lesson.blurb.length).toBeGreaterThan(20);
        expect(lesson.takeaway.length).toBeGreaterThan(20);
        expect(lesson.system.length).toBeGreaterThan(2);
        expect(lesson.minutes).toBeGreaterThan(0);
        expect(lesson.steps.length).toBeGreaterThan(2);
      });

      it('has unique step ids and no empty prose', () => {
        const ids = lesson.steps.map((s) => s.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const step of lesson.steps) {
          expect(step.title.length, step.id).toBeGreaterThan(2);
          expect(step.body.length, step.id).toBeGreaterThan(0);
          for (const paragraph of step.body) expect(paragraph.length, step.id).toBeGreaterThan(20);
        }
      });

      it('asks at least three questions', () => {
        expect(questionCount(lesson)).toBeGreaterThanOrEqual(3);
      });
    });
  }
});

describe('every question resolves against the live engine', () => {
  for (const lesson of lessons) {
    for (const step of lesson.steps) {
      const q = step.question;
      if (!q) continue;

      it(`${lesson.id}/${step.id} resolves to a usable answer`, () => {
        const answer = q.resolve();
        if (q.kind === 'choice') {
          expect(q.choices, 'a choice question needs choices').toBeDefined();
          expect(q.choices!.length).toBeGreaterThanOrEqual(2);
          const ids = q.choices!.map((c) => c.id);
          expect(new Set(ids).size, 'choice ids must be unique').toBe(ids.length);
          // The resolver must name one of the offered options. This is the
          // assertion that catches a model change silently making a
          // question unanswerable.
          expect(ids, `${lesson.id}/${step.id} resolved to "${answer.choiceId}"`).toContain(answer.choiceId);
        } else {
          expect(answer.value, `${lesson.id}/${step.id}`).toBeTypeOf('number');
          expect(Number.isFinite(answer.value!), `${lesson.id}/${step.id}`).toBe(true);
        }
        expect(q.prompt.length).toBeGreaterThan(10);
        expect(q.because.length).toBeGreaterThan(40);
      });

      it(`${lesson.id}/${step.id} accepts the answer it resolves to`, () => {
        // Round-trip: feed the resolver's own answer back through the
        // grader. If a tolerance is ever set to something nonsensical,
        // this fails.
        const answer = q.resolve();
        const given = q.kind === 'choice' ? (answer.choiceId ?? '') : String(answer.value);
        expect(grade(q, given).verdict).toBe('right');
      });

      if (q.kind === 'choice') {
        it(`${lesson.id}/${step.id} rejects the other options`, () => {
          const correct = q.resolve().choiceId;
          for (const choice of q.choices!) {
            if (choice.id === correct) continue;
            expect(grade(q, choice.id).verdict).toBe('wrong');
          }
        });
      }

      if (q.kind === 'value') {
        it(`${lesson.id}/${step.id} rejects an answer far from the truth`, () => {
          const target = q.resolve().value ?? 0;
          // Ten times out, or ten units out when the target is near zero.
          const wild = Math.abs(target) > 1e-6 ? target * 10 + 7 : 10;
          expect(grade(q, String(wild)).verdict).toBe('wrong');
        });
      }
    }
  }
});

describe('readouts', () => {
  for (const lesson of lessons) {
    for (const step of lesson.steps) {
      if (!step.readout) continue;
      it(`${lesson.id}/${step.id} produces finite, labelled figures`, () => {
        const rows = step.readout!();
        expect(rows.length).toBeGreaterThan(0);
        for (const row of rows) {
          expect(row.label.length).toBeGreaterThan(0);
          expect(row.value.length).toBeGreaterThan(0);
          expect(row.value, `${lesson.id}/${step.id}: ${row.label}`).not.toMatch(/NaN|Infinity|undefined/);
        }
      });
    }
  }
});
