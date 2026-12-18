import { pool } from '../../../config/database';
import { CreateEventRawData, CreateScheduleRawData } from '../schemas/schedules.schema';
import { CryptoService } from '../../../shared/utils/CryptoService';

export interface EventRow {
  id: string;
  title: string;
  description: string | null;
  date_time: Date;
  created_at: Date;
}

export interface ScheduleRow {
  id: string;
  event_id: string;
  user_id: string; // Atualizado para UUID (string)
  skill_id: string;
  status: 'pendente' | 'confirmado' | 'recusado';
  justification: string | null;
  created_at: Date;
}

export class SchedulesRepository {
  // Cria um novo evento (Culto/Ensaio)
  async createEvent({ title, description, date_time }: CreateEventRawData, organization_id: string): Promise<EventRow> {
    const query = `
      INSERT INTO events (title, description, date_time, organization_id)
      VALUES ($1, $2, $3, $4)
      RETURNING id, title, description, date_time, created_at;
    `;
    const result = await pool.query(query, [title, description || null, date_time, organization_id]);
    return result.rows[0];
  }

  // Verifica se o voluntário já está escalado naquela exata função para aquele evento
  async findDuplicate(event_id: string, user_id: string, skill_id: string): Promise<ScheduleRow | null> {
    const query = `
      SELECT id, event_id, user_id, skill_id, status, justification, created_at 
      FROM schedules 
      WHERE event_id = $1 AND user_id = $2 AND skill_id = $3;
    `;
    const result = await pool.query(query, [event_id, user_id, skill_id]);
    return result.rows[0] || null;
  }

  // Cria a escala do voluntário
  async createSchedule({ event_id, user_id, skill_id }: CreateScheduleRawData): Promise<ScheduleRow> {
    const query = `
      INSERT INTO schedules (event_id, user_id, skill_id)
      VALUES ($1, $2, $3)
      RETURNING id, event_id, user_id, skill_id, status, justification, created_at;
    `;
    const result = await pool.query(query, [event_id, user_id, skill_id]);
    return result.rows[0];
  }

  // Atualiza status (confirmado/recusado) e justificativa da escala
  async updateStatus(
    id: string,
    status: 'pendente' | 'confirmado' | 'recusado',
    justification?: string
  ): Promise<ScheduleRow | null> {
    const query = `
      UPDATE schedules
      SET status = $1, justification = COALESCE($2, justification)
      WHERE id = $3
      RETURNING id, event_id, user_id, skill_id, status, justification, created_at;
    `;
    const result = await pool.query(query, [status, justification ?? null, id]);
    return result.rows[0] || null;
  }

  async findLatestPendingByUser(userId: string) {
    const query = `
      SELECT s.id, s.event_id, e.title AS event_title, e.date_time AS event_date_time
      FROM schedules s
      INNER JOIN events e ON e.id = s.event_id
      WHERE s.user_id = $1
        AND s.status = 'pendente'
        AND e.date_time >= NOW()
      ORDER BY e.date_time ASC
      LIMIT 1;
    `;
    const result = await pool.query(query, [userId]);
    return result.rows[0] || null;
  }

  async findNotificationContext(scheduleId: string) {
    const query = `
      SELECT
        s.id AS schedule_id,
        s.status,
        e.id AS event_id,
        e.title AS event_title,
        e.date_time AS event_date_time,
        e.organization_id,
        o.n8n_webhook_url,
        o.evolution_instance,
        u.id AS user_id,
        u.name AS user_name,
        u.phone AS user_phone,
        sk.name AS skill_name
      FROM schedules s
      INNER JOIN events e ON e.id = s.event_id
      INNER JOIN users u ON u.id = s.user_id
      LEFT JOIN skills sk ON sk.id = s.skill_id
      LEFT JOIN organizations o ON o.id = e.organization_id
      WHERE s.id = $1
      LIMIT 1;
    `;
    const result = await pool.query(query, [scheduleId]);
    const row = result.rows[0];
    if (!row) return null;

    return {
      ...row,
      user_name: row.user_name ? CryptoService.decrypt(row.user_name) : null,
      user_phone: row.user_phone ? CryptoService.decrypt(row.user_phone) : null,
    };
  }

  async findUpcoming(hours = 48) {
    const query = `
      SELECT
        s.id AS schedule_id,
        s.status,
        e.id AS event_id,
        e.title AS event_title,
        e.date_time AS event_date_time,
        e.organization_id,
        o.n8n_webhook_url,
        o.evolution_instance,
        u.id AS user_id,
        u.name AS user_name,
        u.phone AS user_phone,
        sk.name AS skill_name
      FROM schedules s
      INNER JOIN events e ON e.id = s.event_id
      INNER JOIN users u ON u.id = s.user_id
      LEFT JOIN skills sk ON sk.id = s.skill_id
      LEFT JOIN organizations o ON o.id = e.organization_id
      WHERE e.date_time >= NOW()
        AND e.date_time <= NOW() + ($1 || ' hours')::INTERVAL
        AND s.status IN ('pendente', 'confirmado')
        AND COALESCE((o.whatsapp_settings->>'reminders_24h')::boolean, true) = true
      ORDER BY e.date_time ASC;
    `;
    const result = await pool.query(query, [String(hours)]);
    return result.rows.map((row) => ({
      ...row,
      user_name: row.user_name ? CryptoService.decrypt(row.user_name) : null,
      user_phone: row.user_phone ? CryptoService.decrypt(row.user_phone) : null,
    }));
  }
}