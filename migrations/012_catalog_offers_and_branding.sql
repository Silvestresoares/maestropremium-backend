-- 001_catalog_offers_and_branding.sql
-- Data: 2026-12-19
-- Descricao: Origem da cifra (is_system_provided), identidade visual da organizacao (logo_url, show_org_logo_on_charts), ofertas de musicas do SuperAdmin (song_offers) e pedidos de musicas (song_requests).

BEGIN;

ALTER TABLE songs
ADD COLUMN IF NOT EXISTS is_system_provided BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE organizations
ADD COLUMN IF NOT EXISTS logo_url TEXT,
ADD COLUMN IF NOT EXISTS show_org_logo_on_charts BOOLEAN NOT NULL DEFAULT TRUE;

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

CREATE INDEX IF NOT EXISTS idx_song_offers_org_status
ON song_offers (organization_id, status);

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

CREATE INDEX IF NOT EXISTS idx_song_requests_org_created
ON song_requests (organization_id, created_at DESC);

COMMIT;
