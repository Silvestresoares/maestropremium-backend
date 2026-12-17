import { pool } from '../../../config/database';
import { CreateUserRawData } from '../schemas/createUser.schema';
import { CryptoService } from '../../../shared/utils/CryptoService';
import { normalizePhone } from '../../../shared/utils/phone';

export interface UserRow {
  id: number; // Certifique-se de que o tipo condiz com seu banco (uuid geralmente é string)
  name: string;
  email: string;
  phone?: string | null;
  password_hash: string; 
  role: string;
  created_at: Date;
  legacy_role?: string;
}

export class UsersRepository {
  async findById(id: number | string): Promise<UserRow | null> {
    const query = 'SELECT id, name, email, phone, password_hash, role FROM users WHERE id = $1 LIMIT 1;';
    const result = await pool.query(query, [id]);
    const row = result.rows[0];
    if (row) {
      row.name = CryptoService.decrypt(row.name);
      row.email = CryptoService.decrypt(row.email);
      row.phone = row.phone ? CryptoService.decrypt(row.phone) : null;
    }
    return row || null;
  }

  async findByEmail(email: string): Promise<UserRow & { organization_id?: string; org_role?: string, is_super_admin?: boolean } | null> {
    const emailHash = CryptoService.generateBlindIndex(email);
    const query = `
      SELECT u.id, u.name, u.email, u.phone, u.password_hash, u.is_super_admin,
             ou.organization_id, ou.role as org_role, u.role as legacy_role
      FROM users u
      LEFT JOIN organization_users ou ON ou.user_id = u.id
      WHERE u.email_hash = $1
      LIMIT 1;
    `;
    const result = await pool.query(query, [emailHash]);
    const row = result.rows[0];
    if (row) {
      row.name = CryptoService.decrypt(row.name);
      row.email = CryptoService.decrypt(row.email);
      row.phone = row.phone ? CryptoService.decrypt(row.phone) : null;
    }
    return row || null;
  }

  async findByPhoneHash(phone: string): Promise<UserRow | null> {
    const normalized = normalizePhone(phone);
    if (!normalized) return null;
    const phoneHash = CryptoService.generateBlindIndex(normalized);
    const query = 'SELECT id, name, email, phone, password_hash, role FROM users WHERE phone_hash = $1 LIMIT 1;';
    const result = await pool.query(query, [phoneHash]);
    const row = result.rows[0];
    if (row) {
      row.name = CryptoService.decrypt(row.name);
      row.email = CryptoService.decrypt(row.email);
      row.phone = row.phone ? CryptoService.decrypt(row.phone) : null;
    }
    return row || null;
  }
  
  async findAll(organization_id?: string): Promise<Omit<UserRow, 'password_hash'>[]> {
    if (!organization_id) return []; // Retorna vazio se não tiver org, por segurança
    const query = `
      SELECT u.id, u.name, u.email, u.phone, ou.role, u.created_at 
      FROM users u
      INNER JOIN organization_users ou ON ou.user_id = u.id
      WHERE ou.organization_id = $1
      ORDER BY u.created_at DESC;
    `;
    const result = await pool.query(query, [organization_id]);
    return result.rows.map(row => ({
      ...row,
      name: CryptoService.decrypt(row.name),
      email: CryptoService.decrypt(row.email),
      phone: row.phone ? CryptoService.decrypt(row.phone) : null,
    }));
  }

