import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../auth';
import type { ExperimentRow } from '../db';

const experimentBody = z.object({
  simulatorId: z.string().trim().min(1).max(60),
  title: z.string().trim().min(1).max(120),
  // The slider values for one simulator. Kept as free-form JSON so a new
  // simulator needs no database change, but capped so it cannot be abused
  // as general storage.
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
  notes: z.string().max(2000).optional(),
});

const shareId = () => randomBytes(9).toString('base64url');

const toJson = (r: ExperimentRow) => ({
  id: r.id,
  simulatorId: r.simulator_id,
  title: r.title,
  params: JSON.parse(r.params) as Record<string, unknown>,
  notes: r.notes,
  shareId: r.share_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export function experimentRoutes(db: Database.Database) {
  const router = Router();

  const listMine = db.prepare<[number], ExperimentRow>(
    'SELECT * FROM experiments WHERE user_id = ? ORDER BY updated_at DESC',
  );
  const listMineBySim = db.prepare<[number, string], ExperimentRow>(
    'SELECT * FROM experiments WHERE user_id = ? AND simulator_id = ? ORDER BY updated_at DESC',
  );
  const findOwned = db.prepare<[number, number], ExperimentRow>(
    'SELECT * FROM experiments WHERE id = ? AND user_id = ?',
  );
  const findById = db.prepare<[number], ExperimentRow>('SELECT * FROM experiments WHERE id = ?');
  const insert = db.prepare(
    'INSERT INTO experiments (user_id, simulator_id, title, params, notes) VALUES (?, ?, ?, ?, ?)',
  );
  const update = db.prepare(
    `UPDATE experiments SET title = ?, params = ?, notes = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`,
  );
  const remove = db.prepare('DELETE FROM experiments WHERE id = ? AND user_id = ?');
  const setShare = db.prepare('UPDATE experiments SET share_id = ? WHERE id = ? AND user_id = ?');

  router.get('/', requireAuth, (req, res) => {
    const sim = typeof req.query.simulatorId === 'string' ? req.query.simulatorId : null;
    const rows = sim ? listMineBySim.all(req.user!.id, sim) : listMine.all(req.user!.id);
    return res.json({ experiments: rows.map(toJson) });
  });

  router.post('/', requireAuth, (req, res) => {
    const parsed = experimentBody.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Check the experiment', details: parsed.error.flatten().fieldErrors });
    }
    const { simulatorId, title, params, notes } = parsed.data;
    const result = insert.run(req.user!.id, simulatorId, title, JSON.stringify(params), notes ?? null);
    return res.status(201).json({ experiment: toJson(findById.get(Number(result.lastInsertRowid))!) });
  });

  router.put('/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad id' });

    const parsed = experimentBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Check the experiment' });

    // A missing row and someone else's row give the same answer, so this
    // cannot be used to find out which ids exist.
    if (!findOwned.get(id, req.user!.id)) return res.status(404).json({ error: 'Experiment not found' });

    const { title, params, notes } = parsed.data;
    update.run(title, JSON.stringify(params), notes ?? null, id, req.user!.id);
    return res.json({ experiment: toJson(findById.get(id)!) });
  });

  router.delete('/:id', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad id' });
    const result = remove.run(id, req.user!.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Experiment not found' });
    return res.status(204).end();
  });

  /** Mint a share link, or revoke the one that exists. */
  router.post('/:id/share', requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Bad id' });

    const row = findOwned.get(id, req.user!.id);
    if (!row) return res.status(404).json({ error: 'Experiment not found' });

    const wantShared = req.body?.shared !== false;
    if (!wantShared) {
      setShare.run(null, id, req.user!.id);
      return res.json({ shareId: null });
    }
    const next = row.share_id ?? shareId();
    setShare.run(next, id, req.user!.id);
    return res.json({ shareId: next });
  });

  return router;
}

/** Public read of a shared experiment. No token, no owner details. */
export function shareRoutes(db: Database.Database) {
  const router = Router();
  const findByShare = db.prepare<[string], ExperimentRow>('SELECT * FROM experiments WHERE share_id = ?');
  const ownerName = db.prepare<[number], { name: string }>('SELECT name FROM users WHERE id = ?');

  router.get('/:shareId', (req, res) => {
    const row = findByShare.get(req.params.shareId);
    if (!row) return res.status(404).json({ error: 'That link does not point to anything' });
    return res.json({
      experiment: {
        simulatorId: row.simulator_id,
        title: row.title,
        params: JSON.parse(row.params) as Record<string, unknown>,
        notes: row.notes,
        sharedBy: ownerName.get(row.user_id)?.name ?? 'Someone',
        createdAt: row.created_at,
      },
    });
  });

  return router;
}
