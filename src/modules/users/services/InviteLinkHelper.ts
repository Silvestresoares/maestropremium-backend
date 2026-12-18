import crypto from 'crypto';
import { pool } from '../../../config/database';
import { mailProvider } from '../../../shared/providers/MailProvider';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getFrontendBaseUrl(): string {
  return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
}

export function hashResetToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

interface SendInviteParams {
  userId: string | number;
  userName: string;
  userEmail: string;
  userPhone?: string | null;
  organizationId?: string;
}

export interface SendInviteResult {
  invite_link?: string;
  email_sent: boolean;
}

/**
 * Gera token de primeiro acesso (48h), envia e-mail sem derrubar o fluxo em caso de falha SMTP
 * e despacha a automação WhatsApp (user.invited).
 */
export async function issueAndSendInviteLink({
  userId,
  userName,
  userEmail,
  userPhone,
  organizationId,
}: SendInviteParams): Promise<SendInviteResult> {
  const inviteToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashResetToken(inviteToken);
  let tenantName = '';

  const client = await pool.connect();
  try {
    await client.query(
      "UPDATE users SET reset_token = $1, reset_token_expires = NOW() + INTERVAL '48 hours' WHERE id = $2",
      [tokenHash, userId]
    );

    if (organizationId) {
      const res = await client.query('SELECT name FROM organizations WHERE id = $1', [organizationId]);
      if (res.rows.length > 0) {
        tenantName = res.rows[0].name;
      }
    }
  } finally {
    client.release();
  }

  const inviteLink = `${getFrontendBaseUrl()}/reset-password?token=${inviteToken}&invite=true`;
  const safeName = escapeHtml(userName);
  const safeTenant = escapeHtml(tenantName);

  const emailBody = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
      <h2>Olá, ${safeName}!</h2>
      <p>Você foi convidado para participar da equipe ${safeTenant ? `<strong>${safeTenant}</strong> ` : ''}no Tom &amp; Ordem.</p>
      <p>Clique no botão abaixo para definir sua senha inicial e acessar o sistema:</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${inviteLink}" style="background-color: #f97316; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Definir Minha Senha</a>
      </div>
      <p>Ou copie e cole o link abaixo no seu navegador:</p>
      <p style="word-break: break-all; color: #6b7280; font-size: 14px;">${inviteLink}</p>
      <p style="margin-top: 40px; font-size: 14px; color: #9ca3af;">O link expira em 48 horas.</p>
    </div>
  `;

  let emailSent = false;
  try {
    await mailProvider.sendMail({
      to: userEmail,
      subject: tenantName ? `Convite para a equipe ${tenantName} - Tom & Ordem` : 'Convite para a equipe - Tom & Ordem',
      body: emailBody,
      fromName: tenantName ? `Tom & Ordem - ${tenantName}` : 'Tom & Ordem',
    });
    emailSent = true;
  } catch (err) {
    console.error('[InviteLinkHelper] Falha ao enviar e-mail de convite (seguindo com link/WhatsApp):', err);
  }

  automationDispatcher
    .dispatch({
      event: 'user.invited',
      organization_id: organizationId,
      data: {
        user_id: userId,
        user_name: userName,
        user_email: userEmail,
        user_phone: userPhone || null,
        tenant_name: tenantName,
        invite_link: inviteLink,
      },
    })
    .catch((err) => console.error('[InviteLinkHelper] Erro ao despachar automação:', err));

  return {
    invite_link: emailSent ? undefined : inviteLink,
    email_sent: emailSent,
  };
}
