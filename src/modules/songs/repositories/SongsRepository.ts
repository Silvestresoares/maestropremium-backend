import { pool } from '../../../config/database';

export interface SongRow {
  id: string;
  title: string;
  artist: string;
  tone: string;
  bpm: number;
  file_url: string;
  youtube_url?: string;
  spotify_url?: string;
  chord_pro: string;
  time_signature?: string;
  audio_files?: any[];
  sheet_music_files?: any[];
  sections?: any[];
  arrangement_json?: any[] | null;
  is_system_provided?: boolean;
  last_played_at?: string | null;
  times_played?: number;
  created_at: Date;
}

let ministerTonesEnsured = false;
async function ensureMinisterTonesTable() {
  if (ministerTonesEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS song_minister_tones (
      song_id UUID NOT NULL REFERENCES songs(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      preferred_tone VARCHAR(20) NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (song_id, user_id)
    );
  `);
  ministerTonesEnsured = true;
}

export class SongsRepository {
  async findAll(organization_id: string): Promise<SongRow[]> {
    const query = `
      SELECT
        s.id, s.title, s.artist, s.tone, s.bpm, s.file_url, s.youtube_url, s.spotify_url,
        s.chord_pro, s.time_signature, s.audio_files, s.sheet_music_files, s.sections,
        s.arrangement_json, COALESCE(s.is_system_provided, FALSE) AS is_system_provided, s.created_at,
        (
          SELECT MAX(e.date_time)
          FROM event_songs es
          JOIN events e ON e.id = es.event_id
          WHERE es.song_id = s.id AND e.organization_id = s.organization_id AND e.date_time <= NOW()
        ) AS last_played_at,
        (
          SELECT COUNT(*)::int
          FROM event_songs es
          JOIN events e ON e.id = es.event_id
          WHERE es.song_id = s.id AND e.organization_id = s.organization_id
        ) AS times_played
      FROM songs s
      WHERE s.organization_id = $1
      ORDER BY s.title ASC;
    `;
    const result = await pool.query(query, [organization_id]);
    return result.rows;
  }

  async getMinisterTones(songId: string) {
    await ensureMinisterTonesTable();
    const { CryptoService } = await import('../../../shared/utils/CryptoService');
    const { rows } = await pool.query(
      `SELECT smt.song_id, smt.user_id, smt.preferred_tone, smt.updated_at, u.name AS user_name
       FROM song_minister_tones smt
       JOIN users u ON u.id = smt.user_id
       WHERE smt.song_id = $1
       ORDER BY smt.updated_at DESC;`,
      [songId]
    );
    return rows.map((r) => ({
      ...r,
      user_name: CryptoService.decrypt(r.user_name),
    }));
  }

  async upsertMinisterTone(songId: string, userId: string, preferredTone: string) {
    await ensureMinisterTonesTable();
    const { rows } = await pool.query(
      `INSERT INTO song_minister_tones (song_id, user_id, preferred_tone, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (song_id, user_id)
       DO UPDATE SET preferred_tone = EXCLUDED.preferred_tone, updated_at = NOW()
       RETURNING *;`,
      [songId, userId, preferredTone]
    );
    return rows[0];
  }

  async findById(id: string, organization_id: string): Promise<SongRow | null> {
    const query = 'SELECT id, title, artist, tone, bpm, file_url, youtube_url, spotify_url, chord_pro, time_signature, audio_files, sheet_music_files, sections, arrangement_json, COALESCE(is_system_provided, FALSE) AS is_system_provided, created_at FROM songs WHERE id = $1 AND organization_id = $2;';
    const result = await pool.query(query, [id, organization_id]);
    return result.rows[0] || null;
  }

  async create({ title, artist, tone, bpm, file_url, youtube_url, spotify_url, chord_pro, time_signature, organization_id }: { title: string; artist: string; tone: string; bpm: number; file_url: string; youtube_url?: string; spotify_url?: string; chord_pro?: string; time_signature?: string; organization_id: string }): Promise<SongRow> {
    const query = `
      INSERT INTO songs (title, artist, tone, bpm, file_url, youtube_url, spotify_url, chord_pro, time_signature, organization_id)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id, title, artist, tone, bpm, file_url, youtube_url, spotify_url, chord_pro, time_signature, audio_files, sheet_music_files, sections, COALESCE(is_system_provided, FALSE) AS is_system_provided, created_at;
    `;
    const result = await pool.query(query, [title, artist, tone, bpm, file_url, youtube_url || null, spotify_url || null, chord_pro || null, time_signature || null, organization_id]);
    return result.rows[0];
  }

  async update({ id, title, artist, tone, bpm, youtube_url, spotify_url, chord_pro, time_signature, organization_id }: { id: string; title: string; artist: string; tone: string; bpm: number; youtube_url?: string; spotify_url?: string; chord_pro?: string; time_signature?: string; organization_id: string }): Promise<SongRow> {
    const query = `
      UPDATE songs 
      SET title = $1, artist = $2, tone = $3, bpm = $4, youtube_url = $5, spotify_url = $6, chord_pro = $7, time_signature = $8
      WHERE id = $9 AND organization_id = $10
      RETURNING id, title, artist, tone, bpm, file_url, youtube_url, spotify_url, chord_pro, time_signature, audio_files, sheet_music_files, sections, COALESCE(is_system_provided, FALSE) AS is_system_provided, created_at;
    `;
    const result = await pool.query(query, [title, artist, tone, bpm, youtube_url || null, spotify_url || null, chord_pro || null, time_signature || null, id, organization_id]);
    return result.rows[0];
  }

  async delete(id: string, organization_id: string): Promise<void> {
    const query = 'DELETE FROM songs WHERE id = $1 AND organization_id = $2;';
    await pool.query(query, [id, organization_id]);
  }

  async updateAudioFiles(id: string, organization_id: string, audio_files: any[]): Promise<void> {
    const query = 'UPDATE songs SET audio_files = $1 WHERE id = $2 AND organization_id = $3;';
    await pool.query(query, [JSON.stringify(audio_files), id, organization_id]);
  }

  async updateSheetMusicFiles(id: string, organization_id: string, sheet_music_files: any[]): Promise<void> {
    const query = 'UPDATE songs SET sheet_music_files = $1 WHERE id = $2 AND organization_id = $3;';
    await pool.query(query, [JSON.stringify(sheet_music_files), id, organization_id]);
  }

  async updateSections(id: string, organization_id: string, sections: any[]): Promise<void> {
    const query = 'UPDATE songs SET sections = $1 WHERE id = $2 AND organization_id = $3;';
    await pool.query(query, [JSON.stringify(sections), id, organization_id]);
  }

  async updateArrangement(id: string, organization_id: string, arrangement_json: any[] | null): Promise<void> {
    const query = 'UPDATE songs SET arrangement_json = $1 WHERE id = $2 AND organization_id = $3;';
    await pool.query(query, [arrangement_json ? JSON.stringify(arrangement_json) : null, id, organization_id]);
  }
}
