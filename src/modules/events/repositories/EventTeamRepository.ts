import { pool } from '../../../config/database';

export class EventTeamRepository {
  async addTeamMember(eventId: string, userId: string, assignment: string) {
    const query = `
      INSERT INTO event_team (event_id, user_id, assignment)
      VALUES ($1, $2, $3)
      ON CONFLICT (event_id, user_id) 
      DO UPDATE SET assignment = EXCLUDED.assignment
      RETURNING *;
    `;
    const { rows } = await pool.query(query, [eventId, userId, assignment]);
    return rows[0];
  }

  async removeTeamMember(eventId: string, userId: string) {
    const query = `
      DELETE FROM event_team 
      WHERE event_id = $1 AND user_id = $2;
    `;
    await pool.query(query, [eventId, userId]);
  }

  async applyTeamTransactional(eventId: string, members: { user_id: string; assignment: string }[]) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const query = `
        INSERT INTO event_team (event_id, user_id, assignment)
        VALUES ($1, $2, $3)
        ON CONFLICT (event_id, user_id) 
        DO UPDATE SET assignment = EXCLUDED.assignment;
      `;
      
      for (const member of members) {
        await client.query(query, [eventId, member.user_id, member.assignment]);
      }
      
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async findLatestPendingByUser(userId: string) {
    const query = `
      SELECT et.event_id, et.user_id, et.assignment, COALESCE(et.status, 'pendente') AS status,
             e.title AS event_title, e.date_time AS event_date_time
      FROM event_team et
      INNER JOIN events e ON e.id = et.event_id
      WHERE et.user_id = $1
        AND COALESCE(et.status, 'pendente') = 'pendente'
        AND e.date_time >= NOW() - INTERVAL '12 hours'
      ORDER BY e.date_time ASC
      LIMIT 1;
    `;
    const result = await pool.query(query, [userId]);
    return result.rows[0] || null;
  }

  async updateStatus(
    eventId: string,
    userId: string,
    status: 'pendente' | 'confirmado' | 'recusado',
    justification?: string
  ) {
    const query = `
      UPDATE event_team
      SET status = $1, justification = COALESCE($2, justification)
      WHERE event_id = $3 AND user_id = $4
      RETURNING event_id, user_id, assignment, status, justification;
    `;
    const result = await pool.query(query, [status, justification ?? null, eventId, userId]);
    return result.rows[0] || null;
  }
}
