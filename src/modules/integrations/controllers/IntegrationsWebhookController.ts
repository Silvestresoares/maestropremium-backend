import { Request, Response } from 'express';
import { z } from 'zod';
import { pool } from '../../../config/database';
import { CryptoService } from '../../../shared/utils/CryptoService';
import { SchedulesRepository } from '../../schedules/repositories/SchedulesRepository';
import { EventTeamRepository } from '../../events/repositories/EventTeamRepository';
import { SongsRepository } from '../../songs/repositories/SongsRepository';
import { UsersRepository } from '../../users/repositories/UsersRepository';
import { PuppeteerGenerator } from '../../../shared/utils/PuppeteerGenerator';
import { evolutionService } from '../services/EvolutionService';
import { automationDispatcher } from '../services/AutomationDispatcher';

const scheduleResponseSchema = z
  .object({
    action: z.literal('schedule_response'),
    schedule_id: z.string().uuid('schedule_id inválido').optional(),
    phone: z.string().min(8, 'Telefone inválido').optional(),
    status: z.enum(['confirmado', 'recusado']),
    justification: z.string().max(500).optional(),
  })
  .refine((data) => Boolean(data.schedule_id || data.phone), {
    message: 'Informe schedule_id ou phone.',
  });

const sendSongPdfSchema = z.object({
  song_id: z.string().uuid('song_id inválido'),
  organization_id: z.string().uuid('organization_id inválido'),
  to: z.string().min(8, 'Número de destino obrigatório'),
  style: z.string().optional().default('cifra-pro'),
  columns: z.union([z.string(), z.number()]).optional().default('2'),
  visualTone: z.string().optional(),
  capo: z.union([z.string(), z.number()]).optional(),
  caption: z.string().optional(),
});

const DEFAULT_WHATSAPP_SETTINGS = {
  schedule_created: true,
  event_team_added: true,
  setlist_updated: true,
  user_invited: true,
  reminders_24h: true,
};

const whatsappSettingsSchema = z
  .object({
    schedule_created: z.boolean().optional(),
    event_team_added: z.boolean().optional(),
    setlist_updated: z.boolean().optional(),
    user_invited: z.boolean().optional(),
    reminders_24h: z.boolean().optional(),
  })
  .optional();

const updateSettingsSchema = z.object({
  evolution_instance: z.string().max(255).nullable().optional(),
  n8n_webhook_url: z
    .string()
    .url('URL do webhook n8n inválida')
    .nullable()
    .optional()
    .or(z.literal('')),
  whatsapp_settings: whatsappSettingsSchema,
});

function isAuthorizedWebhook(request: Request): boolean {
  const expectedSecret = process.env.N8N_WEBHOOK_SECRET;
  if (!expectedSecret) {
    return process.env.NODE_ENV !== 'production';
  }
  const receivedSecret = request.headers['x-maestro-secret'];
  return receivedSecret === expectedSecret;
}

/**
 * Recebe webhooks de retorno do n8n / Evolution API e expõe status de conexão.
 */
export class IntegrationsWebhookController {
  async handleN8nWebhook(request: Request, response: Response): Promise<Response> {
    if (!isAuthorizedWebhook(request)) {
      return response.status(401).json({ error: 'Unauthorized Webhook' });
    }

    const parsed = scheduleResponseSchema.safeParse(request.body);
    if (!parsed.success) {
      return response.status(400).json({
        error: 'Payload de webhook inválido.',
        details: parsed.error.flatten(),
      });
    }

    const { schedule_id, phone, status, justification } = parsed.data;
    const schedulesRepository = new SchedulesRepository();

    let targetScheduleId = schedule_id;
    let eventTitle: string | null = null;
    let userName: string | null = null;

    if (!targetScheduleId && phone) {
      const cleanPhone = phone.replace(/@.*/, '').replace(/\D/g, '');
      const usersRepository = new UsersRepository();
      const user = await usersRepository.findByPhoneHash(cleanPhone);

      if (!user) {
        return response.status(404).json({ error: 'Músico não encontrado para este telefone.' });
      }
      userName = user.name;

      const pending = await schedulesRepository.findLatestPendingByUser(String(user.id));
      if (pending) {
        targetScheduleId = pending.id;
        eventTitle = pending.event_title || null;
      } else {
        const eventTeamRepository = new EventTeamRepository();
        const pendingTeam = await eventTeamRepository.findLatestPendingByUser(String(user.id));
        if (!pendingTeam) {
          return response.status(404).json({ error: 'Nenhuma escala pendente encontrada para este músico.' });
        }

        const updatedTeam = await eventTeamRepository.updateStatus(
          pendingTeam.event_id,
          String(user.id),
          status,
          justification
        );

        return response.status(200).json({
          ok: true,
          schedule: updatedTeam,
          user_name: userName,
          event_title: pendingTeam.event_title || null,
        });
      }
    }

    const updated = await schedulesRepository.updateStatus(targetScheduleId!, status, justification);

    if (!updated) {
      return response.status(404).json({ error: 'Escala não encontrada.' });
    }

    return response.status(200).json({
      ok: true,
      schedule: updated,
      user_name: userName,
      event_title: eventTitle,
    });
  }

