import { NotificationService } from './NotificationService';

const mockFindByOrganization = jest.fn();
const mockFindByUser = jest.fn();
const mockSendNotification = jest.fn();
const mockFindUserById = jest.fn();
const mockFindAllUsers = jest.fn();
const mockDispatch = jest.fn();

jest.mock('../../../config/webpush', () => ({
  webpush: {
    sendNotification: (...args: unknown[]) => mockSendNotification(...args),
  },
}));

jest.mock('../repositories/PushSubscriptionsRepository', () => ({
  PushSubscriptionsRepository: jest.fn().mockImplementation(() => ({
    findByOrganization: mockFindByOrganization,
    findByUser: mockFindByUser,
    deleteByEndpoint: jest.fn(),
  })),
}));

jest.mock('../../users/repositories/UsersRepository', () => ({
  UsersRepository: jest.fn().mockImplementation(() => ({
    findById: mockFindUserById,
    findAll: mockFindAllUsers,
  })),
}));

jest.mock('../../integrations/services/AutomationDispatcher', () => ({
  automationDispatcher: {
    dispatch: (...args: unknown[]) => mockDispatch(...args),
  },
}));

describe('NotificationService (Etapa 5)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDispatch.mockResolvedValue({ dispatched: true });
    mockSendNotification.mockResolvedValue(undefined);
  });

  it('deve manter apenas Web Push por padrão em sendToUser', async () => {
    mockFindByUser.mockResolvedValue([{ endpoint: 'https://push.test/1', p256dh: 'k1', auth: 'a1' }]);

    const service = new NotificationService();
    await service.sendToUser('usr-1', { title: 'Teste', body: 'Corpo' });

    expect(mockSendNotification).toHaveBeenCalledTimes(1);
    expect(mockDispatch).not.toHaveBeenCalled();
  });

  it('deve despachar notification.sent via WhatsApp quando channels incluir whatsapp em sendToUser', async () => {
    mockFindByUser.mockResolvedValue([]);
    mockFindUserById.mockResolvedValue({ id: 'usr-1', name: 'Lucas', phone: '5511999998888' });

    const service = new NotificationService();
    await service.sendToUser('usr-1', {
      title: 'Ensaio Hoje',
      body: 'Confirmar presença às 19h',
      url: '/dashboard/events/1',
      channels: ['push', 'whatsapp'],
      organization_id: 'org-1',
    });

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'notification.sent',
        organization_id: 'org-1',
        data: expect.objectContaining({
          scope: 'user',
          title: 'Ensaio Hoje',
          body: 'Confirmar presença às 19h',
          recipients: [{ user_id: 'usr-1', user_name: 'Lucas', user_phone: '5511999998888' }],
        }),
      })
    );
  });

  it('deve despachar notification.sent com destinatários com telefone em sendToOrganization', async () => {
    mockFindByOrganization.mockResolvedValue([]);
    mockFindAllUsers.mockResolvedValue([
      { id: 'usr-1', name: 'Lucas', phone: '5511999998888' },
      { id: 'usr-2', name: 'Sem Zap', phone: null },
    ]);

    const service = new NotificationService();
    await service.sendToOrganization('org-1', {
      title: 'Aviso Geral',
      body: 'Nova cifra disponível',
      channels: ['whatsapp'],
    });

    expect(mockSendNotification).not.toHaveBeenCalled();
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'notification.sent',
        organization_id: 'org-1',
        data: expect.objectContaining({
          scope: 'organization',
          recipients: [{ user_id: 'usr-1', user_name: 'Lucas', user_phone: '5511999998888' }],
        }),
      })
    );
  });
});
