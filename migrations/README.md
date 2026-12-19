# Registro de Migrations SQL

Todas as alterações de schema (novas tabelas, colunas e índices) no PostgreSQL são registradas abaixo em ordem numérica cronológica (`NNN_descricao.sql`), de forma idempotente (`IF NOT EXISTS`).

| # | Data | Origem / Arquivo | Descrição |
|---|---|---|---|
| `001` | 2026-08-25 | [migration-add-asaas-subscriptions.ts](../src/migration-add-asaas-subscriptions.ts) | Colunas de assinatura Asaas em `organizations` (`subscription_status`, `subscription_expires_at`, `asaas_*`). |
| `002` | 2026-08-25 | [migration-add-audio-files.ts](../src/migration-add-audio-files.ts) | Coluna `audio_files` (`JSONB`) em `songs` para multitracks e kits de voz. |
| `003` | 2026-08-25 | [migration-add-password-reset.ts](../src/migration-add-password-reset.ts) | Colunas `reset_password_token` e `reset_password_expires` em `users`. |
| `004` | 2026-08-25 | [migration-add-sheet-music.ts](../src/migration-add-sheet-music.ts) | Coluna `sheet_music_files` (`JSONB`) em `songs`. |
| `005` | 2026-08-25 | [migration-annotations-event-id.ts](../src/migration-annotations-event-id.ts) | Coluna `event_id` em `song_annotations` para notas por culto. |
| `006` | 2026-08-26 | [migration-add-event-attachments.ts](../src/migration-add-event-attachments.ts) | Tabela `event_attachments` para anexos de liturgia/ordem nos eventos. |
| `007` | 2026-12-17 | [migration-add-phone-and-integrations.ts](../src/migration-add-phone-and-integrations.ts) | Telefone LGPD (`phone`, `phone_hash`) em `users`, colunas de integração Evolution/WhatsApp em `organizations` e tabela `integration_logs`. |
| `008` | 2026-12-17 | [migration-add-whatsapp-preferences.ts](../src/migration-add-whatsapp-preferences.ts) | Coluna `whatsapp_settings` (`JSONB`) em `organizations`. |
| `009` | 2026-12-17 | [migration-add-event-team-status.ts](../src/migration-add-event-team-status.ts) | Coluna `status` (`pendente`/`confirmado`/`recusado`) em `event_team`. |
| `010` | 2026-12-17 | [migration-add-rehearsal-datetime.ts](../src/migration-add-rehearsal-datetime.ts) | Coluna `rehearsal_date_time` em `events`. |
| `011` | 2026-12-18 | Schemas idempotentes nos módulos (`users`, `songs`, `events`, `schedules`) | Tabela `password_reset_otps`, `users.token_version`, `song_minister_tones`, `event_service_items` e `user_blockout_dates` (incluindo `allow_force`). |
| `012` | 2026-12-19 | [012_catalog_offers_and_branding.sql](./012_catalog_offers_and_branding.sql) / [migration-add-catalog-offers-and-branding.ts](../src/migration-add-catalog-offers-and-branding.ts) | Adiciona `songs.is_system_provided`, `organizations.logo_url`, `organizations.show_org_logo_on_charts`, e cria as tabelas `song_offers` e `song_requests`. |
