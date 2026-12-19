import { Request, Response } from 'express';
import { EventsRepository } from '../repositories/EventsRepository';
import { EventSongsRepository } from '../repositories/EventSongsRepository';
import { EventTeamRepository } from '../repositories/EventTeamRepository';
import { EventAttachmentsRepository } from '../repositories/EventAttachmentsRepository';
import { NotificationService } from '../../notifications/services/NotificationService';
import { UsersRepository } from '../../users/repositories/UsersRepository';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';

async function dispatchSetlistUpdatedAutomation(
  organizationId: string | undefined,
  event: { id: string; title: string; date_time?: Date | string },
  action: 'song_added' | 'song_removed' | 'songs_reordered',
  extra: Record<string, unknown> = {}
) {
  if (!organizationId) return;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  await automationDispatcher.dispatch({
    event: 'setlist.updated',
    organization_id: organizationId,
    data: {
      event_id: event.id,
      event_title: event.title,
      event_date_time: event.date_time || null,
      setlist_url: `${frontendUrl}/dashboard/events/${event.id}/setlist`,
      action,
      ...extra,
    },
  });
}

async function dispatchTeamAddedAutomation(
  organizationId: string | undefined,
  event: { id: string; title: string; date_time?: Date | string; rehearsal_date_time?: Date | string | null },
  members: Array<{ user_id: string; assignment: string }>
) {
  if (!organizationId || members.length === 0) return;

  const usersRepository = new UsersRepository();
  await Promise.allSettled(
    members.map(async (member) => {
      const user = await usersRepository.findById(member.user_id);
      await automationDispatcher.dispatch({
        event: 'event.team_added',
        organization_id: organizationId,
        data: {
          event_id: event.id,
          event_title: event.title,
          event_date_time: event.date_time || null,
          rehearsal_date_time: event.rehearsal_date_time || null,
          user_id: member.user_id,
          user_name: user?.name || null,
          user_phone: user?.phone || null,
          assignment: member.assignment,
        },
      });
    })
  );
}

export class EventsController {
  async create(req: Request, res: Response) {
    try {
      const { title, description, date_time, rehearsal_date_time } = req.body;

      if (!title || !date_time) {
        return res.status(400).json({ error: 'Título e Data/Hora são obrigatórios.' });
      }

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.create({ title, description, date_time, rehearsal_date_time: rehearsal_date_time || null, organization_id: currentUser?.organization_id });

      // Dispara notificação push
      if (currentUser?.organization_id) {
        const notificationService = new NotificationService();
        notificationService.sendToOrganization(currentUser.organization_id, {
          title: 'Novo Evento Agendado!',
          body: `O evento "${title}" foi criado e está na agenda.`,
          url: `/events/${event.id}`
        }).catch(err => console.error('Erro ao notificar:', err));
      }

      return res.status(201).json(event);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro interno ao criar o evento.' });
    }
  }

