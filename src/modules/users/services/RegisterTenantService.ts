import { hash } from 'bcryptjs';
import { pool } from '../../../config/database';
import { UsersRepository } from '../repositories/UsersRepository';
import { AppError } from '../../../shared/errors/AppError';
import { sign } from 'jsonwebtoken';
import { CryptoService } from '../../../shared/utils/CryptoService';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';
import { assertPasswordStrength } from '../../../shared/utils/passwordPolicy';
import { DEFAULT_SAMPLE_SONGS } from '../constants/defaultSampleSongs';

interface RegisterTenantRequest {
  name: string;
  email: string;
  password: string;
  organizationName: string;
  acceptedTerms: boolean;
  isAdult: boolean;
  ipAddress?: string;
}

export class RegisterTenantService {
  async execute({ name, email, password, organizationName, acceptedTerms, isAdult, ipAddress }: RegisterTenantRequest) {
    if (!name || !email || !password || !organizationName) {
      throw new AppError('Todos os campos (nome, e-mail, senha, ministério) são obrigatórios.', 400);
    }
    if (!acceptedTerms || !isAdult) {
      throw new AppError('Você precisa aceitar os Termos e confirmar maioridade.', 400);
    }
    assertPasswordStrength(password);

    const client = await pool.connect();
    let user;
    let newOrganizationId;

    try {
      await client.query('BEGIN');

      const usersRepo = new UsersRepository();
      const existingUser = await usersRepo.findByEmail(email);
      let userId;

      if (existingUser) {
        // Usuário já existe, vamos apenas aproveitar a conta
        userId = existingUser.id;
      } else {
        // Criar novo usuário
        const passwordHash = await hash(password, 10);
        const encName = CryptoService.encrypt(name);
        const encEmail = CryptoService.encrypt(email);
        const emailHash = CryptoService.generateBlindIndex(email);

        const { rows: userRows } = await client.query(`
          INSERT INTO users (name, email, email_hash, password_hash)
          VALUES ($1, $2, $3, $4)
          RETURNING id, name, email;
        `, [encName, encEmail, emailHash, passwordHash]);
        userId = userRows[0].id;
        user = userRows[0];
        
        user.name = CryptoService.decrypt(user.name);
        user.email = CryptoService.decrypt(user.email);
      }

      // Criar a Organização com período de Trial de 30 dias
      const orgResult = await client.query(`
        INSERT INTO organizations (name, subscription_status, subscription_expires_at)
        VALUES ($1, 'TRIAL', CURRENT_TIMESTAMP + INTERVAL '30 days')
        RETURNING id, name;
      `, [organizationName]);
      newOrganizationId = orgResult.rows[0].id;

      // Vincular o usuário à organização como ADMIN
      await client.query(`
        INSERT INTO organization_users (user_id, organization_id, role)
        VALUES ($1, $2, $3)
      `, [userId, newOrganizationId, 'admin']);

      // Gravar o consentimento LGPD
      await client.query(`
        INSERT INTO user_consents (user_id, document_version, ip_address)
        VALUES ($1, 'v1.0', $2)
      `, [userId, ipAddress || '0.0.0.0']);

      // Inserir 2 músicas de exemplo no repertório da nova organização
      for (const sample of DEFAULT_SAMPLE_SONGS) {
        await client.query(`
          INSERT INTO songs (organization_id, title, artist, tone, bpm, time_signature, file_url, chord_pro, sections, audio_files, is_system_provided)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, TRUE)
        `, [
          newOrganizationId,
          sample.title,
          sample.artist,
          sample.tone,
          sample.bpm,
          sample.time_signature,
          '',
          sample.chord_pro,
          JSON.stringify(sample.sections || []),
          JSON.stringify(sample.audio_files || []),
        ]);
      }

      await client.query('COMMIT');

      // Se o usuário já existia, pegamos os dados para retornar
      if (existingUser) {
        user = {
          id: existingUser.id,
          name: existingUser.name,
          email: existingUser.email
        };
      }

    } catch (error) {
      await client.query('ROLLBACK');
      console.error(error);
      throw new AppError('Erro ao registrar nova organização.', 500);
    } finally {
      client.release();
    }

    // Já devolve o token para ele entrar logado direto
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new AppError('JWT_SECRET não configurado no servidor.', 500);
    }
    const { getUserTokenVersion } = await import('../../../shared/utils/tokenVersion');
    const tokenVersion = (await getUserTokenVersion(user.id)) ?? 1;
    const token = sign({ 
      role: 'admin', 
      organization_id: newOrganizationId,
      token_version: tokenVersion
    }, secret, {
      subject: user.id.toString(),
      expiresIn: '1d',
    });

    automationDispatcher
      .dispatch({
        event: 'tenant.registered',
        organization_id: newOrganizationId,
        data: {
          organization_name: organizationName,
          admin_id: user.id,
          admin_name: user.name,
          admin_email: user.email,
        },
      })
      .catch((err) => console.error('[RegisterTenantService] Erro ao despachar automação:', err));

    return {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: 'admin',
        organization_id: newOrganizationId
      },
      token
    };
  }
}
