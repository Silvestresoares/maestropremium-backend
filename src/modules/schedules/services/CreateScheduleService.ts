import { SchedulesRepository, ScheduleRow } from '../repositories/SchedulesRepository';
import { AppError } from '../../../shared/errors/AppError';
import { CreateScheduleRawData } from '../schemas/schedules.schema';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';

export class CreateScheduleService {
  private schedulesRepository: SchedulesRepository;

  constructor() {
    this.schedulesRepository = new SchedulesRepository();
  }

  async execute({ event_id, user_id, skill_id }: CreateScheduleRawData): Promise<ScheduleRow> {
    // Regra de Negócio: Impedir duplicidade de voluntário na mesma função do evento
    const isDuplicate = await this.schedulesRepository.findDuplicate(event_id, user_id, skill_id);

    if (isDuplicate) {
      throw new AppError('Este voluntário já está escalado para essa mesma função neste evento.', 400);
    }

    const schedule = await this.schedulesRepository.createSchedule({ event_id, user_id, skill_id });

    try {
      const context = await this.schedulesRepository.findNotificationContext(schedule.id);
      if (context) {
        await automationDispatcher.dispatch({
          event: 'schedule.created',
          organization_id: context.organization_id,
          webhookUrl: context.n8n_webhook_url,
          data: {
            schedule_id: schedule.id,
            event_id: schedule.event_id,
            user_id: schedule.user_id,
            skill_id: schedule.skill_id,
            status: schedule.status,
            user_name: context.user_name,
            user_phone: context.user_phone,
            event_title: context.event_title,
            event_date_time: context.event_date_time,
            skill_name: context.skill_name,
            evolution_instance: context.evolution_instance,
          },
        });
      }
    } catch (error) {
      console.error('[CreateScheduleService] Erro ao despachar automação:', error);
    }

    return schedule;
  }
}
