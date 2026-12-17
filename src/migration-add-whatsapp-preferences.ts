import { pool } from './config/database';

async function runMigration() {
  console.log('⏳ Conectando ao banco para adicionar whatsapp_settings...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE organizations
      ADD COLUMN IF NOT EXISTS whatsapp_settings JSONB DEFAULT '{"schedule_created":true,"event_team_added":true,"setlist_updated":true,"user_invited":true,"reminders_24h":true}'::jsonb;
    `);

    await client.query('COMMIT');
    console.log('✅ SUCESSO: Coluna whatsapp_settings adicionada em organizations!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na migração whatsapp_settings:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
