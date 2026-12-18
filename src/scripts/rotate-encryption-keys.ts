import crypto from 'crypto';
import { pool } from '../config/database';
import { normalizePhone } from '../shared/utils/phone';

function deriveKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(String(secret)).digest();
}

function decryptWithKey(encryptedText: string | null, key: Buffer): string | null {
  if (!encryptedText) return encryptedText;
  const parts = encryptedText.split(':');
  if (parts.length !== 3) return encryptedText;

  const [ivBase64, authTagBase64, encryptedBase64] = parts;
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivBase64, 'base64'));
  decipher.setAuthTag(Buffer.from(authTagBase64, 'base64'));
  let decrypted = decipher.update(encryptedBase64, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

function encryptWithKey(text: string | null, key: Buffer): string | null {
  if (!text) return text;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  let encrypted = cipher.update(text, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  const authTag = cipher.getAuthTag().toString('base64');
  return `${iv.toString('base64')}:${authTag}:${encrypted}`;
}

function blindIndex(text: string | null, salt: string): string | null {
  if (!text) return null;
  return crypto.createHmac('sha256', salt).update(text.toLowerCase().trim()).digest('hex');
}

async function rotateKeys() {
  const oldKeySecret = process.env.OLD_ENCRYPTION_KEY || 'default-super-secret-key-32-byte';
  const newKeySecret = process.env.NEW_ENCRYPTION_KEY;
  const newSalt = process.env.NEW_BLIND_INDEX_SALT;

  if (!newKeySecret || !newSalt) {
    throw new Error('NEW_ENCRYPTION_KEY e NEW_BLIND_INDEX_SALT são obrigatórios.');
  }

  const oldKey = deriveKey(oldKeySecret);
  const newKey = deriveKey(newKeySecret);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query('SELECT id, name, email, phone FROM users;');
    console.log(`⏳ Rotacionando criptografia de ${rows.length} usuários...`);

    for (const row of rows) {
      const plainName = decryptWithKey(row.name, oldKey);
      const plainEmail = decryptWithKey(row.email, oldKey);
      const plainPhone = decryptWithKey(row.phone, oldKey);
      const normalizedPhone = normalizePhone(plainPhone);

      const newName = encryptWithKey(plainName, newKey);
      const newEmail = encryptWithKey(plainEmail, newKey);
      const newPhone = normalizedPhone ? encryptWithKey(normalizedPhone, newKey) : null;
      const newEmailHash = blindIndex(plainEmail, newSalt);
      const newPhoneHash = normalizedPhone ? blindIndex(normalizedPhone, newSalt) : null;

      await client.query(
        `UPDATE users
         SET name = $1, email = $2, email_hash = $3, phone = $4, phone_hash = $5
         WHERE id = $6;`,
        [newName, newEmail, newEmailHash, newPhone, newPhoneHash, row.id]
      );
    }

    await client.query('COMMIT');
    console.log('✅ SUCESSO: Rotação de chaves LGPD concluída!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('❌ Erro na rotação de chaves (ROLLBACK aplicado):', error);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

rotateKeys();
