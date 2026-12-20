import type Database from 'better-sqlite3';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth';
import type { LessonProgressRow } from '../db';

const verdict = z.enum(['right', 'close', 'wrong']);

const stepRecord = z.object({
  given: z.string().max(200),
  verdict,
  attempts: z.number().int().min(1).max(1000),
});

/** The shape the client keeps in localStorage: lesson id → step id → record. */
const progressBody = z.object({
  progress: z.record(
    z.string().trim().min(1).max(80),
    z.record(z.string().trim().min(1).max(80), stepRecord),
  ),
});

/** Better is further along: a right answer beats a close one beats a wrong one. */
const RANK = { wrong: 0, close: 1, right: 2 } as const;

export function progressRoutes(db: Database.Database) {
  const router = Router();

  const listMine = db.prepare<[number], LessonProgressRow>(
    'SELECT * FROM lesson_progress WHERE user_id = ? ORDER BY lesson_id, step_id',
  );

  /**
   * Upsert that never goes backwards. A student who answers correctly on
   * a laptop and then opens a stale phone tab should not lose the right
   * answer, so the verdict only improves and the attempt count only
   * climbs. Everything is one statement, so there is no read-then-write
   * race between two devices.
   */
  const upsert = db.prepare(
    `INSERT INTO lesson_progress (user_id, lesson_id, step_id, given, verdict, attempts)
     VALUES (@userId, @lessonId, @stepId, @given, @verdict, @attempts)
     ON CONFLICT (user_id, lesson_id, step_id) DO UPDATE SET
       given      = CASE WHEN @rank > (CASE lesson_progress.verdict
                                         WHEN 'right' THEN 2 WHEN 'close' THEN 1 ELSE 0 END)
                         THEN @given ELSE lesson_progress.given END,
       verdict    = CASE WHEN @rank > (CASE lesson_progress.verdict
                                         WHEN 'right' THEN 2 WHEN 'close' THEN 1 ELSE 0 END)
                         THEN @verdict ELSE lesson_progress.verdict END,
       attempts   = MAX(lesson_progress.attempts, @attempts),
       updated_at = datetime('now')`,
  );

  const clearMine = db.prepare('DELETE FROM lesson_progress WHERE user_id = ?');
  const clearLesson = db.prepare('DELETE FROM lesson_progress WHERE user_id = ? AND lesson_id = ?');

  const shape = (rows: LessonProgressRow[]) => {
    const out: Record<string, Record<string, { given: string; verdict: string; attempts: number; at: string }>> = {};
    for (const r of rows) {
      (out[r.lesson_id] ??= {})[r.step_id] = {
        given: r.given,
        verdict: r.verdict,
        attempts: r.attempts,
        at: r.updated_at,
      };
    }
    return out;
  };

  router.get('/', requireAuth, (req, res) => res.json({ progress: shape(listMine.all(req.user!.id)) }));

  router.put('/', requireAuth, (req, res) => {
    const parsed = progressBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid progress' });

    const userId = req.user!.id;
    const entries = Object.entries(parsed.data.progress).flatMap(([lessonId, steps]) =>
      Object.entries(steps).map(([stepId, rec]) => ({ lessonId, stepId, ...rec })),
    );
    // A generous ceiling that still stops this becoming free storage.
    if (entries.length > 2000) return res.status(400).json({ error: 'Too many steps in one request' });

    // One transaction: the client gets either the whole sync or none of it.
    db.transaction(() => {
      for (const e of entries) {
        upsert.run({ userId, ...e, rank: RANK[e.verdict] });
      }
    })();

    return res.json({ progress: shape(listMine.all(userId)) });
  });

  router.delete('/', requireAuth, (req, res) => {
    const lessonId = typeof req.query.lessonId === 'string' ? req.query.lessonId : null;
    if (lessonId) clearLesson.run(req.user!.id, lessonId);
    else clearMine.run(req.user!.id);
    return res.status(204).end();
  });

  return router;
}