  async getUpcomingSchedules(request: Request, response: Response): Promise<Response> {
    if (!isAuthorizedWebhook(request)) {
      return response.status(401).json({ error: 'Unauthorized Webhook' });
    }

    const rawHours = Number(request.query.hours ?? 48);
    const hours = Number.isFinite(rawHours) ? Math.min(Math.max(Math.trunc(rawHours), 1), 168) : 48;

    const schedulesRepository = new SchedulesRepository();
    const schedules = await schedulesRepository.findUpcoming(hours);

    return response.status(200).json({
      hours,
      count: schedules.length,
      schedules,
    });
  }

  async getConfirmedRepertoireReminders(request: Request, response: Response): Promise<Response> {
    if (!isAuthorizedWebhook(request)) {
      return response.status(401).json({ error: 'Unauthorized Webhook' });
    }

    const rawHours = Number(request.query.hours ?? 24);
    const hours = Number.isFinite(rawHours) ? Math.min(Math.max(Math.trunc(rawHours), 1), 168) : 24;
    const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

    const query = `
      WITH confirmed_members AS (
        SELECT et.event_id, et.user_id, et.assignment
        FROM event_team et
        WHERE et.status = 'confirmado'
        UNION
        SELECT s.event_id, s.user_id, COALESCE(sk.name, 'Equipe') AS assignment
        FROM schedules s
        LEFT JOIN skills sk ON sk.id = s.skill_id
        WHERE s.status = 'confirmado'
      )
      SELECT
        e.id AS event_id,
        e.title AS event_title,
        e.description AS event_description,
        e.date_time AS event_date_time,
        e.rehearsal_date_time,
        o.evolution_instance,
        u.id AS user_id,
        u.name AS user_name,
        u.phone AS user_phone,
        cm.assignment,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'title', sg.title,
                'tone', COALESCE(NULLIF(es.tone, ''), sg.tone)
              ) ORDER BY es.position ASC
            )
            FROM event_songs es
            INNER JOIN songs sg ON sg.id = es.song_id
            WHERE es.event_id = e.id
          ),
          '[]'::json
        ) AS songs
      FROM confirmed_members cm
      INNER JOIN events e ON e.id = cm.event_id
      INNER JOIN users u ON u.id = cm.user_id
      LEFT JOIN organizations o ON o.id = e.organization_id
      WHERE e.date_time >= NOW()
        AND e.date_time <= NOW() + ($1 || ' hours')::INTERVAL
        AND u.phone IS NOT NULL
        AND COALESCE((o.whatsapp_settings->>'reminders_24h')::boolean, true) = true
      ORDER BY e.date_time ASC;
    `;

    const result = await pool.query(query, [String(hours)]);
    const reminders = result.rows
      .map((row) => ({
        ...row,
        user_name: row.user_name ? CryptoService.decrypt(row.user_name) : null,
        user_phone: row.user_phone ? CryptoService.decrypt(row.user_phone) : null,
        songs: Array.isArray(row.songs) ? row.songs : [],
        setlist_url: `${frontendUrl}/dashboard/events/${row.event_id}/setlist`,
      }))
      .filter((r) => Boolean(r.user_phone));

    return response.status(200).json({
      hours,
      count: reminders.length,
      reminders,
    });
  }

