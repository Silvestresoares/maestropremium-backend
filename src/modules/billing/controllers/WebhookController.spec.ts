import { Request, Response } from 'express';
import { WebhookController } from './WebhookController';

const mockDispatch = jest.fn();
const mockQuery = jest.fn();
const mockRelease = jest.fn();

jest.mock('../../integrations/services/AutomationDispatcher', () => ({
  automationDispatcher: {
    dispatch: (...args: unknown[]) => mockDispatch(...args),
  },
}));

jest.mock('../../../config/database', () => ({
  pool: {
    connect: jest.fn().mockImplementation(() =>
      Promise.resolve({
        query: mockQuery,
        release: mockRelease,
      })
    ),
  },
}));

describe('WebhookController (Etapa 6)', () => {
  const originalEnv = process.env;
  let controller: WebhookController;
  let mockSend: jest.Mock;
  let mockStatus: jest.Mock;
  let mockResponse: Partial<Response>;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.ASAAS_WEBHOOK_TOKEN;
    delete process.env.ASAAS_WEBHOOK_TOKEN_TEST;
    controller = new WebhookController();
    mockSend = jest.fn();
    mockStatus = jest.fn().mockReturnValue({ send: mockSend });
    mockResponse = { status: mockStatus };
    mockDispatch.mockResolvedValue({ dispatched: true });
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('deve disparar billing.payment_confirmed quando receber PAYMENT_RECEIVED', async () => {
    mockQuery
      .mockResolvedValueOnce({ rows: [{ subscription_plan: 'Mensal' }] }) // SELECT plan
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'org-1',
            name: 'Igreja Central',
            subscription_plan: 'Mensal',
            subscription_expires_at: '2027-01-17T00:00:00.000Z',
            n8n_webhook_url: null,
          },
        ],
      }); // UPDATE RETURNING

    const req = {
      headers: {},
      body: {
        event: 'PAYMENT_RECEIVED',
        payment: {
          customer: 'cus_123',
          subscription: 'sub_123',
          value: 49.9,
          invoiceUrl: 'https://asaas.com/i/123',
        },
      },
    } as unknown as Request;

    await controller.handleAsaasWebhook(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'billing.payment_confirmed',
        organization_id: 'org-1',
        data: expect.objectContaining({
          organization_name: 'Igreja Central',
          plan: 'Mensal',
          value: 49.9,
          invoice_url: 'https://asaas.com/i/123',
        }),
      })
    );
  });

  it('deve disparar billing.payment_overdue quando receber PAYMENT_OVERDUE', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        {
          id: 'org-2',
          name: 'Igreja Sul',
          subscription_plan: 'Anual',
          n8n_webhook_url: null,
        },
      ],
    });

    const req = {
      headers: {},
      body: {
        event: 'PAYMENT_OVERDUE',
        payment: {
          customer: 'cus_456',
          value: 499,
          invoiceUrl: 'https://asaas.com/i/456',
        },
      },
    } as unknown as Request;

    await controller.handleAsaasWebhook(req, mockResponse as Response);

    expect(mockStatus).toHaveBeenCalledWith(200);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'billing.payment_overdue',
        organization_id: 'org-2',
        data: expect.objectContaining({
          event_type: 'PAYMENT_OVERDUE',
          organization_name: 'Igreja Sul',
          invoice_url: 'https://asaas.com/i/456',
        }),
      })
    );
  });
});