  async list(req: Request, res: Response) {
    try {
      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      
      // Garanti aqui a chamada ao método .list() que criamos no repositório
      const events = await eventsRepository.list(currentUser?.organization_id);

      return res.status(200).json(events);
    } catch (error: any) {
      console.error(error);
      return res.status(500).json({ error: error.message || 'Erro interno ao listar os eventos.' });
    }
  }
  async show(req: Request, res: Response) {
    try {
      // Captura o ID que foi enviado na URL da rota
      const { id } = req.params;

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);

      // Se o banco não encontrar nenhum evento com esse ID
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      // Se encontrou, retorna o evento com status 200 OK
      return res.status(200).json(event);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro interno ao buscar o evento.' });
    }
  }
  async delete(req: Request, res: Response) {
    try {
      const { id } = req.params;

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      
      // 1. Verifica se o evento realmente existe antes de tentar deletar
      const event = await eventsRepository.findById(id, currentUser?.organization_id);

      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      // 2. Se existe, deleta
      await eventsRepository.delete(id, currentUser?.organization_id);

      if (currentUser?.organization_id) {
        const notificationService = new NotificationService();
        notificationService.sendToOrganization(currentUser.organization_id, {
          title: 'Evento Cancelado',
          body: `O evento "${event.title}" foi cancelado/excluído.`,
          url: '/dashboard'
        }).catch(err => console.error('Erro ao notificar:', err));
      }

      // Status 204 é o padrão ideal para exclusões bem-sucedidas
      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro interno ao deletar o evento.' });
    }
  }
  async update(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { title, description, date_time, rehearsal_date_time } = req.body;

      // 1. Validação dos campos
      if (!title || !date_time) {
        return res.status(400).json({ error: 'Título e Data/Hora são obrigatórios.' });
      }

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();

      // 2. Verifica se o evento realmente existe no banco
      const eventExists = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!eventExists) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      // 3. Executa a atualização
      const updatedEvent = await eventsRepository.update(id, { title, description, date_time, rehearsal_date_time: rehearsal_date_time || null, organization_id: currentUser?.organization_id });

      if (currentUser?.organization_id) {
        const notificationService = new NotificationService();
        
        let updateType = 'Detalhes Alterados';
        const newDate = new Date(date_time).getTime();
        const oldDate = new Date(eventExists.date_time).getTime();
        
        if (newDate !== oldDate) {
          updateType = 'Horário Alterado';
        }

        notificationService.sendToOrganization(currentUser.organization_id, {
          title: `Evento Atualizado: ${updateType}`,
          body: `O evento "${updatedEvent.title}" sofreu alterações.`,
          url: `/events/${updatedEvent.id}`
        }).catch(err => console.error('Erro ao notificar:', err));
      }

      // Retorna o evento atualizado com status 200 OK
      return res.status(200).json(updatedEvent);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro interno ao atualizar o evento.' });
    }
  }

  async addSong(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { song_id, tone, capo } = req.body;

      if (!song_id) {
        return res.status(400).json({ error: 'O ID da música é obrigatório.' });
      }

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      const normalizedTone = typeof tone === 'string' && tone.trim() ? tone.trim() : null;
      const parsedCapo = Number(capo);
      const normalizedCapo = Number.isInteger(parsedCapo) && parsedCapo >= 0 && parsedCapo <= 12 ? parsedCapo : 0;

      const eventSongsRepository = new EventSongsRepository();
      const eventSong = await eventSongsRepository.addSong(id, song_id, normalizedTone, normalizedCapo);
      
      if (currentUser?.organization_id) {
        const notificationService = new NotificationService();
        notificationService.sendToOrganization(currentUser.organization_id, {
          title: 'Mudança no Repertório',
          body: `Uma nova música foi adicionada ao evento "${event.title}".`,
          url: `/events/${id}`
        }).catch(err => console.error('Erro ao notificar:', err));

        dispatchSetlistUpdatedAutomation(currentUser.organization_id, event, 'song_added', { song_id })
          .catch(err => console.error('Erro ao despachar automação de setlist:', err));
      }

      return res.status(201).json(eventSong);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao adicionar música ao evento.' });
    }
  }

  async removeSong(req: Request, res: Response) {
    try {
      const { id, songId } = req.params;

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      const eventSongsRepository = new EventSongsRepository();
      await eventSongsRepository.removeSong(id, songId);
      
      if (currentUser?.organization_id) {
        const notificationService = new NotificationService();
        notificationService.sendToOrganization(currentUser.organization_id, {
          title: 'Mudança no Repertório',
          body: `Uma música foi removida do evento "${event.title}".`,
          url: `/events/${id}`
        }).catch(err => console.error('Erro ao notificar:', err));

        dispatchSetlistUpdatedAutomation(currentUser.organization_id, event, 'song_removed', { song_id: songId })
          .catch(err => console.error('Erro ao despachar automação de setlist:', err));
      }

      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao remover música do evento.' });
    }
  }

  async updateSong(req: Request, res: Response) {
    try {
      const { id, songId } = req.params;
      const { tone, capo } = req.body;

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      const normalizedTone = typeof tone === 'string' && tone.trim() ? tone.trim() : null;
      const parsedCapo = Number(capo ?? 0);
      if (!Number.isInteger(parsedCapo) || parsedCapo < 0 || parsedCapo > 12) {
        return res.status(400).json({ error: 'O capotraste deve ser um número inteiro entre 0 e 12.' });
      }

      const eventSongsRepository = new EventSongsRepository();
      const updated = await eventSongsRepository.updateSong(id, songId, normalizedTone, parsedCapo);
      if (!updated) {
        return res.status(404).json({ error: 'Música não encontrada neste evento.' });
      }

      return res.json(updated);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao atualizar música no evento.' });
    }
  }

  async reorderSongs(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { songIds } = req.body;

      if (!Array.isArray(songIds)) {
        return res.status(400).json({ error: 'songIds deve ser um array.' });
      }

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      const eventSongsRepository = new EventSongsRepository();
      await eventSongsRepository.reorderSongs(id, songIds);

      dispatchSetlistUpdatedAutomation(currentUser?.organization_id, event, 'songs_reordered', { song_ids: songIds })
        .catch(err => console.error('Erro ao despachar automação de setlist:', err));
      
      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao reordenar músicas.' });
    }
  }

  async addTeamMember(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { user_id, assignment, force } = req.body;

      if (!user_id || !assignment) {
        return res.status(400).json({ error: 'ID do usuário e função são obrigatórios.' });
      }

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      if (currentUser?.organization_id) {
        const { pool } = await import('../../../config/database');
        const { ensureBlockoutsTable } = await import('../../schedules/controllers/SchedulesController');
        await ensureBlockoutsTable();

        const blockoutRes = await pool.query(
          `SELECT start_date, end_date, reason, allow_force
           FROM user_blockout_dates
           WHERE user_id = $1 AND organization_id = $2 AND ($3::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN start_date AND end_date
           ORDER BY allow_force ASC
           LIMIT 1`,
          [user_id, currentUser.organization_id, event.date_time]
        );

        if (blockoutRes.rows.length > 0) {
          const b = blockoutRes.rows[0];
          if (!b.allow_force) {
            return res.status(409).json({
              error: `Músico bloqueou a escala nesta data${b.reason ? ` (${b.reason})` : ''} e não permite ser escalado.`,
              conflict_type: 'blockout_strict',
              can_force: false,
              details: b,
            });
          }
          if (!force) {
            return res.status(409).json({
              error: `Músico marcou indisponibilidade nesta data${b.reason ? ` (${b.reason})` : ''}.`,
              conflict_type: 'blockout',
              can_force: true,
              details: b,
            });
          }
        }

        if (!force) {
          const doubleBookedRes = await pool.query(
            `SELECT e.id, e.title, e.date_time
             FROM event_team et
             JOIN events e ON e.id = et.event_id
             WHERE et.user_id = $1 AND e.organization_id = $2 AND e.id <> $3
               AND ABS(EXTRACT(EPOCH FROM (e.date_time - $4::timestamptz))) <= 7200
             LIMIT 1`,
            [user_id, currentUser.organization_id, id, event.date_time]
          );

          if (doubleBookedRes.rows.length > 0) {
            const conflictEvent = doubleBookedRes.rows[0];
            return res.status(409).json({
              error: `Músico já está escalado em "${conflictEvent.title}" em horário próximo.`,
              conflict_type: 'double_booked',
              can_force: true,
              details: conflictEvent,
            });
          }
        }
      }

      const eventTeamRepository = new EventTeamRepository();
      const teamMember = await eventTeamRepository.addTeamMember(id, user_id, assignment);
      
      if (currentUser?.organization_id) {
        const notificationService = new NotificationService();
        notificationService.sendToUser(user_id, {
          title: 'Nova Escalação',
          body: `Você foi escalado para o evento "${event.title}".`,
          url: `/events/${id}`
        }).catch(err => console.error('Erro ao notificar:', err));

        dispatchTeamAddedAutomation(currentUser.organization_id, event, [{ user_id, assignment }])
          .catch(err => console.error('Erro ao despachar automação:', err));
      }

      return res.status(201).json(teamMember);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao adicionar membro à equipe.' });
    }
  }

  async removeTeamMember(req: Request, res: Response) {
    try {
      const { id, userId } = req.params;

      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      const eventTeamRepository = new EventTeamRepository();
      await eventTeamRepository.removeTeamMember(id, userId);
      
      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao remover membro da equipe.' });
    }
  }

  async applyTeam(req: Request, res: Response) {
    try {
      const { id } = req.params; // Event ID
      const { team_id } = req.body;
      const currentUser = req.user!;

      if (!team_id) {
        return res.status(400).json({ error: 'O ID da equipe é obrigatório.' });
      }

      // Check if event exists
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      // Get team members (we use dynamic import to avoid circular dependencies if any, or just require it)
      const { TeamsRepository } = require('../../teams/repositories/TeamsRepository');
      const teamsRepository = new TeamsRepository();
      
      const team = await teamsRepository.findById(team_id, currentUser?.organization_id);
      if (!team) {
        return res.status(404).json({ error: 'Equipe fixa não encontrada.' });
      }

      const teamMembers = await teamsRepository.getMembers(team_id);
      
      if (teamMembers.length === 0) {
        return res.status(400).json({ error: 'A equipe selecionada não possui membros.' });
      }

      if (currentUser?.organization_id) {
        const { pool } = await import('../../../config/database');
        const { ensureBlockoutsTable } = await import('../../schedules/controllers/SchedulesController');
        await ensureBlockoutsTable();

        const memberIds = teamMembers.map((m: any) => m.user_id);
        const { rows: blockouts } = await pool.query(
          `SELECT user_id, reason, allow_force
           FROM user_blockout_dates
           WHERE organization_id = $1
             AND user_id = ANY($2::uuid[])
             AND ($3::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN start_date AND end_date`,
          [currentUser.organization_id, memberIds, event.date_time]
        );

        if (blockouts.length > 0) {
          const blockMap = new Map<string, { reason: string | null; allow_force: boolean }>();
          for (const b of blockouts) {
            const key = String(b.user_id);
            const prev = blockMap.get(key);
            blockMap.set(key, {
              reason: b.reason || prev?.reason || null,
              allow_force: prev ? prev.allow_force && Boolean(b.allow_force) : Boolean(b.allow_force),
            });
          }
          const strictConflicts = teamMembers
            .filter((m: any) => {
              const info = blockMap.get(String(m.user_id));
              return info && !info.allow_force;
            })
            .map((m: any) => ({
              user_id: m.user_id,
              name: m.name,
              reason: blockMap.get(String(m.user_id))?.reason || null,
            }));

          if (strictConflicts.length > 0) {
            return res.status(409).json({
              error: `${strictConflicts.length} integrante(s) bloquearam a escala nesta data e não permitem serem escalados.`,
              conflict_type: 'team_blockouts_strict',
              can_force: false,
              conflicts: strictConflicts,
            });
          }

          if (!req.body?.force) {
            const conflicts = teamMembers
              .filter((m: any) => blockMap.has(String(m.user_id)))
              .map((m: any) => ({
                user_id: m.user_id,
                name: m.name,
                reason: blockMap.get(String(m.user_id))?.reason || null,
              }));

            return res.status(409).json({
              error: `Há ${conflicts.length} integrante(s) desta equipe com indisponibilidade nesta data.`,
              conflict_type: 'team_blockouts',
              can_force: true,
              conflicts,
            });
          }
        }
      }

      // Insert all members into the event_team table in a single transaction
      const eventTeamRepository = new EventTeamRepository();
      
      await eventTeamRepository.applyTeamTransactional(id, teamMembers);
      
      // Notify them async
      const notificationService = new NotificationService();
      for (const member of teamMembers) {
        notificationService.sendToUser(member.user_id, {
          title: 'Nova Escalação',
          body: `Você foi escalado para o evento "${event.title}".`,
          url: `/events/${id}`
        }).catch(err => console.warn(`Erro ao notificar ${member.user_id}:`, err));
      }

      dispatchTeamAddedAutomation(currentUser?.organization_id, event, teamMembers)
        .catch(err => console.warn('Erro ao despachar automação de equipe:', err));

      return res.status(200).json({ message: 'Equipe aplicada com sucesso.' });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao aplicar equipe fixa ao evento.' });
    }
  }

  async uploadAttachment(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const file = req.file;
      const currentUser = req.user!;

      if (!file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
      }

      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser?.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const extension = file.originalname.split('.').pop()?.toLowerCase() || '';
      let type = 'unknown';
      if (extension === 'pdf') type = 'pdf';
      else if (extension === 'txt') type = 'txt';
      else if (extension.match(/^(doc|docx)$/)) type = 'doc';

      const eventAttachmentsRepository = new EventAttachmentsRepository();
      const attachment = await eventAttachmentsRepository.addAttachment(
        id,
        file.originalname,
        file.path, // URL do cloudinary
        type,
        currentUser.organization_id
      );

      return res.status(201).json(attachment);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao fazer upload do anexo.' });
    }
  }

  async removeAttachment(req: Request, res: Response) {
    try {
      const { id, attachmentId } = req.params;
      const currentUser = req.user!;

      const eventAttachmentsRepository = new EventAttachmentsRepository();
      
      const attachment = await eventAttachmentsRepository.findById(attachmentId, currentUser.organization_id);
      if (!attachment || attachment.event_id !== id) {
        return res.status(404).json({ error: 'Anexo não encontrado.' });
      }

      await eventAttachmentsRepository.removeAttachment(attachmentId, id, currentUser.organization_id);

      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao remover anexo.' });
    }
  }

  async updateMyTeamStatus(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { status, justification } = req.body;
      const currentUser = req.user!;

      if (status !== 'confirmado' && status !== 'recusado' && status !== 'pendente') {
        return res.status(400).json({ error: 'Status inválido. Use confirmado, recusado ou pendente.' });
      }

      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const eventTeamRepository = new EventTeamRepository();
      const updated = await eventTeamRepository.updateStatus(
        id,
        currentUser.id,
        status,
        typeof justification === 'string' ? justification.trim() : undefined
      );

      if (!updated) {
        return res.status(404).json({ error: 'Você não está escalado neste evento.' });
      }

      return res.status(200).json(updated);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao atualizar status na escala.' });
    }
  }

  async listServiceFlow(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const { pool } = await import('../../../config/database');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS event_service_items (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
          title VARCHAR(255) NOT NULL,
          duration_minutes INT NOT NULL DEFAULT 5,
          notes TEXT,
          position INT NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      const { rows } = await pool.query(
        'SELECT * FROM event_service_items WHERE event_id = $1 ORDER BY position ASC, created_at ASC;',
        [id]
      );
      return res.json(rows);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao buscar ordem do culto.' });
    }
  }

  async addServiceFlowItem(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { title, duration_minutes, notes } = req.body;
      const currentUser = req.user!;

      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'Título do momento é obrigatório.' });
      }

      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const { pool } = await import('../../../config/database');
      await pool.query(`
        CREATE TABLE IF NOT EXISTS event_service_items (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
          title VARCHAR(255) NOT NULL,
          duration_minutes INT NOT NULL DEFAULT 5,
          notes TEXT,
          position INT NOT NULL DEFAULT 1,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      const duration = Math.max(1, Math.min(240, Number(duration_minutes) || 5));
      const { rows } = await pool.query(
        `INSERT INTO event_service_items (event_id, title, duration_minutes, notes, position)
         SELECT $1, $2, $3, $4, COALESCE(MAX(position), 0) + 1
         FROM event_service_items
         WHERE event_id = $1
         RETURNING *;`,
        [id, title.trim(), duration, typeof notes === 'string' && notes.trim() ? notes.trim() : null]
      );
      return res.status(201).json(rows[0]);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao adicionar item na ordem do culto.' });
    }
  }

  async updateServiceFlowItem(req: Request, res: Response) {
    try {
      const { id, itemId } = req.params;
      const { title, duration_minutes, notes } = req.body;
      const currentUser = req.user!;

      if (!title || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'Título do momento é obrigatório.' });
      }

      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const { pool } = await import('../../../config/database');
      const duration = Math.max(1, Math.min(240, Number(duration_minutes) || 5));
      const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null;
      const { rows } = await pool.query(
        `UPDATE event_service_items
         SET title = $1, duration_minutes = $2, notes = $3
         WHERE id = $4 AND event_id = $5
         RETURNING *;`,
        [title.trim(), duration, cleanNotes, itemId, id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ error: 'Item da ordem do culto não encontrado.' });
      }
      return res.json(rows[0]);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao atualizar item da ordem do culto.' });
    }
  }

  async reorderServiceFlow(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { itemIds } = req.body;
      const currentUser = req.user!;

      if (!Array.isArray(itemIds) || itemIds.length === 0) {
        return res.status(400).json({ error: 'Lista de itens inválida.' });
      }

      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const { pool } = await import('../../../config/database');
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        for (let i = 0; i < itemIds.length; i++) {
          await client.query(
            'UPDATE event_service_items SET position = $1 WHERE id = $2 AND event_id = $3;',
            [i + 1, itemIds[i], id]
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
      return res.json({ message: 'Ordem do culto reordenada.' });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao reordenar ordem do culto.' });
    }
  }

  async copyServiceFlow(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { sourceEventId } = req.body;
      const currentUser = req.user!;

      if (!sourceEventId || sourceEventId === id) {
        return res.status(400).json({ error: 'Selecione um evento de origem válido.' });
      }

      const eventsRepository = new EventsRepository();
      const [targetEvent, sourceEvent] = await Promise.all([
        eventsRepository.findById(id, currentUser.organization_id),
        eventsRepository.findById(sourceEventId, currentUser.organization_id),
      ]);
      if (!targetEvent || !sourceEvent) {
        return res.status(404).json({ error: 'Evento não encontrado ou sem permissão.' });
      }

      const { pool } = await import('../../../config/database');
      const { rows: sourceItems } = await pool.query(
        'SELECT title, duration_minutes, notes FROM event_service_items WHERE event_id = $1 ORDER BY position ASC, created_at ASC;',
        [sourceEventId]
      );
      if (sourceItems.length === 0) {
        return res.status(400).json({ error: 'O evento de origem não possui momentos cadastrados.' });
      }

      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const maxPosRes = await client.query(
          'SELECT COALESCE(MAX(position), 0)::int AS max_pos FROM event_service_items WHERE event_id = $1;',
          [id]
        );
        let nextPos = Number(maxPosRes.rows[0]?.max_pos || 0) + 1;
        for (const item of sourceItems) {
          await client.query(
            `INSERT INTO event_service_items (event_id, title, duration_minutes, notes, position)
             VALUES ($1, $2, $3, $4, $5);`,
            [id, item.title, item.duration_minutes, item.notes || null, nextPos++]
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }

      return res.status(201).json({ copied: sourceItems.length });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao copiar ordem do culto.' });
    }
  }

  async removeServiceFlowItem(req: Request, res: Response) {
    try {
      const { id, itemId } = req.params;
      const currentUser = req.user!;
      const eventsRepository = new EventsRepository();
      const event = await eventsRepository.findById(id, currentUser.organization_id);
      if (!event) {
        return res.status(404).json({ error: 'Evento não encontrado.' });
      }

      const { pool } = await import('../../../config/database');
      await pool.query('DELETE FROM event_service_items WHERE id = $1 AND event_id = $2;', [itemId, id]);
      return res.status(204).send();
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Erro ao remover item da ordem do culto.' });
    }
  }
}