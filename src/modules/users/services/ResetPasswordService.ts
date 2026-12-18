import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { pool } from '../../../config/database';
import { AppError } from '../../../shared/errors/AppError';
import { hashResetToken } from './InviteLinkHelper';
import { ensureOtpTableExists } from './SendResetOtpService';
import { assertPasswordStrength } from '../../../shared/utils/passwordPolicy';
import { ensureTokenVersionColumn } from '../../../shared/utils/tokenVersion';

const MAX_OTP_ATTEMPTS = 5;

export class ResetPasswordService {
  async execute(token: string, newPassword: string, otpCode?: string): Promise<void> {
    if (!token || typeof token !== 'string') {
      throw new AppError('Token inválido ou expirado.', 400);
    }

    if (!newPassword || typeof newPassword !== 'string') {
      throw new AppError('A nova senha é obrigatória.', 400);
    }
    assertPasswordStrength(newPassword);

    const cleanOtp = typeof otpCode === 'string' ? otpCode.trim() : '';
    if (!/^\d{6}$/.test(cleanOtp)) {
      throw new AppError('Informe o código de verificação de 6 dígitos.', 400);
    }

    await ensureOtpTableExists();

    const tokenHash = hashResetToken(token);
    const otpHash = hashResetToken(cleanOtp);
    const client = await pool.connect();

    try {
      const result = await client.query(
        'SELECT id FROM users WHERE reset_token = $1 AND reset_token_expires > CURRENT_TIMESTAMP',
        [tokenHash]
      );

      if (result.rows.length === 0) {
        throw new AppError('Token inválido ou expirado.', 400);
      }

      const userId = result.rows[0].id;

      const otpResult = await client.query(
        'SELECT otp_hash, attempts, expires_at FROM password_reset_otps WHERE user_id = $1',
        [userId]
      );

      if (otpResult.rows.length === 0) {
        throw new AppError('Solicite o código de verificação antes de salvar a senha.', 400);
      }

      const otpRow = otpResult.rows[0];
      if (new Date(otpRow.expires_at).getTime() <= Date.now()) {
        await client.query('DELETE FROM password_reset_otps WHERE user_id = $1', [userId]);
        throw new AppError('Código de verificação expirado. Solicite um novo código.', 400);
      }

      if (Number(otpRow.attempts) >= MAX_OTP_ATTEMPTS) {
        await client.query('DELETE FROM password_reset_otps WHERE user_id = $1', [userId]);
        throw new AppError('Muitas tentativas inválidas. Solicite um novo código.', 429);
      }

      const storedBuf = Buffer.from(String(otpRow.otp_hash), 'utf8');
      const incomingBuf = Buffer.from(otpHash, 'utf8');
      const isMatch = storedBuf.length === incomingBuf.length && crypto.timingSafeEqual(storedBuf, incomingBuf);

      if (!isMatch) {
        const nextAttempts = Number(otpRow.attempts) + 1;
        if (nextAttempts >= MAX_OTP_ATTEMPTS) {
          await client.query('DELETE FROM password_reset_otps WHERE user_id = $1', [userId]);
          throw new AppError('Muitas tentativas inválidas. Solicite um novo código.', 429);
        }
        await client.query('UPDATE password_reset_otps SET attempts = $1 WHERE user_id = $2', [nextAttempts, userId]);
        throw new AppError('Código de verificação inválido.', 400);
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await ensureTokenVersionColumn();

      await client.query('BEGIN');
      await client.query(
        'UPDATE users SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL, token_version = COALESCE(token_version, 1) + 1 WHERE id = $2',
        [hashedPassword, userId]
      );
      await client.query('DELETE FROM password_reset_otps WHERE user_id = $1', [userId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }
}
