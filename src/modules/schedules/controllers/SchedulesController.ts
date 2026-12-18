import { Request, Response } from 'express';
import { createEventSchema, createScheduleSchema } from '../schemas/schedules.schema';
import { SchedulesRepository } from '../repositories/SchedulesRepository';
import { CreateScheduleService } from '../services/CreateScheduleService';
import { pool } from '../../../config/database';
import { CryptoService } from '../../../shared/utils/CryptoService';

let blockoutTableEnsured = false;
export async function ensureBlockoutsTable(): Promise<void> {
  if (blockoutTableEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_blockout_dates (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      organization_id UUID NOT NULL,
      start_date DATE NOT NULL,
      end_date DATE NOT NULL,
      reason TEXT,
      allow_force BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE user_blockout_dates ADD COLUMN IF NOT EXISTS allow_force BOOLEAN NOT NULL DEFAULT FALSE;
  `);
  blockoutTableEnsured = true;
}

export class SchedulesController {
  // POST /schedules/events
  async createEvent(request: Request, response: Response): Promise<Response> {
    try {
      const validatedData = createEventSchema.parse(request.body);
      
      const schedulesRepository = new SchedulesRepository();
      const event = await schedulesRepository.createEvent(validatedData, request.user!.organization_id);

      return response.status(201).json(event);
    } catch (error) {
      console.error('Erro ao criar evento:', error);
      return response.status(400).json({ error: 'Erro ao criar evento. Verifique os dados enviados.' });
    }
  }

  // POST /schedules
  async createSchedule(request: Request, response: Response): Promise<Response> {
    try {
      const validatedData = createScheduleSchema.parse(request.body);

      const createScheduleService = new CreateScheduleService();
      const schedule = await createScheduleService.execute(validatedData);

      return response.status(201).json(schedule);
    } catch (error: any) {
      console.error('Erro ao escalar usuário:', error);
      
      // Verifica se é erro de Foreign Key (usuário não existe, evento não existe ou skill não existe)
      if (error.code === '23503') {
        return response.status(400).json({ error: 'Erro de referência. O evento, usuário ou habilidade informada não existe no banco de dados.' });
      }

      return response.status(400).json({ error: error.message || 'Erro ao escalar usuário.' });
    }
  }

  // GET /schedules/blockouts
  async listBlockouts(request: Request, response: Response): Promise<Response> {
    await ensureBlockoutsTable();
    const currentUser = request.user!;
    const onlyMine = request.query.mine === 'true';

    const query = onlyMine
      ? `SELECT b.*, u.name AS user_name
         FROM user_blockout_dates b
         JOIN users u ON u.id = b.user_id
         WHERE b.user_id = $1 AND b.organization_id = $2 AND b.end_date >= CURRENT_DATE
         ORDER BY b.start_date ASC;`
      : `SELECT b.*, u.name AS user_name
         FROM user_blockout_dates b
         JOIN users u ON u.id = b.user_id
         WHERE b.organization_id = $1 AND b.end_date >= CURRENT_DATE
         ORDER BY b.start_date ASC;`;

    const params = onlyMine ? [currentUser.id, currentUser.organization_id] : [currentUser.organization_id];
    const { rows } = await pool.query(query, params);
    const decrypted = rows.map((r) => ({
      ...r,
      user_name: CryptoService.decrypt(r.user_name),
    }));
    return response.json(decrypted);
  }

  // POST /schedules/blockouts
  async createBlockout(request: Request, response: Response): Promise<Response> {
    await ensureBlockoutsTable();
    const currentUser = request.user!;
    const { start_date, end_date, reason, user_id, allow_force } = request.body;

    if (!start_date) {
      return response.status(400).json({ error: 'Data inicial é obrigatória.' });
    }

    const effectiveEndDate = end_date || start_date;
    if (effectiveEndDate < start_date) {
      return response.status(400).json({ error: 'A data final não pode ser anterior à data inicial.' });
    }

    const targetUserId = user_id && currentUser.role === 'admin' ? String(user_id) : currentUser.id;
    const overlapCheck = await pool.query(
      `SELECT id
       FROM user_blockout_dates
       WHERE user_id = $1
         AND organization_id = $2
         AND start_date <= $3::date
         AND end_date >= $4::date
       LIMIT 1;`,
      [targetUserId, currentUser.organization_id, effectiveEndDate, start_date]
    );
    if (overlapCheck.rows.length > 0) {
      return response.status(409).json({
        error: 'Já existe uma indisponibilidade registrada que inclui ou sobrepõe este período.',
      });
    }

    const { rows } = await pool.query(
      `INSERT INTO user_blockout_dates (user_id, organization_id, start_date, end_date, reason, allow_force)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *;`,
      [targetUserId, currentUser.organization_id, start_date, effectiveEndDate, reason?.trim() || null, Boolean(allow_force)]
    );
    return response.status(201).json(rows[0]);
  }

  // DELETE /schedules/blockouts/:id
  async deleteBlockout(request: Request, response: Response): Promise<Response> {
    await ensureBlockoutsTable();
    const currentUser = request.user!;
    const { id } = request.params;

    const query =
      currentUser.role === 'admin'
        ? 'DELETE FROM user_blockout_dates WHERE id = $1 AND organization_id = $2;'
        : 'DELETE FROM user_blockout_dates WHERE id = $1 AND user_id = $2 AND organization_id = $3;';
    const params =
      currentUser.role === 'admin'
        ? [id, currentUser.organization_id]
        : [id, currentUser.id, currentUser.organization_id];

    await pool.query(query, params);
    return response.status(204).send();
  }
}