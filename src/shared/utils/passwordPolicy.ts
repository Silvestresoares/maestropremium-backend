import { z } from 'zod';
import { AppError } from '../errors/AppError';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password123',
  'qwerty123',
  'admin123',
  'senha123',
  'mudar123',
  'abc12345',
  'a1b2c3d4',
]);

export function getPasswordValidationErrors(password: string): string[] {
  const errors: string[] = [];

  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`A senha deve ter pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  }
  if (typeof password === 'string' && password.length > PASSWORD_MAX_LENGTH) {
    errors.push(`A senha deve ter no máximo ${PASSWORD_MAX_LENGTH} caracteres.`);
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('A senha deve conter pelo menos 1 letra maiúscula.');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('A senha deve conter pelo menos 1 letra minúscula.');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('A senha deve conter pelo menos 1 número.');
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    errors.push('A senha deve conter pelo menos 1 caractere especial (ex: !@#$%).');
  }
  if (/\s/.test(password)) {
    errors.push('A senha não pode conter espaços.');
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    errors.push('Esta senha é muito comum. Escolha uma combinação mais segura.');
  }

  return errors;
}

export function assertPasswordStrength(password: string): void {
  const errors = getPasswordValidationErrors(password);
  if (errors.length > 0) {
    throw new AppError(errors[0], 400);
  }
}

export const strongPasswordSchema = z
  .string()
  .superRefine((val, ctx) => {
    const errors = getPasswordValidationErrors(val);
    if (errors.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: errors[0],
      });
    }
  });
