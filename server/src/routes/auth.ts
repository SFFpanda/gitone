import type Database from 'better-sqlite3';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, requireAuth, signToken, verifyPassword } from '../auth';
import type { UserRow } from '../db';

const registerBody = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(200),
  // A new account may only ever be a student or an instructor. Admin is
  // granted deliberately, never by anyone filling in the sign-up form.
  role: z.enum(['student', 'instructor']).optional(),
});

const loginBody = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

/** Everything about a user that is safe to send back. */
const publicUser = (u: UserRow) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  createdAt: u.created_at,
});

export function authRoutes(db: Database.Database) {
  const router = Router();

  const findByEmail = db.prepare<[string], UserRow>('SELECT * FROM users WHERE email = ?');
  const findById = db.prepare<[number], UserRow>('SELECT * FROM users WHERE id = ?');
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
  );

  router.post('/register', async (req, res) => {
    const parsed = registerBody.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Check the form', details: parsed.error.flatten().fieldErrors });
    }
    const { name, email, password, role = 'student' } = parsed.data;

    if (findByEmail.get(email)) {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }

    const result = insertUser.run(name, email, await hashPassword(password), role);
    const user = findById.get(Number(result.lastInsertRowid))!;
    return res.status(201).json({ user: publicUser(user), token: signToken({ id: user.id, email: user.email, role: user.role }) });
  });

  router.post('/login', async (req, res) => {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Enter your email and password' });

    const user = findByEmail.get(parsed.data.email);
    // Always run a comparison, even when the email is unknown, so the reply
    // takes the same time either way and cannot be used to discover which
    // addresses have accounts.
    const hash = user?.password_hash ?? '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
    const ok = await verifyPassword(parsed.data.password, hash);

    if (!user || !ok) return res.status(401).json({ error: 'Email or password is incorrect' });
    return res.json({ user: publicUser(user), token: signToken({ id: user.id, email: user.email, role: user.role }) });
  });

  router.get('/me', requireAuth, (req, res) => {
    const user = findById.get(req.user!.id);
    if (!user) return res.status(404).json({ error: 'Account not found' });
    return res.json({ user: publicUser(user) });
  });

  return router;
}
