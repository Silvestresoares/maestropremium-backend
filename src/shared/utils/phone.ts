/**
 * Normaliza números de telefone/WhatsApp para somente dígitos com DDI.
 * Para números brasileiros de 10 ou 11 dígitos sem DDI, adiciona o prefixo 55.
 */
export function normalizePhone(phone?: string | null): string | null {
  if (!phone) return null;

  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;

  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }

  return digits;
}
