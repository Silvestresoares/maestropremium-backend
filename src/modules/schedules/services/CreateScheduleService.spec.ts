import { CreateScheduleService } from './CreateScheduleService';
import { AppError } from '../../../shared/errors/AppError';

const mockFindDuplicate = jest.fn();
const mockCreateSchedule = jest.fn();
const mockFindNotificationContext = jest.fn();
const mockDispatch = jest.fn();

jest.mock('../repositories/SchedulesRepository', () => ({
  SchedulesRepository: jest.fn().mockImplementation(() => ({
    findDuplicate: mockFindDuplicate,
    createSchedule: mockCreateSchedule,
    findNotificationContext: mockFindNotificationContext,
  })),
}));

jest.mock('../../integrations/services/AutomationDispatcher', () => ({
  automationDispatcher: {
    dispatch: (...args: unknown[]) => mockDispatch(...args),
  },
}));

describe('CreateScheduleService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve lançar AppError e não disparar automação se voluntário já estiver escalado', async () => {
    mockFindDuplicate.mockResolvedValue({ id: 'sch-existing' });

    const service = new CreateScheduleService();
    await expect(
      service.execute({ event_id: 'evt-1', user_id: 'usr-1', skill_id: 'skl-1' })
    ).rejects.toBeInstanceOf(AppError);

    expect(mockCreateSchedule).not.toHaveBeenCalled();
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('deve criar escala e disparar evento schedule.created para o n8n', async () => {
    const created = {
      id: 'sch-1',
      event_id: 'evt-1',
      user_id: 'usr-1',
      skill_id: 'skl-1',
      status: 'pendente',
      justification: null,
      created_at: new Date(),
    };
    mockFindDuplicate.mockResolvedValue(null);
    mockCreateSchedule.mockResolvedValue(created);
    mockFindNotificationContext.mockResolvedValue({
      organization_id: 'org-1',
      n8n_webhook_url: 'https://n8n.org.com/hook',
      user_name: 'João Silva',
      user_phone: '5511999998888',
      event_title: 'Culto Domingo',
      event_date_time: '2026-12-20T19:00:00.000Z',
      skill_name: 'Violão',
    });
    mockDispatch.mockResolvedValue({ dispatched: true });

    const service = new CreateScheduleService();
    const result = await service.execute({
      event_id: 'evt-1',
      user_id: 'usr-1',
      skill_id: 'skl-1',
    });

    expect(result).toEqual(created);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'schedule.created',
        organization_id: 'org-1',
        webhookUrl: 'https://n8n.org.com/hook',
        data: expect.objectContaining({
          schedule_id: 'sch-1',
          user_name: 'João Silva',
          user_phone: '5511999998888',
          event_title: 'Culto Domingo',
          skill_name: 'Violão',
        }),
      })
    );
  });
});
