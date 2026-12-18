import { compare } from 'bcryptjs';
import { sign } from 'jsonwebtoken';
import { UsersRepository } from '../repositories/UsersRepository';
import { AppError } from '../../../shared/errors/AppError';
import { AuthenticateUserRawData } from '../schemas/authenticate.schema';

export class AuthenticateUserService {
  private usersRepository: UsersRepository;

  constructor() {
    this.usersRepository = new UsersRepository();
  }

  async execute({ email, password }: AuthenticateUserRawData) {
    // 1. Busca o usuário
    const user = await this.usersRepository.findByEmail(email);

    if (!user) {
      throw new AppError('Email ou senha incorretos.', 401);
    }

    // 2. Compara a senha enviada com o hash salvo
    const passwordMatch = await compare(password, user.password_hash);

    if (!passwordMatch) {
      throw new AppError('Email ou senha incorretos.', 401);
    }

    const activeRole = user.org_role || user.legacy_role || 'musician';
    
    // 3. Verifica consentimento LGPD
    const { pool } = await import('../../../config/database');
    const lgpdRes = await pool.query('SELECT 1 FROM user_consents WHERE user_id = $1 LIMIT 1', [user.id]);
    const hasAcceptedTerms = (lgpdRes.rowCount ?? 0) > 0;
    
    // 4. Gera o Token JWT com token_version para invalidação em troca de senha
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new AppError('JWT_SECRET não configurado no servidor.', 500);
    }

    const { getUserTokenVersion } = await import('../../../shared/utils/tokenVersion');
    const tokenVersion = (await getUserTokenVersion(user.id)) ?? 1;
    
    const token = sign({ 
      role: activeRole, 
      organization_id: user.organization_id,
      is_super_admin: user.is_super_admin,
      token_version: tokenVersion
    }, secret, {
      subject: user.id.toString(), // ID do usuário como "sub"
      expiresIn: '1d', // Token expira em 1 dia
    });

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: activeRole,
        organization_id: user.organization_id,
        is_super_admin: user.is_super_admin,
        hasAcceptedTerms
      },
      token,
    };
  }
}