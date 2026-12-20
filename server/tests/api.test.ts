import type Database from 'better-sqlite3';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { openDatabase } from '../src/db';

let db: Database.Database;
let app: Express;

beforeEach(() => {
  db = openDatabase(':memory:');
  app = createApp(db);
});

const register = (over: Record<string, unknown> = {}) =>
  request(app)
    .post('/api/auth/register')
    .send({ name: 'Asha Rao', email: 'asha@example.edu', password: 'correct horse battery', ...over });

/** Registers someone and returns their bearer token. */
async function tokenFor(over: Record<string, unknown> = {}) {
  const res = await register(over);
  expect(res.status).toBe(201);
  return res.body.token as string;
}

const sample = {
  simulatorId: 'pharmacokinetics',
  title: 'Kidney impairment, reduced dose',
  params: { dose: 250, interval: 12, halfLife: 18 },
};

describe('health', () => {
  it('answers', async () => {
    await request(app).get('/api/health').expect(200, { ok: true });
  });

  it('404s an unknown endpoint as JSON', async () => {
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.body.error).toBeTruthy();
  });
});

describe('registration', () => {
  it('creates an account and returns a token, never the password', async () => {
    const res = await register().expect(201);
    expect(res.body.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.edu', role: 'student' });
    expect(res.body.token).toBeTruthy();
    expect(JSON.stringify(res.body)).not.toContain('correct horse battery');
    expect(res.body.user.password_hash).toBeUndefined();
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('stores the password only as a hash', () => {
    return register().then(() => {
      const row = db.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
      expect(row.password_hash).not.toBe('correct horse battery');
      expect(row.password_hash.startsWith('$2')).toBe(true);
    });
  });

  it('rejects a short password and a bad email', async () => {
    await register({ password: 'short' }).expect(400);
    await register({ email: 'not-an-email' }).expect(400);
  });

  it('rejects a duplicate email regardless of case', async () => {
    await register().expect(201);
    await register({ email: 'ASHA@example.edu' }).expect(409);
  });

  it('lets someone sign up as an instructor but never as an admin', async () => {
    const instructor = await register({ email: 'i@example.edu', role: 'instructor' }).expect(201);
    expect(instructor.body.user.role).toBe('instructor');
    // An admin role in the form body must be refused outright, not downgraded
    // silently, so the attempt is visible.
    await register({ email: 'a@example.edu', role: 'admin' }).expect(400);
  });
});

describe('signing in', () => {
  it('accepts the right password', async () => {
    await register();
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.edu', password: 'correct horse battery' })
      .expect(200);
    expect(res.body.token).toBeTruthy();
  });

  it('refuses a wrong password and an unknown email the same way', async () => {
    await register();
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'asha@example.edu', password: 'wrong' })
      .expect(401);
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@example.edu', password: 'wrong' })
      .expect(401);
    // Identical wording, so neither reply reveals whether the account exists.
    expect(wrong.body.error).toBe(unknown.body.error);
  });

  it('returns the signed-in user from /me', async () => {
    const token = await tokenFor();
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(res.body.user.email).toBe('asha@example.edu');
  });

  it('refuses /me without a token, with a bad token, or with a mangled header', async () => {
    await request(app).get('/api/auth/me').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Bearer rubbish').expect(401);
    await request(app).get('/api/auth/me').set('Authorization', 'Basic abc').expect(401);
  });
});

describe('saved experiments', () => {
  it('saves, lists, updates and deletes', async () => {
    const token = await tokenFor();
    const auth = { Authorization: `Bearer ${token}` };

    const created = await request(app).post('/api/experiments').set(auth).send(sample).expect(201);
    const id = created.body.experiment.id;
    expect(created.body.experiment.params.dose).toBe(250);

    const listed = await request(app).get('/api/experiments').set(auth).expect(200);
    expect(listed.body.experiments).toHaveLength(1);

    const updated = await request(app)
      .put(`/api/experiments/${id}`)
      .set(auth)
      .send({ ...sample, title: 'Renamed', params: { dose: 500 } })
      .expect(200);
    expect(updated.body.experiment.title).toBe('Renamed');
    expect(updated.body.experiment.params.dose).toBe(500);

    await request(app).delete(`/api/experiments/${id}`).set(auth).expect(204);
    const empty = await request(app).get('/api/experiments').set(auth).expect(200);
    expect(empty.body.experiments).toHaveLength(0);
  });

  it('filters by simulator', async () => {
    const token = await tokenFor();
    const auth = { Authorization: `Bearer ${token}` };
    await request(app).post('/api/experiments').set(auth).send(sample).expect(201);
    await request(app)
      .post('/api/experiments')
      .set(auth)
      .send({ ...sample, simulatorId: 'cardiac-cycle', title: 'Aortic stenosis' })
      .expect(201);

    const res = await request(app).get('/api/experiments?simulatorId=cardiac-cycle').set(auth).expect(200);
    expect(res.body.experiments).toHaveLength(1);
    expect(res.body.experiments[0].title).toBe('Aortic stenosis');
  });

  it('needs a token for every write', async () => {
    await request(app).get('/api/experiments').expect(401);
    await request(app).post('/api/experiments').send(sample).expect(401);
    await request(app).put('/api/experiments/1').send(sample).expect(401);
    await request(app).delete('/api/experiments/1').expect(401);
  });

  it('never lets one user read, change or delete another user\'s work', async () => {
    const asha = await tokenFor();
    const ben = await tokenFor({ name: 'Ben Oduya', email: 'ben@example.edu' });

    const created = await request(app)
      .post('/api/experiments')
      .set({ Authorization: `Bearer ${asha}` })
      .send(sample)
      .expect(201);
    const id = created.body.experiment.id;

    const benAuth = { Authorization: `Bearer ${ben}` };
    const benList = await request(app).get('/api/experiments').set(benAuth).expect(200);
    expect(benList.body.experiments).toHaveLength(0);

    await request(app).put(`/api/experiments/${id}`).set(benAuth).send(sample).expect(404);
    await request(app).delete(`/api/experiments/${id}`).set(benAuth).expect(404);
    await request(app).post(`/api/experiments/${id}/share`).set(benAuth).expect(404);

    // Asha's experiment is untouched.
    const stillThere = await request(app)
      .get('/api/experiments')
      .set({ Authorization: `Bearer ${asha}` })
      .expect(200);
    expect(stillThere.body.experiments).toHaveLength(1);
    expect(stillThere.body.experiments[0].title).toBe(sample.title);
  });

  it('validates the body', async () => {
    const auth = { Authorization: `Bearer ${await tokenFor()}` };
    await request(app).post('/api/experiments').set(auth).send({ title: 'no simulator' }).expect(400);
    await request(app).post('/api/experiments').set(auth).send({ ...sample, title: '' }).expect(400);
    await request(app)
      .post('/api/experiments')
      .set(auth)
      .send({ ...sample, params: { nested: { not: 'allowed' } } })
      .expect(400);
  });
});

describe('sharing', () => {
  it('gives a public link that needs no token, and can be revoked', async () => {
    const auth = { Authorization: `Bearer ${await tokenFor()}` };
    const created = await request(app).post('/api/experiments').set(auth).send(sample).expect(201);
    const id = created.body.experiment.id;

    const shared = await request(app).post(`/api/experiments/${id}/share`).set(auth).expect(200);
    const link = shared.body.shareId as string;
    expect(link).toBeTruthy();

    const open = await request(app).get(`/api/share/${link}`).expect(200);
    expect(open.body.experiment.title).toBe(sample.title);
    expect(open.body.experiment.sharedBy).toBe('Asha Rao');
    // A share link exposes the work, never the owner's account.
    expect(JSON.stringify(open.body)).not.toContain('asha@example.edu');

    // Asking twice keeps the same link rather than minting a new one.
    const again = await request(app).post(`/api/experiments/${id}/share`).set(auth).expect(200);
    expect(again.body.shareId).toBe(link);

    await request(app).post(`/api/experiments/${id}/share`).set(auth).send({ shared: false }).expect(200);
    await request(app).get(`/api/share/${link}`).expect(404);
  });

  it('404s an unknown share link', async () => {
    await request(app).get('/api/share/does-not-exist').expect(404);
  });
});

describe('roles', () => {
  it('keeps the instructor overview away from students', async () => {
    const student = await tokenFor();
    await request(app)
      .get('/api/instructor/overview')
      .set({ Authorization: `Bearer ${student}` })
      .expect(403);
  });

  it('lets an instructor in', async () => {
    const instructor = await tokenFor({ email: 'teacher@example.edu', role: 'instructor' });
    const res = await request(app)
      .get('/api/instructor/overview')
      .set({ Authorization: `Bearer ${instructor}` })
      .expect(200);
    expect(res.body.users.instructor).toBe(1);
  });

  it('refuses the instructor overview without any token', async () => {
    await request(app).get('/api/instructor/overview').expect(401);
  });
});

describe('database integrity', () => {
  it('removes a user\'s experiments along with the account', async () => {
    const auth = { Authorization: `Bearer ${await tokenFor()}` };
    await request(app).post('/api/experiments').set(auth).send(sample).expect(201);
    expect(db.prepare('SELECT COUNT(*) AS n FROM experiments').get()).toEqual({ n: 1 });

    db.prepare('DELETE FROM users').run();
    // This only works because foreign keys are switched on for the connection.
    expect(db.prepare('SELECT COUNT(*) AS n FROM experiments').get()).toEqual({ n: 0 });
  });

  it('is not open to SQL injection through the email field', async () => {
    await register({ email: "a@b.com'; DROP TABLE users; --" }).expect(400);
    await register().expect(201);
    expect(db.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 1 });
  });
});

