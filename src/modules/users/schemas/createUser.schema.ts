import { z } from 'zod';
import { strongPasswordSchema } from '../../../shared/utils/passwordPolicy';

export const createUserSchema = z.object({
  name: z.string({ required_error: 'O nome é obrigatório' })
    .min(3, 'O nome deve ter pelo menos 3 caracteres'),
  email: z.string({ required_error: 'O e-mail é obrigatório' })
    .email('Formato de e-mail inválido'),
  password: strongPasswordSchema.optional(),
  phone: z
    .string()
    .optional()
    .nullable()
    .refine(
      (val) => !val || val.replace(/\D/g, '').length >= 10,
      'O telefone/WhatsApp deve ter pelo menos 10 dígitos com DDD'
    ),
});

// Alterado de 'public type' para 'export type' 🛠️
export type CreateUserRawData = z.infer<typeof createUserSchema>;