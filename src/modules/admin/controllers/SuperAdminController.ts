import { Request, Response } from 'express';
import { pool } from '../../../config/database';

export class SuperAdminController {
  
  async getDashboardStats(req: Request, res: Response) {
    const client = await pool.connect();
    try {
      // MRR Calculation (Sum of values of ACTIVE subscriptions)
      // Since we don't have a plan value column in organizations, we'll assume a fixed average or count them.
      // Wait, let's just show total active subscriptions for now.
      const statsQuery = `
        SELECT 
          COUNT(*) as total_organizations,
          SUM(CASE WHEN subscription_status = 'ACTIVE' THEN 1 ELSE 0 END) as active_subscriptions,
          SUM(CASE WHEN subscription_status = 'TRIAL' THEN 1 ELSE 0 END) as trial_subscriptions,
          SUM(CASE WHEN subscription_status = 'INACTIVE' THEN 1 ELSE 0 END) as inactive_subscriptions
        FROM organizations;
      `;
      const statsResult = await client.query(statsQuery);
      
      const totalOrganizations = parseInt(statsResult.rows[0].total_organizations) || 0;
      const activeSubscriptions = parseInt(statsResult.rows[0].active_subscriptions) || 0;
      const trialSubscriptions = parseInt(statsResult.rows[0].trial_subscriptions) || 0;
      const inactiveSubscriptions = parseInt(statsResult.rows[0].inactive_subscriptions) || 0;

      // MRR is estimated (e.g. 19.90 * active) for simplicity, or we can fetch exact from Asaas.
      // We will provide a simple estimate based on the lowest plan (19.90) for illustration, 
      // since exact billing info is in Asaas.
      const estimatedMRR = activeSubscriptions * 19.90;

      return res.json({
        totalOrganizations,
        activeSubscriptions,
        trialSubscriptions,
        inactiveSubscriptions,
        estimatedMRR
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Internal server error' });
    } finally {
      client.release();
    }
  }

  async getOrganizations(req: Request, res: Response) {
    const client = await pool.connect();
    try {
      const query = `
        SELECT 
          o.id,
          o.name as organization_name,
          o.subscription_status,
          o.subscription_expires_at,
          o.created_at,
          u.name as owner_name,
          u.email as owner_email,
          u.phone as owner_phone,
          (SELECT COUNT(*)::int FROM songs s WHERE s.organization_id = o.id) as songs_count,
          (SELECT COUNT(*)::int FROM events e WHERE e.organization_id = o.id) as events_count,
          (SELECT COUNT(*)::int FROM organization_users ou2 WHERE ou2.organization_id = o.id) as members_count
        FROM organizations o
        LEFT JOIN organization_users ou ON ou.organization_id = o.id AND ou.role = 'admin'
        LEFT JOIN users u ON u.id = ou.user_id
        ORDER BY o.created_at DESC;
      `;
      const result = await client.query(query);
      const { CryptoService } = await import('../../../shared/utils/CryptoService');
      const decryptedRows = result.rows.map(row => ({
        ...row,
        owner_name: CryptoService.decrypt(row.owner_name),
        owner_email: CryptoService.decrypt(row.owner_email),
        owner_phone: CryptoService.decrypt(row.owner_phone)
      }));
      return res.json(decryptedRows);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Internal server error' });
    } finally {
      client.release();
    }
  }

  async toggleSubscriptionStatus(req: Request, res: Response) {
    const { id } = req.params;
    const { status } = req.body; // 'ACTIVE' or 'INACTIVE'

    if (status !== 'ACTIVE' && status !== 'INACTIVE') {
      return res.status(400).json({ error: 'Status inválido.' });
    }

    const client = await pool.connect();
    try {
      const query = `
        UPDATE organizations 
        SET subscription_status = $1 
        WHERE id = $2 
        RETURNING id, name, subscription_status;
      `;
      const result = await client.query(query, [status, id]);
      
      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Organização não encontrada.' });
      }

      return res.json(result.rows[0]);
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'Internal server error' });
    } finally {
      client.release();
    }
  }

  async getCatalogSongs(req: Request, res: Response) {
    const currentUser = req.user!;
    const { rows } = await pool.query(
      `SELECT id, title, artist, tone, bpm, time_signature,
              jsonb_array_length(COALESCE(audio_files, '[]'::jsonb))::int AS audio_count,
              created_at
       FROM songs
       WHERE organization_id = $1
       ORDER BY title ASC;`,
      [currentUser.organization_id]
    );
    return res.json(rows);
  }

  async sendSongOffer(req: Request, res: Response) {
    const { sourceSongId, target, organizationIds } = req.body;
    const currentUser = req.user!;

    if (!sourceSongId) {
      return res.status(400).json({ error: 'Selecione uma música para enviar.' });
    }

    const songRes = await pool.query(
      `SELECT id, title, artist, tone, bpm, time_signature, chord_pro, sections, audio_files
       FROM songs
       WHERE id = $1 AND organization_id = $2
       LIMIT 1;`,
      [sourceSongId, currentUser.organization_id]
    );
    if (songRes.rows.length === 0) {
      return res.status(404).json({ error: 'Música não encontrada na sua organização.' });
    }
    const song = songRes.rows[0];

    let targetOrgIds: string[] = [];
    if (target === 'all') {
      const orgsRes = await pool.query(
        `SELECT id FROM organizations WHERE id <> $1;`,
        [currentUser.organization_id]
      );
      targetOrgIds = orgsRes.rows.map((r) => String(r.id));
    } else if (Array.isArray(organizationIds) && organizationIds.length > 0) {
      targetOrgIds = organizationIds.map((id) => String(id)).filter((id) => id !== currentUser.organization_id);
    }

    if (targetOrgIds.length === 0) {
      return res.status(400).json({ error: 'Nenhuma organização de destino selecionada.' });
    }

    const client = await pool.connect();
    let sentCount = 0;
    try {
      await client.query('BEGIN');
      for (const orgId of targetOrgIds) {
        const dupCheck = await client.query(
          `SELECT id FROM song_offers WHERE organization_id = $1 AND source_song_id = $2 AND status = 'PENDING' LIMIT 1;`,
          [orgId, song.id]
        );
        if (dupCheck.rows.length > 0) continue;

        await client.query(
          `INSERT INTO song_offers (organization_id, source_song_id, title, artist, tone, bpm, time_signature, chord_pro, sections, audio_files, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10::jsonb, 'PENDING');`,
          [
            orgId,
            song.id,
            song.title,
            song.artist || '',
            song.tone || 'C',
            song.bpm || 70,
            song.time_signature || '4/4',
            song.chord_pro || null,
            JSON.stringify(song.sections || []),
            JSON.stringify(song.audio_files || []),
          ]
        );
        sentCount += 1;
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Erro ao enviar ofertas de música:', err);
      return res.status(500).json({ error: 'Erro ao enviar sugestão de música.' });
    } finally {
      client.release();
    }

    const { NotificationService } = await import('../../notifications/services/NotificationService');
    const notificationService = new NotificationService();
    for (const orgId of targetOrgIds) {
      notificationService
        .sendToOrganization(orgId, {
          title: 'Nova música disponível no Tom&Ordem',
          body: `"${song.title}" foi disponibilizada. Acesse Repertório para aceitar ou recusar.`,
          url: '/dashboard/songs',
        })
        .catch(() => {});
    }

    return res.status(201).json({ sent: sentCount, targetOrganizations: targetOrgIds.length });
  }

  async listSongRequests(req: Request, res: Response) {
    const { CryptoService } = await import('../../../shared/utils/CryptoService');
    const { rows } = await pool.query(
      `SELECT sr.id, sr.organization_id, o.name AS organization_name,
              sr.title, sr.artist, sr.reference_link, sr.notes, sr.status, sr.created_at,
              u.name AS requester_name
       FROM song_requests sr
       JOIN organizations o ON o.id = sr.organization_id
       JOIN users u ON u.id = sr.user_id
       ORDER BY CASE WHEN sr.status = 'PENDING' THEN 0 ELSE 1 END, sr.created_at DESC
       LIMIT 100;`
    );
    return res.json(
      rows.map((r) => ({
        ...r,
        requester_name: CryptoService.decrypt(r.requester_name),
      }))
    );
  }

  async updateSongRequestStatus(req: Request, res: Response) {
    const { requestId } = req.params;
    const { status } = req.body;
    if (status !== 'FULFILLED' && status !== 'REJECTED' && status !== 'PENDING') {
      return res.status(400).json({ error: 'Status inválido.' });
    }
    const { rows } = await pool.query(
      `UPDATE song_requests
       SET status = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *;`,
      [status, requestId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Pedido não encontrado.' });
    }
    return res.json(rows[0]);
  }
}
