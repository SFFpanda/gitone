import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  loadProgress,
  mergeProgress,
  recordStep,
  saveProgress,
  scoreLesson,
  type AllProgress,
} from './progress';

/**
 * A minimal Web Storage stub. The suite runs in node, and adding a whole
 * DOM implementation to test three functions that touch one API would be
 * a poor trade — this is the entire surface the module uses.
 */
function stubStorage(): Storage & { fail: boolean } {
  const map = new Map<string, string>();
  return {
    fail: false,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem(k: string) {
      if (this.fail) throw new Error('storage disabled');
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      if (this.fail) throw new Error('storage disabled');
      map.set(k, v);
    },
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  } as Storage & { fail: boolean };
}

let storage = stubStorage();

const record = (verdict: 'right' | 'close' | 'wrong', attempts = 1) => ({
  given: 'x',
  verdict,
  attempts,
  at: '2026-01-01T00:00:00.000Z',
});

beforeEach(() => {
  storage = stubStorage();
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('storage', () => {
  it('starts empty and round-trips', () => {
    expect(loadProgress()).toEqual({});
    const all: AllProgress = { lesson: { step: record('right') } };
    saveProgress(all);
    expect(loadProgress()).toEqual(all);
  });

  it('ignores corrupted storage rather than throwing', () => {
    for (const junk of ['not json', '[]', 'null', '42']) {
      storage.setItem('physiolab.learn.progress', junk);
      expect(loadProgress()).toEqual({});
    }
  });

  it('survives storage being refused, as it is in private browsing', () => {
    // Losing yesterday's progress is acceptable. Throwing in the middle
    // of a lesson is not.
    storage.fail = true;
    expect(() => saveProgress({ l: { s: record('right') } })).not.toThrow();
    expect(loadProgress()).toEqual({});
  });
});

describe('recording an answer', () => {
  it('adds a step without touching the rest', () => {
    const before: AllProgress = { other: { s: record('right') } };
    const after = recordStep(before, 'lesson', 'step', { given: '70', verdict: 'right' });
    expect(after.other).toEqual(before.other);
    expect(after.lesson.step.verdict).toBe('right');
    expect(after.lesson.step.attempts).toBe(1);
  });

  it('counts attempts across tries', () => {
    let all: AllProgress = {};
    all = recordStep(all, 'l', 's', { given: '1', verdict: 'wrong' });
    all = recordStep(all, 'l', 's', { given: '2', verdict: 'close' });
    all = recordStep(all, 'l', 's', { given: '3', verdict: 'right' });
    expect(all.l.s.attempts).toBe(3);
    expect(all.l.s.verdict).toBe('right');
    expect(all.l.s.given).toBe('3');
  });

  it('does not mutate what it was given', () => {
    const before: AllProgress = { l: { s: record('wrong') } };
    const snapshot = JSON.stringify(before);
    recordStep(before, 'l', 's', { given: '2', verdict: 'right' });
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});

describe('merging two devices', () => {
  it('keeps the better verdict at each step', () => {
    const phone: AllProgress = { l: { a: record('wrong'), b: record('right') } };
    const laptop: AllProgress = { l: { a: record('right'), b: record('close') } };
    const merged = mergeProgress(phone, laptop);
    expect(merged.l.a.verdict).toBe('right');
    expect(merged.l.b.verdict).toBe('right');
  });

  it('keeps steps that only one side has', () => {
    const merged = mergeProgress({ l: { a: record('right') } }, { l: { b: record('close') } });
    expect(Object.keys(merged.l).sort()).toEqual(['a', 'b']);
  });

  it('keeps lessons that only one side has', () => {
    const merged = mergeProgress({ one: { a: record('right') } }, { two: { b: record('right') } });
    expect(Object.keys(merged).sort()).toEqual(['one', 'two']);
  });

  it('keeps the larger attempt count, so effort is never lost', () => {
    const merged = mergeProgress({ l: { a: record('right', 1) } }, { l: { a: record('wrong', 6) } });
    expect(merged.l.a.verdict).toBe('right');
    expect(merged.l.a.attempts).toBe(6);
  });

  it('is unchanged by merging with nothing', () => {
    const all: AllProgress = { l: { a: record('close', 2) } };
    expect(mergeProgress(all, {})).toEqual(all);
    expect(mergeProgress({}, all)).toEqual(all);
  });
});

describe('scoring a lesson', () => {
  const ids = ['a', 'b', 'c'];

  it('reports nothing done for an untouched lesson', () => {
    expect(scoreLesson(undefined, ids)).toEqual({ answered: 0, right: 0, total: 3, complete: false });
  });

  it('counts answered separately from correct', () => {
    const s = scoreLesson({ a: record('right'), b: record('wrong') }, ids);
    expect(s.answered).toBe(2);
    expect(s.right).toBe(1);
    expect(s.complete).toBe(false);
  });

  it('is complete only when every question is right', () => {
    expect(scoreLesson({ a: record('right'), b: record('right'), c: record('close') }, ids).complete).toBe(false);
    expect(scoreLesson({ a: record('right'), b: record('right'), c: record('right') }, ids).complete).toBe(true);
  });

  it('ignores records for steps the lesson no longer has', () => {
    const s = scoreLesson({ a: record('right'), removed: record('right') }, ids);
    expect(s.answered).toBe(1);
    expect(s.total).toBe(3);
  });
});
