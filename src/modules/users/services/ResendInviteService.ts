import { UsersRepository } from '../repositories/UsersRepository';
import { AppError } from '../../../shared/errors/AppError';
import { issueAndSendInviteLink, SendInviteResult } from './InviteLinkHelper';

export class ResendInviteService {
  private usersRepository: UsersRepository;

  constructor() {
    this.usersRepository = new UsersRepository();
  }

  async execute(userId: string | number, organization_id?: string): Promise<SendInviteResult> {
    const user = await this.usersRepository.findById(userId);

    if (!user) {
      throw new AppError('Usuário não encontrado.', 404);
    }

    if (organization_id) {
      const isMember = await this.usersRepository.checkUserInOrganization(user.id, organization_id);
      if (!isMember) {
        throw new AppError('Usuário não pertence a esta equipe.', 403);
      }
    }

    return issueAndSendInviteLink({
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      userPhone: user.phone,
      organizationId: organization_id,
    });
  }
}