  async sendSongPdf(request: Request, response: Response): Promise<Response> {
    if (!isAuthorizedWebhook(request)) {
      return response.status(401).json({ error: 'Unauthorized Webhook' });
    }

    const parsed = sendSongPdfSchema.safeParse(request.body);
    if (!parsed.success) {
      return response.status(400).json({
        error: 'Payload inválido para envio de PDF.',
        details: parsed.error.flatten(),
      });
    }

    const { song_id, organization_id, to, style, columns, visualTone, capo, caption } = parsed.data;
    const songsRepository = new SongsRepository();
    const songData = await songsRepository.findById(song_id, organization_id);

    if (!songData) {
      return response.status(404).json({ error: 'Música não encontrada.' });
    }

    const baseUrl = (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
    const printUrl = new URL(`${baseUrl}/print-song/${song_id}`);
    printUrl.searchParams.set('style', String(style));
    printUrl.searchParams.set('columns', String(columns));
    if (visualTone) printUrl.searchParams.set('visualTone', String(visualTone));
    if (capo !== undefined) printUrl.searchParams.set('capo', String(capo));

    const pdfBuffer = await PuppeteerGenerator.generatePdf(
      printUrl.toString(),
      String(style),
      String(columns),
      songData
    );

    const safeTitle = String(songData.title || 'cifra')
      .replace(/[^a-zA-Z0-9À-ÿ _-]/g, '')
      .trim() || 'cifra';
    const fileName = `${safeTitle}.pdf`;
    const base64 = pdfBuffer.toString('base64');

    const { rows: orgRows } = await pool.query(
      'SELECT evolution_instance FROM organizations WHERE id = $1 LIMIT 1',
      [organization_id]
    );
    const instance = orgRows[0]?.evolution_instance || undefined;

    const result = await evolutionService.sendMediaBase64(
      to,
      fileName,
      base64,
      caption || `Cifra: ${songData.title}`,
      instance ? { instance } : undefined
    );

    return response.status(200).json({ ok: true, fileName, evolution: result });
  }

  async getExpiringSubscriptions(request: Request, response: Response): Promise<Response> {
    if (!isAuthorizedWebhook(request)) {
      return response.status(401).json({ error: 'Unauthorized Webhook' });
    }

    const rawDays = Number(request.query.days ?? 5);
    const days = Number.isFinite(rawDays) ? Math.min(Math.max(Math.trunc(rawDays), 1), 30) : 5;

    const query = `
      SELECT
        o.id AS organization_id,
        o.name AS organization_name,
        o.subscription_status,
        o.subscription_plan,
        o.subscription_expires_at,
        o.n8n_webhook_url,
        u.name AS admin_name,
        u.email AS admin_email,
        u.phone AS admin_phone
      FROM organizations o
      LEFT JOIN organization_users ou ON ou.organization_id = o.id AND ou.role = 'admin'
      LEFT JOIN users u ON u.id = ou.user_id
      WHERE o.subscription_status IN ('ACTIVE', 'TRIAL')
        AND o.subscription_expires_at >= NOW()
        AND o.subscription_expires_at <= NOW() + ($1 || ' days')::INTERVAL
      ORDER BY o.subscription_expires_at ASC;
    `;
    const result = await pool.query(query, [String(days)]);
    const organizations = result.rows.map((row) => ({
      ...row,
      admin_name: row.admin_name ? CryptoService.decrypt(row.admin_name) : null,
      admin_email: row.admin_email ? CryptoService.decrypt(row.admin_email) : null,
      admin_phone: row.admin_phone ? CryptoService.decrypt(row.admin_phone) : null,
    }));

    return response.status(200).json({
      days,
      count: organizations.length,
      organizations,
    });
  }

  async getSettings(request: Request, response: Response): Promise<Response> {
    const organizationId = request.user?.organization_id;
    if (!organizationId) {
      return response.status(403).json({ error: 'Organização não identificada.' });
    }

    const result = await pool.query(
      'SELECT evolution_instance, n8n_webhook_url, whatsapp_settings FROM organizations WHERE id = $1 LIMIT 1;',
      [organizationId]
    );
    const row = result.rows[0] || {};
    return response.status(200).json({
      evolution_instance: row.evolution_instance || null,
      n8n_webhook_url: row.n8n_webhook_url || null,
      whatsapp_settings: { ...DEFAULT_WHATSAPP_SETTINGS, ...(row.whatsapp_settings || {}) },
    });
  }

  async updateSettings(request: Request, response: Response): Promise<Response> {
    const organizationId = request.user?.organization_id;
    if (!organizationId) {
      return response.status(403).json({ error: 'Organização não identificada.' });
    }

    const parsed = updateSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      return response.status(400).json({
        error: 'Configurações inválidas.',
        details: parsed.error.flatten(),
      });
    }

    const hasInstance = parsed.data.evolution_instance !== undefined;
    const hasWebhook = parsed.data.n8n_webhook_url !== undefined;
    const hasWhatsappSettings = parsed.data.whatsapp_settings !== undefined;

    const instance = parsed.data.evolution_instance?.trim() || null;
    const webhookUrl = parsed.data.n8n_webhook_url?.trim() || null;
    const whatsappSettingsJson = hasWhatsappSettings
      ? JSON.stringify({ ...DEFAULT_WHATSAPP_SETTINGS, ...parsed.data.whatsapp_settings })
      : null;

    const result = await pool.query(
      `UPDATE organizations
       SET
         evolution_instance = CASE WHEN $1 THEN $2 ELSE evolution_instance END,
         n8n_webhook_url = CASE WHEN $3 THEN $4 ELSE n8n_webhook_url END,
         whatsapp_settings = CASE WHEN $5 THEN $6::jsonb ELSE whatsapp_settings END
       WHERE id = $7
       RETURNING evolution_instance, n8n_webhook_url, whatsapp_settings;`,
      [hasInstance, instance, hasWebhook, webhookUrl, hasWhatsappSettings, whatsappSettingsJson, organizationId]
    );

    const row = result.rows[0];
    if (!row) {
      return response.status(404).json({ error: 'Organização não encontrada.' });
    }

    return response.status(200).json({
      evolution_instance: row.evolution_instance || null,
      n8n_webhook_url: row.n8n_webhook_url || null,
      whatsapp_settings: { ...DEFAULT_WHATSAPP_SETTINGS, ...(row.whatsapp_settings || {}) },
    });
  }

