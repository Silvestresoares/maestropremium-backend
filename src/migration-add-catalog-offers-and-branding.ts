import { pool } from './config/database';

async function runMigration() {
  console.log('⏳ Executando migração de ofertas de músicas, pedidos e identidade visual...');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await client.query(`
      ALTER TABLE songs
      ADD COLUMN IF NOT EXISTS is_system_provided BOOLEAN NOT NULL DEFAULT FALSE;
    `);

    await client.query(`
      ALTER TABLE organizations
      ADD COLUMN IF NOT EXISTS logo_url TEXT,
      ADD COLUMN IF NOT EXISTS show_org_logo_on_charts BOOLEAN NOT NULL DEFAULT TRUE;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS song_offers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        source_song_id UUID,
        title VARCHAR(255) NOT NULL,
        artist VARCHAR(255),
        tone VARCHAR(20) NOT NULL DEFAULT 'C',
        bpm INT NOT NULL DEFAULT 70,
        time_signature VARCHAR(20) DEFAULT '4/4',
        chord_pro TEXT,
        sections JSONB NOT NULL DEFAULT '[]'::jsonb,
        audio_files JSONB NOT NULL DEFAULT '[]'::jsonb,
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        responded_at TIMESTAMPTZ
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_song_offers_org_status
      ON song_offers (organization_id, status);
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS song_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        artist VARCHAR(255),
        reference_link TEXT,
        notes TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_song_requests_org_created
      ON song_requests (organization_id, created_at DESC);
    `);

    await client.query('COMMIT');
    console.log('✅ SUCESSO: Migração de catálogo, pedidos e identidade visual aplicada!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na migração:', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

runMigration();
