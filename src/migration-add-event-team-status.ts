import { pool } from './config/database';

async function runMigration() {
  console.log('⏳ Conectando ao banco para adicionar status em event_team...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE event_team
      ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'pendente',
      ADD COLUMN IF NOT EXISTS justification TEXT;
    `);

    await client.query('COMMIT');
    console.log('✅ SUCESSO: Colunas status e justification adicionadas em event_team!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na migração event_team:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
