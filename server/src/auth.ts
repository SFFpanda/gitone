import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role } from './db';

export interface TokenPayload {
  id: number;
  email: string;
  role: Role;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: TokenPayload;
    }
  }
}

const SALT_ROUNDS = 10;
const TOKEN_LIFETIME = '7d';

/**
 * The signing secret. In production it must come from the environment; the
 * development fallback is random per process, so tokens do not survive a
 * restart and a forgotten secret can never ship as a known constant.
 */
export function tokenSecret(): string {
  const fromEnv = process.env.JWT_SECRET;
  if (fromEnv && fromEnv.length >= 16) return fromEnv;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set to at least 16 characters in production');
  }
  cachedDevSecret ??= Math.random().toString(36) + Date.now().toString(36) + Math.random().toString(36);
  return cachedDevSecret;
}
let cachedDevSecret: string | undefined;

export const hashPassword = (plain: string) => bcrypt.hash(plain, SALT_ROUNDS);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

export const signToken = (payload: TokenPayload) =>
  jwt.sign(payload, tokenSecret(), { expiresIn: TOKEN_LIFETIME });

export function readToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, tokenSecret());
    if (typeof decoded === 'string') return null;
    return { id: decoded.id, email: decoded.email, role: decoded.role };
  } catch {
    return null;
  }
}

/** Rejects the request unless it carries a valid bearer token. */
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Sign in to continue' });
  }
  const payload = readToken(token);
  if (!payload) return res.status(401).json({ error: 'Your session has expired' });
  req.user = payload;
  next();
}

/** Rejects the request unless the signed-in user holds one of these roles. */
export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have access to this' });
    }
    next();
  };
}

/** Reads the token if one is present, but allows the request either way. */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  if (scheme === 'Bearer' && token) {
    const payload = readToken(token);
    if (payload) req.user = payload;
  }
  next();
}
