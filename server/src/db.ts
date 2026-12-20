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

export interface LessonProgressRow {
  id: number;
  user_id: number;
  lesson_id: string;
  step_id: string;
  given: string;
  verdict: 'right' | 'close' | 'wrong';
  attempts: number;
  updated_at: string;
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

    -- One row per student per lesson step. The unique constraint is what
    -- lets a sync be an upsert rather than a delete-and-rewrite, so two
    -- devices syncing at once cannot wipe each other's work.
    CREATE TABLE IF NOT EXISTS lesson_progress (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id  TEXT    NOT NULL,
      step_id    TEXT    NOT NULL,
      given      TEXT    NOT NULL,
      verdict    TEXT    NOT NULL CHECK (verdict IN ('right', 'close', 'wrong')),
      attempts   INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT    NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, lesson_id, step_id)
    );

    CREATE INDEX IF NOT EXISTS idx_progress_user ON lesson_progress(user_id);
  `);

  return db;
}
