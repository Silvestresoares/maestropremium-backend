import axios from 'axios';
import { AutomationDispatcher } from './AutomationDispatcher';
import { normalizePhone } from '../../../shared/utils/phone';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockPoolQuery = jest.fn();
jest.mock('../../../config/database', () => ({
  pool: {
    query: (...args: unknown[]) => mockPoolQuery(...args),
  },
}));

describe('normalizePhone', () => {
  it('deve remover máscara e adicionar DDI 55 para números brasileiros de 10 ou 11 dígitos', () => {
    expect(normalizePhone('(11) 99999-8888')).toBe('5511999998888');
    expect(normalizePhone('(11) 3333-4444')).toBe('551133334444');
  });

  it('deve preservar DDI 55 quando já estiver presente', () => {
    expect(normalizePhone('+55 11 99999-8888')).toBe('5511999998888');
  });

  it('deve retornar null para valores vazios ou inválidos', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
  });
});

describe('AutomationDispatcher', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetAllMocks();
    process.env = { ...originalEnv };
    delete process.env.N8N_WEBHOOK_URL;
    delete process.env.N8N_WEBHOOK_SECRET;
    mockPoolQuery.mockResolvedValue({ rows: [] });
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('não deve lançar erro nem chamar axios quando N8N_WEBHOOK_URL não está configurado', async () => {
    const dispatcher = new AutomationDispatcher();
    const result = await dispatcher.dispatch({
      event: 'schedule.created',
      organization_id: 'org-1',
      data: { schedule_id: 'sch-1' },
    });

    expect(result.dispatched).toBe(false);
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });

  it('deve enviar POST para N8N_WEBHOOK_URL com header x-maestro-secret', async () => {
    process.env.N8N_WEBHOOK_URL = 'https://n8n.example.com/webhook/maestro';
    process.env.N8N_WEBHOOK_SECRET = 'segredo-super';
    mockedAxios.post.mockResolvedValue({ status: 200, data: { ok: true } });

    const dispatcher = new AutomationDispatcher();
    const result = await dispatcher.dispatch({
      event: 'schedule.created',
      organization_id: 'org-1',
      data: { schedule_id: 'sch-1' },
    });

    expect(result.dispatched).toBe(true);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://n8n.example.com/webhook/maestro',
      expect.objectContaining({
        event: 'schedule.created',
        organization_id: 'org-1',
        data: { schedule_id: 'sch-1' },
      }),
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-maestro-secret': 'segredo-super',
        }),
        timeout: 5000,
      })
    );
  });

  it('deve ser fail-safe quando a requisição ao n8n falhar', async () => {
    process.env.N8N_WEBHOOK_URL = 'https://n8n.example.com/webhook/maestro';
    mockedAxios.post.mockRejectedValue(new Error('Network timeout'));

    const dispatcher = new AutomationDispatcher();
    const result = await dispatcher.dispatch({
      event: 'user.invited',
      organization_id: 'org-1',
      data: { user_id: 'usr-1' },
    });

    expect(result.dispatched).toBe(false);
    expect(result.error).toBe('Network timeout');
  });

  it('deve injetar evolution_instance da organização automaticamente e respeitar whatsapp_settings', async () => {
    process.env.N8N_WEBHOOK_URL = 'https://n8n.example.com/webhook/maestro';
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          evolution_instance: 'silvestre_soares',
          n8n_webhook_url: null,
          whatsapp_settings: { event_team_added: true },
        },
      ],
    });
    mockedAxios.post.mockResolvedValue({ status: 200, data: { ok: true } });

    const dispatcher = new AutomationDispatcher();
    const result = await dispatcher.dispatch({
      event: 'event.team_added',
      organization_id: 'org-1',
      data: { user_phone: '5511999998888' },
    });

    expect(result.dispatched).toBe(true);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      'https://n8n.example.com/webhook/maestro',
      expect.objectContaining({
        data: expect.objectContaining({
          user_phone: '5511999998888',
          evolution_instance: 'silvestre_soares',
        }),
      }),
      expect.any(Object)
    );
  });

  it('não deve disparar quando a preferência whatsapp_settings do evento estiver desativada', async () => {
    process.env.N8N_WEBHOOK_URL = 'https://n8n.example.com/webhook/maestro';
    mockPoolQuery.mockResolvedValueOnce({
      rows: [
        {
          evolution_instance: 'silvestre_soares',
          n8n_webhook_url: null,
          whatsapp_settings: { event_team_added: false },
        },
      ],
    });

    const dispatcher = new AutomationDispatcher();
    const result = await dispatcher.dispatch({
      event: 'event.team_added',
      organization_id: 'org-1',
      data: { user_phone: '5511999998888' },
    });

    expect(result.dispatched).toBe(false);
    expect(result.reason).toBe('disabled_by_org_settings');
    expect(mockedAxios.post).not.toHaveBeenCalled();
  });
});
