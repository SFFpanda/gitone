/**
 * What a student has answered, kept locally.
 *
 * Progress is worth keeping even for someone who has not signed up, so
 * localStorage is the source of truth and the account is a backup. A
 * signed-in student gets the same record synced to the server, and the
 * two are merged by taking the better attempt at each step — which means
 * working on a phone and then a laptop never loses anything.
 */

export interface StepRecord {
  /** What they answered. */
  given: string;
  /** Whether the grader accepted it. */
  verdict: 'right' | 'close' | 'wrong';
  /** How many attempts it took. */
  attempts: number;
  /** ISO timestamp of the last attempt. */
  at: string;
}

export type LessonProgress = Record<string, StepRecord>;
export type AllProgress = Record<string, LessonProgress>;

const KEY = 'physiolab.learn.progress';

export function loadProgress(): AllProgress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as AllProgress;
  } catch {
    return {};
  }
}

export function saveProgress(all: AllProgress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Private browsing refuses storage. The lesson still works; it just
    // will not be there tomorrow.
  }
}

export function recordStep(
  all: AllProgress,
  lessonId: string,
  stepId: string,
  record: Omit<StepRecord, 'attempts' | 'at'>,
): AllProgress {
  const lesson = all[lessonId] ?? {};
  const previous = lesson[stepId];
  return {
    ...all,
    [lessonId]: {
      ...lesson,
      [stepId]: {
        ...record,
        attempts: (previous?.attempts ?? 0) + 1,
        at: new Date().toISOString(),
      },
    },
  };
}

const RANK: Record<StepRecord['verdict'], number> = { wrong: 0, close: 1, right: 2 };

/**
 * Merges two records of the same work, keeping the better verdict at each
 * step and the larger attempt count. Used when a signed-in student has
 * worked on two devices.
 */
export function mergeProgress(a: AllProgress, b: AllProgress): AllProgress {
  const out: AllProgress = {};
  for (const lessonId of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const left = a[lessonId] ?? {};
    const right = b[lessonId] ?? {};
    const lesson: LessonProgress = {};
    for (const stepId of new Set([...Object.keys(left), ...Object.keys(right)])) {
      const l = left[stepId];
      const r = right[stepId];
      if (!l) { lesson[stepId] = r; continue; }
      if (!r) { lesson[stepId] = l; continue; }
      const better = RANK[r.verdict] > RANK[l.verdict] ? r : l;
      lesson[stepId] = { ...better, attempts: Math.max(l.attempts, r.attempts) };
    }
    out[lessonId] = lesson;
  }
  return out;
}

export interface Score {
  answered: number;
  right: number;
  total: number;
  /** True once every question in the lesson has been answered correctly. */
  complete: boolean;
}

export function scoreLesson(progress: LessonProgress | undefined, questionIds: string[]): Score {
  const done = questionIds.filter((id) => progress?.[id]);
  const right = questionIds.filter((id) => progress?.[id]?.verdict === 'right');
  return {
    answered: done.length,
    right: right.length,
    total: questionIds.length,
    complete: questionIds.length > 0 && right.length === questionIds.length,
  };
}