  async checkUserInOrganization(user_id: string | number, organization_id: string): Promise<boolean> {
    const query = 'SELECT 1 FROM organization_users WHERE user_id = $1 AND organization_id = $2;';
    const result = await pool.query(query, [user_id, organization_id]);
    return (result.rowCount ?? 0) > 0;
  }

  
  async update(id: string | number, name: string, email: string, phone?: string | null): Promise<UserRow | null> {
    const emailHash = CryptoService.generateBlindIndex(email);
    const encName = CryptoService.encrypt(name);
    const encEmail = CryptoService.encrypt(email);

    let encPhone: string | null | undefined = undefined;
    let phoneHash: string | null | undefined = undefined;
    if (phone !== undefined) {
      const normalized = normalizePhone(phone);
      encPhone = normalized ? CryptoService.encrypt(normalized) : null;
      phoneHash = normalized ? CryptoService.generateBlindIndex(normalized) : null;
    }

    const query = phone !== undefined
      ? 'UPDATE users SET name = $1, email = $2, email_hash = $3, phone = $4, phone_hash = $5 WHERE id = $6 RETURNING id, name, email, phone, role, created_at;'
      : 'UPDATE users SET name = $1, email = $2, email_hash = $3 WHERE id = $4 RETURNING id, name, email, phone, role, created_at;';

    const params = phone !== undefined
      ? [encName, encEmail, emailHash, encPhone, phoneHash, id]
      : [encName, encEmail, emailHash, id];

    const result = await pool.query(query, params);
    
    const row = result.rows[0];
    if (row) {
      row.name = CryptoService.decrypt(row.name);
      row.email = CryptoService.decrypt(row.email);
      row.phone = row.phone ? CryptoService.decrypt(row.phone) : null;
    }
    return row || null;
  }
  async updatePassword(id: number | string, password_hash: string): Promise<void> {
    const query = 'UPDATE users SET password_hash = $1 WHERE id = $2;';
    await pool.query(query, [password_hash, id]);
  }
  
  async updateRole(id: number | string, role: string, organization_id?: string): Promise<UserRow | null> {
    if (!organization_id) return null;
    const query = 'UPDATE organization_users SET role = $1 WHERE user_id = $2 AND organization_id = $3 RETURNING role;';
    const result = await pool.query(query, [role, id, organization_id]);
    return result.rows[0] || null;
  }

  async delete(id: number | string, organization_id?: string): Promise<void> {
    if (!organization_id) return;
    // Remove the user from the organization
    const query = 'DELETE FROM organization_users WHERE user_id = $1 AND organization_id = $2;';
    await pool.query(query, [id, organization_id]);
  }

  // LGPD: Exclusão completa do titular (Art. 18)
  async deleteAccount(id: number | string): Promise<void> {
    const query = 'DELETE FROM users WHERE id = $1;';
    await pool.query(query, [id]);
  }
  
  // CORREÇÃO AQUI: Mudamos a assinatura para receber password_hash diretamente
  // CORREÇÃO AQUI: Mudamos a assinatura para receber password_hash diretamente
  async create({ name, email, password_hash, phone, organization_id, role = 'musician' }: { name: string; email: string; password_hash: string; phone?: string | null; organization_id?: string; role?: string }): Promise<UserRow> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const emailHash = CryptoService.generateBlindIndex(email);
      const encName = CryptoService.encrypt(name);
      const encEmail = CryptoService.encrypt(email);

      const normalizedPhone = normalizePhone(phone);
      const encPhone = normalizedPhone ? CryptoService.encrypt(normalizedPhone) : null;
      const phoneHash = normalizedPhone ? CryptoService.generateBlindIndex(normalizedPhone) : null;

      const queryUser = `
        INSERT INTO users (name, email, email_hash, password_hash, phone, phone_hash) 
        VALUES ($1, $2, $3, $4, $5, $6) 
        RETURNING id, name, email, phone, created_at;
      `;
      const result = await client.query(queryUser, [encName, encEmail, emailHash, password_hash, encPhone, phoneHash]);
      const user = result.rows[0];
      user.name = CryptoService.decrypt(user.name);
      user.email = CryptoService.decrypt(user.email);
      user.phone = user.phone ? CryptoService.decrypt(user.phone) : null;

      if (organization_id) {
        await client.query(`
          INSERT INTO organization_users (user_id, organization_id, role)
          VALUES ($1, $2, $3)
        `, [user.id, organization_id, role]);
      }

      await client.query('COMMIT');
      return user;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}