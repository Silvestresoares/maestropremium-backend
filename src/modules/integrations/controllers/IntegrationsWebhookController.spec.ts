import { Request, Response } from 'express';
import { IntegrationsWebhookController } from './IntegrationsWebhookController';

const mockDispatch = jest.fn();

jest.mock('../services/AutomationDispatcher', () => ({
  automationDispatcher: {
    dispatch: (...args: unknown[]) => mockDispatch(...args),
  },
}));

const mockPoolQuery = jest.fn();

jest.mock('../../../config/database', () => ({
  pool: {
    query: (...args: unknown[]) => mockPoolQuery(...args),
  },
}));

const mockFindLatestPendingTeamByUser = jest.fn();
const mockUpdateTeamStatus = jest.fn();

jest.mock('../../events/repositories/EventTeamRepository', () => ({
  EventTeamRepository: jest.fn().mockImplementation(() => ({
    findLatestPendingByUser: mockFindLatestPendingTeamByUser,
    updateStatus: mockUpdateTeamStatus,
  })),
}));

const mockUpdateStatus = jest.fn();
const mockFindLatestPendingByUser = jest.fn();
const mockFindUpcoming = jest.fn();
const mockFindByPhoneHash = jest.fn();
const mockFindSongById = jest.fn();
const mockGeneratePdf = jest.fn();
const mockSendMediaBase64 = jest.fn();

jest.mock('../../schedules/repositories/SchedulesRepository', () => ({
  SchedulesRepository: jest.fn().mockImplementation(() => ({
    updateStatus: mockUpdateStatus,
    findLatestPendingByUser: mockFindLatestPendingByUser,
    findUpcoming: mockFindUpcoming,
  })),
}));

jest.mock('../../users/repositories/UsersRepository', () => ({
  UsersRepository: jest.fn().mockImplementation(() => ({
    findByPhoneHash: mockFindByPhoneHash,
  })),
}));

jest.mock('../../songs/repositories/SongsRepository', () => ({
  SongsRepository: jest.fn().mockImplementation(() => ({
    findById: mockFindSongById,
  })),
}));

jest.mock('../../../shared/utils/PuppeteerGenerator', () => ({
  PuppeteerGenerator: {
    generatePdf: (...args: unknown[]) => mockGeneratePdf(...args),
  },
}));

jest.mock('../services/EvolutionService', () => ({
  evolutionService: {
    getConnectionState: jest.fn(),
    connectInstance: jest.fn(),
    disconnectInstance: jest.fn(),
    sendMediaBase64: (...args: unknown[]) => mockSendMediaBase64(...args),
  },
}));

