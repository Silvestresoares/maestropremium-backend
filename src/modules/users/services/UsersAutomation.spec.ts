import { ResendInviteService } from './ResendInviteService';
import { ForgotPasswordService } from './ForgotPasswordService';
import { RegisterTenantService } from './RegisterTenantService';
import { CryptoService } from '../../../shared/utils/CryptoService';

const mockDispatch = jest.fn();
const mockSendMail = jest.fn();
const mockFindById = jest.fn();
const mockCheckUserInOrganization = jest.fn();
const mockFindByEmail = jest.fn();
const mockClientQuery = jest.fn();
const mockClientRelease = jest.fn();

jest.mock('../../integrations/services/AutomationDispatcher', () => ({
  automationDispatcher: {
    dispatch: (...args: unknown[]) => mockDispatch(...args),
  },
}));

jest.mock('../../../shared/providers/MailProvider', () => ({
  mailProvider: {
    sendMail: (...args: unknown[]) => mockSendMail(...args),
  },
}));

jest.mock('../repositories/UsersRepository', () => ({
  UsersRepository: jest.fn().mockImplementation(() => ({
    findById: mockFindById,
    checkUserInOrganization: mockCheckUserInOrganization,
    findByEmail: mockFindByEmail,
  })),
}));

jest.mock('../../../config/database', () => ({
  pool: {
    connect: jest.fn().mockImplementation(() =>
      Promise.resolve({
        query: mockClientQuery,
        release: mockClientRelease,
      })
    ),
  },
}));

describe('Users Automation Events (Etapa 4)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDispatch.mockResolvedValue({ dispatched: true });
    mockSendMail.mockResolvedValue(undefined);
  });

  it('ResendInviteService deve disparar evento user.invited para o n8n', async () => {
    mockFindById.mockResolvedValue({
      id: 'usr-1',
      name: 'Carlos Músico',
      email: 'carlos@igreja.com',
      phone: '5511999998888',
    });
    mockCheckUserInOrganization.mockResolvedValue(true);
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // UPDATE reset_token
      .mockResolvedValueOnce({ rows: [{ name: 'Igreja Central' }] }); // SELECT org name

    const service = new ResendInviteService();
    await service.execute('usr-1', 'org-1');

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'user.invited',
        organization_id: 'org-1',
        data: expect.objectContaining({
          user_id: 'usr-1',
          user_name: 'Carlos Músico',
          user_phone: '5511999998888',
          tenant_name: 'Igreja Central',
          invite_link: expect.stringContaining('/reset-password?token='),
        }),
      })
    );
  });

  it('ForgotPasswordService deve disparar evento user.password_reset para o n8n', async () => {
    const encName = CryptoService.encrypt('Ana Vocal');
    const encPhone = CryptoService.encrypt('5511988887777');
    mockClientQuery
      .mockResolvedValueOnce({ rows: [{ id: 'usr-2', name: encName, phone: encPhone }] })
      .mockResolvedValueOnce({ rows: [] });

    const service = new ForgotPasswordService();
    await service.execute('ana@igreja.com');

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'user.password_reset',
        data: expect.objectContaining({
          user_id: 'usr-2',
          user_name: 'Ana Vocal',
          user_phone: '5511988887777',
          reset_link: expect.stringContaining('/reset-password?token='),
        }),
      })
    );
  });

  it('RegisterTenantService deve disparar evento tenant.registered para o n8n', async () => {
    mockFindByEmail.mockResolvedValue(null);
    mockClientQuery
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({
        rows: [
          {
            id: 'usr-admin',
            name: CryptoService.encrypt('Pastor Marcos'),
            email: CryptoService.encrypt('marcos@igreja.com'),
          },
        ],
      }) // INSERT users
      .mockResolvedValueOnce({ rows: [{ id: 'org-new', name: 'Igreja Esperança' }] }) // INSERT org
      .mockResolvedValueOnce({ rows: [] }) // INSERT org_users
      .mockResolvedValueOnce({ rows: [] }) // INSERT user_consents
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const service = new RegisterTenantService();
    await service.execute({
      name: 'Pastor Marcos',
      email: 'marcos@igreja.com',
      password: 'password123',
      organizationName: 'Igreja Esperança',
      acceptedTerms: true,
      isAdult: true,
    });

    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'tenant.registered',
        organization_id: 'org-new',
        data: expect.objectContaining({
          organization_name: 'Igreja Esperança',
          admin_id: 'usr-admin',
          admin_name: 'Pastor Marcos',
          admin_email: 'marcos@igreja.com',
        }),
      })
    );
  });
});