describe('lesson progress', () => {
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  const sampleProgress = {
    'cardiac-starling': {
      preload: { given: '89', verdict: 'right', attempts: 1 },
      afterload: { given: 'up', verdict: 'wrong', attempts: 2 },
    },
  };

  it('refuses everything without a token', async () => {
    await request(app).get('/api/progress').expect(401);
    await request(app).put('/api/progress').send({ progress: {} }).expect(401);
    await request(app).delete('/api/progress').expect(401);
  });

  it('starts empty', async () => {
    const token = await tokenFor();
    const res = await request(app).get('/api/progress').set(auth(token)).expect(200);
    expect(res.body.progress).toEqual({});
  });

  it('saves and reads back a lesson', async () => {
    const token = await tokenFor();
    const put = await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: sampleProgress })
      .expect(200);
    expect(put.body.progress['cardiac-starling'].preload.verdict).toBe('right');
    expect(put.body.progress['cardiac-starling'].afterload.attempts).toBe(2);

    const get = await request(app).get('/api/progress').set(auth(token)).expect(200);
    expect(get.body.progress).toEqual(put.body.progress);
  });

  it('never lets a verdict go backwards', async () => {
    // A stale tab syncing an old wrong answer must not erase a right one.
    const token = await tokenFor();
    await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { l: { s: { given: '70', verdict: 'right', attempts: 3 } } } })
      .expect(200);

    const res = await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { l: { s: { given: 'nonsense', verdict: 'wrong', attempts: 1 } } } })
      .expect(200);

    expect(res.body.progress.l.s.verdict).toBe('right');
    expect(res.body.progress.l.s.given).toBe('70');
    expect(res.body.progress.l.s.attempts).toBe(3);
  });

  it('does let a verdict improve', async () => {
    const token = await tokenFor();
    await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { l: { s: { given: 'a', verdict: 'wrong', attempts: 1 } } } });
    const res = await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { l: { s: { given: 'b', verdict: 'right', attempts: 2 } } } })
      .expect(200);
    expect(res.body.progress.l.s).toMatchObject({ given: 'b', verdict: 'right', attempts: 2 });
  });

  it('keeps the larger attempt count even when the verdict does not change', async () => {
    const token = await tokenFor();
    await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { l: { s: { given: 'a', verdict: 'close', attempts: 9 } } } });
    const res = await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { l: { s: { given: 'a', verdict: 'close', attempts: 2 } } } });
    expect(res.body.progress.l.s.attempts).toBe(9);
  });

  it('merges a second lesson without touching the first', async () => {
    const token = await tokenFor();
    await request(app).put('/api/progress').set(auth(token)).send({ progress: sampleProgress });
    const res = await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({ progress: { 'oxygen-delivery': { 'flat-top': { given: '2', verdict: 'right', attempts: 1 } } } })
      .expect(200);
    expect(Object.keys(res.body.progress).sort()).toEqual(['cardiac-starling', 'oxygen-delivery']);
  });

  it("keeps one student out of another student's records", async () => {
    const mine = await tokenFor();
    const theirs = await tokenFor({ email: 'ben@example.edu' });
    await request(app).put('/api/progress').set(auth(mine)).send({ progress: sampleProgress });
    const res = await request(app).get('/api/progress').set(auth(theirs)).expect(200);
    expect(res.body.progress).toEqual({});
  });

  it('rejects a malformed body', async () => {
    const token = await tokenFor();
    for (const body of [
      {},
      { progress: 'nope' },
      { progress: { l: { s: { given: 'a', verdict: 'maybe', attempts: 1 } } } },
      { progress: { l: { s: { given: 'a', verdict: 'right', attempts: 0 } } } },
      { progress: { l: { s: { given: 'a', verdict: 'right' } } } },
    ]) {
      await request(app).put('/api/progress').set(auth(token)).send(body).expect(400);
    }
  });

  it('clears one lesson, or all of them', async () => {
    const token = await tokenFor();
    await request(app)
      .put('/api/progress')
      .set(auth(token))
      .send({
        progress: {
          one: { s: { given: 'a', verdict: 'right', attempts: 1 } },
          two: { s: { given: 'b', verdict: 'right', attempts: 1 } },
        },
      });

    await request(app).delete('/api/progress?lessonId=one').set(auth(token)).expect(204);
    let res = await request(app).get('/api/progress').set(auth(token));
    expect(Object.keys(res.body.progress)).toEqual(['two']);

    await request(app).delete('/api/progress').set(auth(token)).expect(204);
    res = await request(app).get('/api/progress').set(auth(token));
    expect(res.body.progress).toEqual({});
  });

  it('goes away with the student', async () => {
    // The foreign key cascades, so deleting a user leaves no orphan rows.
    const token = await tokenFor();
    await request(app).put('/api/progress').set(auth(token)).send({ progress: sampleProgress });
    db.prepare('DELETE FROM users').run();
    const left = db.prepare('SELECT COUNT(*) AS n FROM lesson_progress').get() as { n: number };
    expect(left.n).toBe(0);
  });
});
