import { pool } from '../../../config/database';
import { mailProvider } from '../../../shared/providers/MailProvider';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';
import { getFrontendBaseUrl, hashResetToken } from './InviteLinkHelper';
import crypto from 'crypto';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class ForgotPasswordService {
  async execute(email: string): Promise<void> {
    if (!email || typeof email !== 'string') {
      return;
    }

    const client = await pool.connect();
    try {
      const { CryptoService } = await import('../../../shared/utils/CryptoService');
      const emailHash = CryptoService.generateBlindIndex(email);

      const userResult = await client.query(
        `SELECT u.id, u.name, u.phone, ou.organization_id
         FROM users u
         LEFT JOIN organization_users ou ON ou.user_id = u.id
         WHERE u.email_hash = $1
         LIMIT 1`,
        [emailHash]
      );

      if (userResult.rows.length === 0) {
        // Retornamos silenciosamente para evitar enumeração de e-mails
        return;
      }

      const user = userResult.rows[0];
      user.name = CryptoService.decrypt(user.name);
      user.phone = user.phone ? CryptoService.decrypt(user.phone) : null;

      const token = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashResetToken(token);

      await client.query(
        "UPDATE users SET reset_token = $1, reset_token_expires = NOW() + INTERVAL '1 hour' WHERE id = $2",
        [tokenHash, user.id]
      );

      const resetLink = `${getFrontendBaseUrl()}/reset-password?token=${token}`;
      const safeName = escapeHtml(user.name);

      const emailBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Olá, ${safeName}!</h2>
          <p>Você solicitou a recuperação de senha para sua conta no Tom &amp; Ordem.</p>
          <p>Clique no botão abaixo para redefinir sua senha:</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${resetLink}" style="background-color: #f97316; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Redefinir Minha Senha</a>
          </div>
          <p>Ou copie e cole o link abaixo no seu navegador:</p>
          <p style="word-break: break-all; color: #6b7280; font-size: 14px;">${resetLink}</p>
          <p style="margin-top: 40px; font-size: 14px; color: #9ca3af;">Se você não solicitou isso, pode ignorar este e-mail em segurança. O link expira em 1 hora.</p>
        </div>
      `;

      try {
        await mailProvider.sendMail({
          to: email,
          subject: 'Tom & Ordem - Recuperação de Senha',
          body: emailBody,
          fromName: 'Tom & Ordem',
        });
      } catch (err) {
        console.error('[ForgotPasswordService] Falha ao enviar e-mail de recuperação (seguindo com WhatsApp):', err);
      }

      automationDispatcher
        .dispatch({
          event: 'user.password_reset',
          organization_id: user.organization_id || undefined,
          data: {
            user_id: user.id,
            user_name: user.name,
            user_phone: user.phone,
            reset_link: resetLink,
          },
        })
        .catch((err) => console.error('[ForgotPasswordService] Erro ao despachar automação:', err));
    } finally {
      client.release();
    }
  }
}
