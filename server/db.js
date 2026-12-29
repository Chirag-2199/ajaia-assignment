import { mkdirSync } from 'node:fs';
import { createClient } from '@libsql/client';

export const SEED_USERS = [
  { id: 'u_alice', name: 'Alice Sharma', email: 'alice@example.com' },
  { id: 'u_bob', name: 'Bob Mehta', email: 'bob@example.com' },
  { id: 'u_carol', name: 'Carol Iyer', email: 'carol@example.com' },
];

/** Local SQLite file by default; a hosted Turso database when DATABASE_URL is set. */
export async function openDb(url = process.env.DATABASE_URL) {
  if (!url) {
    if (process.env.VERCEL) throw new Error('DATABASE_URL is required on Vercel.');
    mkdirSync('data', { recursive: true });
    url = 'file:data/app.db';
  }
  const db = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  await db.batch(
    [
      `CREATE TABLE IF NOT EXISTS users (
         id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE)`,
      `CREATE TABLE IF NOT EXISTS documents (
         id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES users(id),
         title TEXT NOT NULL, content TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
         created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      `CREATE TABLE IF NOT EXISTS shares (
         document_id TEXT NOT NULL REFERENCES documents(id), user_id TEXT NOT NULL REFERENCES users(id),
         role TEXT NOT NULL CHECK (role IN ('viewer','editor')),
         PRIMARY KEY (document_id, user_id))`,
      ...SEED_USERS.map((u) => ({
        sql: 'INSERT OR IGNORE INTO users (id, name, email) VALUES (?, ?, ?)',
        args: [u.id, u.name, u.email],
      })),
    ],
    'write',
  );
  return db;
}
