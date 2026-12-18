import { pool } from '../../../config/database'; // Ajuste o caminho se necessário

export interface EventSongRow {
  event_id: string;
  song_id: string;
  position: number;
}

export class SetlistsRepository {
  
  // Adiciona uma música ao evento
  async addSong(eventId: string, songId: string, position: number, tone?: string, capo?: number): Promise<EventSongRow> {
    const query = `
      INSERT INTO event_songs (event_id, song_id, position, tone, capo) 
      VALUES ($1, $2, $3, $4, $5) 
      RETURNING *;
    `;
    const result = await pool.query(query, [eventId, songId, position, tone || null, capo || 0]);
    return result.rows[0];
  }

  // Atualiza tom e capo de uma música no evento (validando tenant)
  async updateSong(eventId: string, songId: string, tone?: string, capo?: number, organizationId?: string): Promise<EventSongRow | undefined> {
    const query = organizationId
      ? `
        UPDATE event_songs es
        SET tone = $3, capo = $4
        FROM events e
        WHERE es.event_id = e.id AND es.event_id = $1 AND es.song_id = $2 AND e.organization_id = $5
        RETURNING es.*;
      `
      : `
        UPDATE event_songs 
        SET tone = $3, capo = $4 
        WHERE event_id = $1 AND song_id = $2
        RETURNING *;
      `;
    const params = organizationId
      ? [eventId, songId, tone || null, capo || 0, organizationId]
      : [eventId, songId, tone || null, capo || 0];
    const result = await pool.query(query, params);
    return result.rows[0];
  }

  // Busca todas as músicas de um evento específico, já trazendo os dados da música e a cifra
  async getSetlistByEventId(eventId: string, organizationId?: string) {
    const query = organizationId
      ? `
        SELECT 
          es.position, 
          es.tone AS event_tone,
          es.capo AS event_capo,
          s.*, 
          s.chord_pro AS chordpro_content 
        FROM event_songs es 
        JOIN events e ON es.event_id = e.id
        JOIN songs s ON es.song_id = s.id 
        WHERE es.event_id = $1 AND e.organization_id = $2
        ORDER BY es.position ASC;
      `
      : `
        SELECT 
          es.position, 
          es.tone AS event_tone,
          es.capo AS event_capo,
          s.*, 
          s.chord_pro AS chordpro_content 
        FROM event_songs es 
        JOIN songs s ON es.song_id = s.id 
        WHERE es.event_id = $1 
        ORDER BY es.position ASC;
      `;
    const params = organizationId ? [eventId, organizationId] : [eventId];
    const result = await pool.query(query, params);
    return result.rows;
  }

  // Remove uma música do evento
  async removeSong(eventId: string, songId: string, organizationId?: string): Promise<void> {
    const query = organizationId
      ? `
        DELETE FROM event_songs es
        USING events e
        WHERE es.event_id = e.id AND es.event_id = $1 AND es.song_id = $2 AND e.organization_id = $3;
      `
      : `
        DELETE FROM event_songs 
        WHERE event_id = $1 AND song_id = $2;
      `;
    const params = organizationId ? [eventId, songId, organizationId] : [eventId, songId];
    await pool.query(query, params);
  }
}