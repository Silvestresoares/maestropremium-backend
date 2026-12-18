import { pool } from '../../config/database';

let ensuredPromise: Promise<void> | null = null;

export async function ensureTokenVersionColumn(): Promise<void> {
  if (!ensuredPromise) {
    ensuredPromise = pool
      .query('ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 1;')
      .then(() => undefined)
      .catch((err) => {
        ensuredPromise = null;
        throw err;
      });
  }
  await ensuredPromise;
}

export async function getUserTokenVersion(userId: string | number): Promise<number | null> {
  await ensureTokenVersionColumn();
  const { rows } = await pool.query('SELECT token_version FROM users WHERE id = $1 LIMIT 1;', [userId]);
  if (rows.length === 0) return null;
  return Number(rows[0].token_version ?? 1);
}

export async function bumpUserTokenVersion(userId: string | number): Promise<void> {
  await ensureTokenVersionColumn();
  await pool.query('UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = $1;', [userId]);
}
