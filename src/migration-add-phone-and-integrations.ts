import { pool } from './config/database';

async function runMigration() {
  console.log('⏳ Conectando ao banco para migração de telefone e integrações...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE users
      ADD COLUMN IF NOT EXISTS phone TEXT,
      ADD COLUMN IF NOT EXISTS phone_hash VARCHAR(255);
    `);

    await client.query(`
      ALTER TABLE users
      ALTER COLUMN phone TYPE TEXT;
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_users_phone_hash ON users (phone_hash);
    `);

    await client.query(`
      ALTER TABLE organizations
      ADD COLUMN IF NOT EXISTS evolution_instance VARCHAR(255),
      ADD COLUMN IF NOT EXISTS n8n_webhook_url TEXT;
    `);

    await client.query('COMMIT');
    console.log('✅ SUCESSO: Colunas de telefone (LGPD) e integrações (Evolution/n8n) aplicadas!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na migração de telefone e integrações:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