  async testAutomation(request: Request, response: Response): Promise<Response> {
    const organizationId = request.user?.organization_id;
    if (!organizationId) {
      return response.status(403).json({ error: 'Organização não identificada.' });
    }

    const result = await pool.query(
      'SELECT evolution_instance, n8n_webhook_url FROM organizations WHERE id = $1 LIMIT 1;',
      [organizationId]
    );
    const row = result.rows[0] || {};

    const dispatchResult = await automationDispatcher.dispatch({
      event: 'integration.test',
      organization_id: organizationId,
      webhookUrl: row.n8n_webhook_url || null,
      data: {
        triggered_by: request.user?.id || null,
        evolution_instance: row.evolution_instance || null,
        message: 'Teste de integração Maestro Cifras -> n8n',
      },
    });

    return response.status(200).json(dispatchResult);
  }

  private async resolveOrganizationEvolutionInstance(organizationId?: string): Promise<string | undefined> {
    if (!organizationId) return undefined;
    const res = await pool.query('SELECT evolution_instance FROM organizations WHERE id = $1 LIMIT 1;', [organizationId]);
    return res.rows[0]?.evolution_instance || undefined;
  }

  async getEvolutionStatus(request: Request, response: Response): Promise<Response> {
    try {
      const instance = await this.resolveOrganizationEvolutionInstance(request.user?.organization_id);
      const status = await evolutionService.getConnectionState(instance ? { instance } : undefined);
      return response.status(200).json(status);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erro ao consultar Evolution API';
      return response.status(502).json({ configured: true, state: 'error', error: message });
    }
  }

  async connectEvolution(request: Request, response: Response): Promise<Response> {
    try {
      const organizationId = request.user?.organization_id;
      let instance = await this.resolveOrganizationEvolutionInstance(organizationId);

      if (!instance && organizationId) {
        instance = `maestro_${organizationId.replace(/-/g, '').slice(0, 12)}`;
        await pool.query('UPDATE organizations SET evolution_instance = $1 WHERE id = $2;', [
          instance,
          organizationId,
        ]);
      }

      const result = await evolutionService.connectInstance(instance ? { instance } : undefined);
      return response.status(200).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erro ao gerar QR Code da Evolution API';
      return response.status(502).json({ configured: true, state: 'error', error: message });
    }
  }

  async disconnectEvolution(request: Request, response: Response): Promise<Response> {
    try {
      const instance = await this.resolveOrganizationEvolutionInstance(request.user?.organization_id);
      const result = await evolutionService.disconnectInstance(instance ? { instance } : undefined);
      return response.status(200).json(result);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Erro ao desconectar instância da Evolution API';
      return response.status(502).json({ configured: true, state: 'error', error: message });
    }
  }
}
