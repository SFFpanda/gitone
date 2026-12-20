import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  loadProgress,
  mergeProgress,
  recordStep,
  saveProgress,
  type AllProgress,
  type StepRecord,
} from './progress';

/**
 * Keeps lesson progress, locally always and on the server when signed in.
 *
 * Local storage is the source of truth while the lesson is being worked
 * through, so nothing depends on the network mid-question. Signing in
 * merges whatever was done anonymously into the account rather than
 * replacing it — a student who tries two lessons before signing up keeps
 * them.
 */
export function useProgress() {
  const { user } = useAuth();
  const [all, setAll] = useState<AllProgress>(() => loadProgress());
  const [syncing, setSyncing] = useState(false);
  // Guards against a slow sign-in response overwriting newer local work.
  const latest = useRef(all);
  latest.current = all;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setSyncing(true);
    api
      .getProgress()
      .then(({ progress }) => {
        if (cancelled) return;
        const merged = mergeProgress(latest.current, progress as AllProgress);
        setAll(merged);
        saveProgress(merged);
        // Push the merge back, so the account gains the anonymous work.
        return api.putProgress(merged as never);
      })
      .catch(() => {
        // Offline, or the API is not running. The lesson still works.
      })
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const record = useCallback(
    (lessonId: string, stepId: string, rec: Omit<StepRecord, 'attempts' | 'at'>) => {
      const next = recordStep(latest.current, lessonId, stepId, rec);
      latest.current = next;
      setAll(next);
      saveProgress(next);
      if (user) {
        const step = next[lessonId][stepId];
        api
          .putProgress({ [lessonId]: { [stepId]: step } } as never)
          .catch(() => {
            // Already saved locally; it will go up on the next sync.
          });
      }
    },
    [user],
  );

  const reset = useCallback(
    (lessonId: string) => {
      const next = { ...latest.current };
      delete next[lessonId];
      latest.current = next;
      setAll(next);
      saveProgress(next);
      if (user) api.clearProgress(lessonId).catch(() => {});
    },
    [user],
  );

  return { progress: all, record, reset, syncing };
}