describe('IntegrationsWebhookController', () => {
  const originalEnv = process.env;
  let controller: IntegrationsWebhookController;
  let mockJson: jest.Mock;
  let mockStatus: jest.Mock;
  let mockResponse: Partial<Response>;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv, N8N_WEBHOOK_SECRET: 'secret-123' };
    controller = new IntegrationsWebhookController();
    mockJson = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ json: mockJson, send: jest.fn() });
    mockResponse = {
      status: mockStatus,
      json: mockJson,
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('deve retornar 401 quando x-maestro-secret for inválido', async () => {
    const req = {
      headers: { 'x-maestro-secret': 'errado' },
      body: { action: 'schedule_response' },
    } as unknown as Request;

    await controller.handleN8nWebhook(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(401);
  });

  it('deve retornar 400 para payload inválido', async () => {
    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      body: { action: 'schedule_response', status: 'invalido' },
    } as unknown as Request;

    await controller.handleN8nWebhook(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(400);
  });

  it('deve atualizar status da escala quando receber schedule_response válido', async () => {
    mockUpdateStatus.mockResolvedValue({
      id: 'sch-1',
      status: 'confirmado',
      justification: null,
    });

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      body: {
        action: 'schedule_response',
        schedule_id: '550e8400-e29b-41d4-a716-446655440000',
        status: 'confirmado',
      },
    } as unknown as Request;

    await controller.handleN8nWebhook(req, mockResponse as Response);

    expect(mockUpdateStatus).toHaveBeenCalledWith(
      '550e8400-e29b-41d4-a716-446655440000',
      'confirmado',
      undefined
    );
    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, schedule: expect.objectContaining({ id: 'sch-1', status: 'confirmado' }) })
    );
  });

  it('deve localizar escala pendente por telefone e confirmar quando schedule_id não for enviado', async () => {
    mockFindByPhoneHash.mockResolvedValue({ id: 'usr-1', name: 'Carlos', phone: '5527999998888' });
    mockFindLatestPendingByUser.mockResolvedValue({ id: 'sch-pending', event_title: 'Culto Domingo' });
    mockUpdateStatus.mockResolvedValue({ id: 'sch-pending', status: 'confirmado', justification: null });

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      body: {
        action: 'schedule_response',
        phone: '5527999998888@s.whatsapp.net',
        status: 'confirmado',
      },
    } as unknown as Request;

    await controller.handleN8nWebhook(req, mockResponse as Response);

    expect(mockFindByPhoneHash).toHaveBeenCalledWith('5527999998888');
    expect(mockFindLatestPendingByUser).toHaveBeenCalledWith('usr-1');
    expect(mockUpdateStatus).toHaveBeenCalledWith('sch-pending', 'confirmado', undefined);
    expect(mockStatus).toHaveBeenCalledWith(200);
  });

  it('deve confirmar escala em event_team por telefone quando não houver em schedules', async () => {
    mockFindByPhoneHash.mockResolvedValue({ id: 'usr-1', name: 'Carlos', phone: '5527999998888' });
    mockFindLatestPendingByUser.mockResolvedValue(null);
    mockFindLatestPendingTeamByUser.mockResolvedValue({
      event_id: 'evt-1',
      user_id: 'usr-1',
      event_title: 'Culto Especial',
    });
    mockUpdateTeamStatus.mockResolvedValue({
      event_id: 'evt-1',
      user_id: 'usr-1',
      status: 'confirmado',
    });

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      body: {
        action: 'schedule_response',
        phone: '5527999998888@s.whatsapp.net',
        status: 'confirmado',
      },
    } as unknown as Request;

    await controller.handleN8nWebhook(req, mockResponse as Response);

    expect(mockUpdateTeamStatus).toHaveBeenCalledWith('evt-1', 'usr-1', 'confirmado', undefined);
    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, event_title: 'Culto Especial', user_name: 'Carlos' })
    );
  });

  it('deve retornar 401 em getUpcomingSchedules quando x-maestro-secret for inválido', async () => {
    const req = {
      headers: { 'x-maestro-secret': 'invalido' },
      query: {},
    } as unknown as Request;

    await controller.getUpcomingSchedules(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(401);
  });

  it('deve retornar escalas próximas em getUpcomingSchedules quando autenticado', async () => {
    mockFindUpcoming.mockResolvedValue([
      {
        schedule_id: 'sch-1',
        status: 'pendente',
        event_id: 'evt-1',
        event_title: 'Culto',
        user_name: 'Maria',
        user_phone: '5511988887777',
      },
    ]);

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      query: { hours: '24' },
    } as unknown as Request;

    await controller.getUpcomingSchedules(req, mockResponse as Response);

    expect(mockFindUpcoming).toHaveBeenCalledWith(24);
    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        hours: 24,
        count: 1,
      })
    );
  });

  it('deve retornar 401 em sendSongPdf quando x-maestro-secret for inválido', async () => {
    const req = {
      headers: { 'x-maestro-secret': 'errado' },
      body: {
        song_id: '550e8400-e29b-41d4-a716-446655440000',
        organization_id: '660e8400-e29b-41d4-a716-446655440000',
        to: '11999998888',
      },
    } as unknown as Request;

    await controller.sendSongPdf(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(401);
  });

  it('deve gerar PDF Cifra Pro e enviar via Evolution API em sendSongPdf', async () => {
    mockFindSongById.mockResolvedValue({ id: '550e8400-e29b-41d4-a716-446655440000', title: 'Grande é o Senhor' });
    mockGeneratePdf.mockResolvedValue(Buffer.from('pdf-content'));
    mockSendMediaBase64.mockResolvedValue({ sent: true });

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      body: {
        song_id: '550e8400-e29b-41d4-a716-446655440000',
        organization_id: '660e8400-e29b-41d4-a716-446655440000',
        to: '11999998888',
        style: 'cifra-pro',
        columns: '2',
      },
    } as unknown as Request;

    await controller.sendSongPdf(req, mockResponse as Response);

    expect(mockFindSongById).toHaveBeenCalledWith(
      '550e8400-e29b-41d4-a716-446655440000',
      '660e8400-e29b-41d4-a716-446655440000'
    );

    expect(mockGeneratePdf).toHaveBeenCalledWith(
      expect.stringContaining('/print-song/550e8400-e29b-41d4-a716-446655440000'),
      'cifra-pro',
      '2',
      expect.objectContaining({ title: 'Grande é o Senhor' })
    );
    expect(mockSendMediaBase64).toHaveBeenCalledWith(
      '11999998888',
      expect.stringContaining('.pdf'),
      Buffer.from('pdf-content').toString('base64'),
      expect.any(String)
    );
    expect(mockStatus).toHaveBeenCalledWith(200);
  });

  it('deve retornar organizações com assinatura próxima do vencimento em getExpiringSubscriptions', async () => {
    mockPoolQuery.mockResolvedValue({
      rows: [
        {
          organization_id: 'org-1',
          organization_name: 'Igreja Norte',
          subscription_status: 'ACTIVE',
          subscription_plan: 'Mensal',
          subscription_expires_at: '2026-12-20T00:00:00.000Z',
          n8n_webhook_url: null,
          admin_name: 'João',
          admin_email: 'joao@igreja.com',
          admin_phone: '5511999998888',
        },
      ],
    });

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      query: { days: '5' },
    } as unknown as Request;

    await controller.getExpiringSubscriptions(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        days: 5,
        count: 1,
        organizations: expect.arrayContaining([
          expect.objectContaining({ organization_id: 'org-1', organization_name: 'Igreja Norte' }),
        ]),
      })
    );
  });

  it('deve retornar configurações da organização em getSettings', async () => {
    mockPoolQuery.mockResolvedValue({
      rows: [
        {
          evolution_instance: 'igreja-1',
          n8n_webhook_url: 'https://n8n.org/hook',
          whatsapp_settings: { schedule_created: true, reminders_24h: false },
        },
      ],
    });

    const req = {
      user: { id: 'usr-1', organization_id: 'org-1', role: 'admin', is_super_admin: false },
    } as unknown as Request;

    await controller.getSettings(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        evolution_instance: 'igreja-1',
        n8n_webhook_url: 'https://n8n.org/hook',
        whatsapp_settings: expect.objectContaining({ schedule_created: true, reminders_24h: false }),
      })
    );
  });

  it('deve atualizar configurações da organização em updateSettings', async () => {
    mockPoolQuery.mockResolvedValue({
      rows: [
        {
          evolution_instance: 'igreja-2',
          n8n_webhook_url: 'https://n8n.org/hook2',
          whatsapp_settings: { schedule_created: false, reminders_24h: true },
        },
      ],
    });

    const req = {
      user: { id: 'usr-1', organization_id: 'org-1', role: 'admin', is_super_admin: false },
      body: {
        evolution_instance: 'igreja-2',
        n8n_webhook_url: 'https://n8n.org/hook2',
        whatsapp_settings: { schedule_created: false, reminders_24h: true },
      },
    } as unknown as Request;

    await controller.updateSettings(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        evolution_instance: 'igreja-2',
        n8n_webhook_url: 'https://n8n.org/hook2',
        whatsapp_settings: expect.objectContaining({ schedule_created: false, reminders_24h: true }),
      })
    );
  });

  it('deve disparar evento integration.test em testAutomation', async () => {
    mockPoolQuery.mockResolvedValue({
      rows: [{ evolution_instance: 'igreja-1', n8n_webhook_url: 'https://n8n.org/hook' }],
    });
    mockDispatch.mockResolvedValue({ dispatched: true, statusCode: 200 });

    const req = {
      user: { id: 'usr-1', organization_id: 'org-1', role: 'admin', is_super_admin: false },
    } as unknown as Request;

    await controller.testAutomation(req, mockResponse as Response);

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'integration.test',
        organization_id: 'org-1',
        webhookUrl: 'https://n8n.org/hook',
      })
    );
    expect(mockStatus).toHaveBeenCalledWith(200);
  });

  it('deve retornar QR Code ao chamar connectEvolution', async () => {
    const { evolutionService } = require('../services/EvolutionService');
    evolutionService.connectInstance.mockResolvedValue({
      configured: true,
      instance: 'igreja-1',
      base64: 'data:image/png;base64,QR123',
      code: '2@abc',
    });
    mockPoolQuery.mockResolvedValue({ rows: [{ evolution_instance: 'igreja-1' }] });

    const req = {
      user: { id: 'usr-1', organization_id: 'org-1', role: 'admin', is_super_admin: false },
    } as unknown as Request;

    await controller.connectEvolution(req, mockResponse as Response);

    expect(evolutionService.connectInstance).toHaveBeenCalledWith({ instance: 'igreja-1' });
    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        instance: 'igreja-1',
        base64: 'data:image/png;base64,QR123',
      })
    );
  });

  it('deve gerar instância automática para organização sem evolution_instance em connectEvolution', async () => {
    const { evolutionService } = require('../services/EvolutionService');
    evolutionService.connectInstance.mockResolvedValue({
      configured: true,
      instance: 'maestro_550e8400e29b',
      base64: 'data:image/png;base64,QR_AUTO',
    });
    mockPoolQuery
      .mockResolvedValueOnce({ rows: [{ evolution_instance: null }] })
      .mockResolvedValueOnce({ rows: [] });

    const req = {
      user: { id: 'usr-1', organization_id: '550e8400-e29b-41d4-a716-446655440000', role: 'admin', is_super_admin: false },
    } as unknown as Request;

    await controller.connectEvolution(req, mockResponse as Response);

    expect(evolutionService.connectInstance).toHaveBeenCalledWith({ instance: 'maestro_550e8400e29b' });
    expect(mockStatus).toHaveBeenCalledWith(200);
  });

  it('deve desconectar instância ao chamar disconnectEvolution', async () => {
    const { evolutionService } = require('../services/EvolutionService');
    evolutionService.disconnectInstance.mockResolvedValue({
      configured: true,
      instance: 'igreja-1',
      state: 'close',
    });
    mockPoolQuery.mockResolvedValueOnce({ rows: [{ evolution_instance: 'igreja-1' }] });

    const req = {
      user: { id: 'usr-1', organization_id: 'org-1', role: 'admin', is_super_admin: false },
    } as unknown as Request;

    await controller.disconnectEvolution(req, mockResponse as Response);

    expect(evolutionService.disconnectInstance).toHaveBeenCalledWith({ instance: 'igreja-1' });
    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({ instance: 'igreja-1', state: 'close' })
    );
  });

  it('deve retornar lembretes de confirmados com repertório em getConfirmedRepertoireReminders', async () => {
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          event_id: 'evt-1',
          event_title: 'Culto Domingo',
          event_description: 'Ensaio às 17h30',
          event_date_time: '2026-12-20T19:00:00.000Z',
          evolution_instance: 'silvestre_soares',
          user_id: 'usr-1',
          user_name: 'Carlos',
          user_phone: '5527999998888',
          assignment: 'Violão',
          songs: [{ title: 'Grande é o Senhor', tone: 'G' }],
        },
      ],
    });

    const req = {
      headers: { 'x-maestro-secret': 'secret-123' },
      query: { hours: '24' },
    } as unknown as Request;

    await controller.getConfirmedRepertoireReminders(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockJson).toHaveBeenCalledWith(
      expect.objectContaining({
        hours: 24,
        count: 1,
        reminders: expect.arrayContaining([
          expect.objectContaining({
            event_title: 'Culto Domingo',
            user_name: 'Carlos',
            assignment: 'Violão',
            songs: [{ title: 'Grande é o Senhor', tone: 'G' }],
            setlist_url: expect.stringContaining('/dashboard/events/evt-1/setlist'),
          }),
        ]),
      })
    );
  });
});
