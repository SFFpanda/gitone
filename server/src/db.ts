import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export type Role = 'student' | 'instructor' | 'admin';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  created_at: string;
}

export interface ExperimentRow {
  id: number;
  user_id: number;
  simulator_id: string;
  title: string;
  params: string;
  notes: string | null;
  share_id: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * Opens the database and makes sure the schema is in place.
 * Pass ':memory:' for tests.
 */
export function openDatabase(file: string): Database.Database {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file);

  // Foreign keys are off by default in SQLite and must be enabled per
  // connection, or ON DELETE CASCADE silently does nothing.
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT    NOT NULL,
      role          TEXT    NOT NULL DEFAULT 'student'
                            CHECK (role IN ('student', 'instructor', 'admin')),
      created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS experiments (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      simulator_id TEXT    NOT NULL,
      title        TEXT    NOT NULL,
      params       TEXT    NOT NULL,
      notes        TEXT,
      share_id     TEXT    UNIQUE,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
      updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_experiments_user ON experiments(user_id);
    CREATE INDEX IF NOT EXISTS idx_experiments_sim  ON experiments(simulator_id);
  `);

  return db;
}
