import crypto from 'crypto';
import { pool } from '../../../config/database';
import { AppError } from '../../../shared/errors/AppError';
import { CryptoService } from '../../../shared/utils/CryptoService';
import { mailProvider } from '../../../shared/providers/MailProvider';
import { EvolutionService } from '../../integrations/services/EvolutionService';
import { hashResetToken } from './InviteLinkHelper';

export type OtpChannel = 'whatsapp' | 'email';

export interface SendResetOtpResult {
  sent: boolean;
  channel: OtpChannel;
  destination_hint: string;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

function maskPhoneHint(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '***';
  return `***${digits.slice(-4)}`;
}

export async function ensureOtpTableExists(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_reset_otps (
      user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      otp_hash VARCHAR(64) NOT NULL,
      channel VARCHAR(20) NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

export class SendResetOtpService {
  async execute(token: string, preferredChannel?: OtpChannel): Promise<SendResetOtpResult> {
    if (!token || typeof token !== 'string') {
      throw new AppError('Token de redefinição inválido ou expirado.', 400);
    }

    await ensureOtpTableExists();

    const tokenHash = hashResetToken(token);
    const { rows } = await pool.query(
      `SELECT u.id, u.name, u.email, u.phone, o.evolution_instance
       FROM users u
       LEFT JOIN organization_users ou ON ou.user_id = u.id
       LEFT JOIN organizations o ON o.id = ou.organization_id
       WHERE u.reset_token = $1 AND u.reset_token_expires > CURRENT_TIMESTAMP
       LIMIT 1`,
      [tokenHash]
    );

    if (rows.length === 0) {
      throw new AppError('Link inválido ou expirado. Solicite um novo link.', 400);
    }

    const row = rows[0];
    const name = CryptoService.decrypt(row.name);
    const email = CryptoService.decrypt(row.email);
    const phone = row.phone ? CryptoService.decrypt(row.phone) : null;
    const evolutionInstance: string | undefined = row.evolution_instance || undefined;

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashResetToken(otpCode);

    const evolutionService = new EvolutionService();
    const canTryWhatsapp = Boolean(phone && evolutionService.isConfigured(evolutionInstance ? { instance: evolutionInstance } : undefined));

    let chosenChannel: OtpChannel = preferredChannel || (canTryWhatsapp ? 'whatsapp' : 'email');

    if (chosenChannel === 'whatsapp') {
      if (!phone) {
        if (preferredChannel === 'whatsapp') {
          throw new AppError('Nenhum número de WhatsApp cadastrado para esta conta. Escolha receber por E-mail.', 400);
        }
        chosenChannel = 'email';
      } else {
        try {
          const waResult = await evolutionService.sendText(
            phone,
            `Tom & Ordem: seu código de verificação para definir sua senha é *${otpCode}*. Ele expira em 10 minutos.`,
            evolutionInstance ? { instance: evolutionInstance } : undefined
          );
          if (!waResult.sent) {
            if (preferredChannel === 'whatsapp') {
              throw new AppError('WhatsApp não configurado no momento. Escolha receber por E-mail.', 400);
            }
            chosenChannel = 'email';
          }
        } catch (err) {
          if (preferredChannel === 'whatsapp') {
            throw new AppError('Não foi possível enviar o código via WhatsApp agora. Tente por E-mail.', 502);
          }
          console.error('[SendResetOtpService] Falha no WhatsApp, tentando e-mail:', err);
          chosenChannel = 'email';
        }
      }
    }

    if (chosenChannel === 'email') {
      const safeName = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      await mailProvider.sendMail({
        to: email,
        subject: 'Tom & Ordem - Código de Verificação',
        body: `
          <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto;">
            <h2>Olá, ${safeName}!</h2>
            <p>Use o código abaixo para confirmar a criação ou alteração da sua senha no Tom &amp; Ordem:</p>
            <div style="margin: 24px 0; text-align: center;">
              <span style="display: inline-block; padding: 14px 28px; font-size: 28px; font-weight: 800; letter-spacing: 6px; background: #18181b; color: #f97316; border-radius: 8px;">${otpCode}</span>
            </div>
            <p style="color: #6b7280; font-size: 14px;">Este código expira em 10 minutos. Se você não solicitou, ignore este e-mail.</p>
          </div>
        `,
        fromName: 'Tom & Ordem',
      });
    }

    await pool.query(
      `INSERT INTO password_reset_otps (user_id, otp_hash, channel, attempts, expires_at, created_at)
       VALUES ($1, $2, $3, 0, NOW() + INTERVAL '10 minutes', NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET otp_hash = EXCLUDED.otp_hash, channel = EXCLUDED.channel, attempts = 0, expires_at = EXCLUDED.expires_at, created_at = NOW()`,
      [row.id, otpHash, chosenChannel]
    );

    return {
      sent: true,
      channel: chosenChannel,
      destination_hint: chosenChannel === 'whatsapp' && phone ? maskPhoneHint(phone) : maskEmail(email),
    };
  }
}
