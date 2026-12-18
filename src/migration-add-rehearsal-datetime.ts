import { pool } from './config/database';

async function runMigration() {
  console.log('⏳ Conectando ao banco para adicionar rehearsal_date_time em events...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE events
      ADD COLUMN IF NOT EXISTS rehearsal_date_time TIMESTAMP WITH TIME ZONE;
    `);

    await client.query('COMMIT');
    console.log('✅ SUCESSO: Coluna rehearsal_date_time adicionada em events!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na migração rehearsal_date_time:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
