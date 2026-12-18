import { Request, Response } from 'express';
import { pool } from '../../../config/database';
import { CreateSongService } from '../services/CreateSongService';
import { ListSongsService } from '../services/ListSongsService';
import { DeleteSongService } from '../services/DeleteSongService';
import { ShowSongService } from '../services/ShowSongService';
import { UpdateSongService } from '../services/UpdateSongService';
import { NotificationService } from '../../notifications/services/NotificationService';

export class SongsController {
  async create(request: Request, response: Response): Promise<Response> {
    const { title, artist, tone, bpm, chord_pro, time_signature } = request.body;
    const file_url = request.file?.path;

    if (!file_url && !chord_pro) {
      return response.status(400).json({ error: 'Você deve anexar um arquivo ou digitar a cifra.' });
    }

    const currentUser = request.user!;
    const createSongService = new CreateSongService();
    const song = await createSongService.execute({
      title,
      artist,
      tone,
      bpm: bpm ? Number(bpm) : 0,
      file_url,
      youtube_url: request.body.youtube_url,
      spotify_url: request.body.spotify_url,
      chord_pro,
      time_signature,
      organization_id: currentUser?.organization_id
    });

    return response.status(201).json(song);
  }

  async index(request: Request, response: Response): Promise<Response> {
    const currentUser = request.user!;
    const listSongsService = new ListSongsService();
    const songs = await listSongsService.execute(currentUser?.organization_id);

    return response.json(songs);
  }

  async show(request: Request, response: Response): Promise<Response> {
    const { id } = request.params;
    const { targetKey } = request.query;

    const currentUser = request.user!;
    const showSongService = new ShowSongService();
    const song = await showSongService.execute(id as string, currentUser?.organization_id, targetKey as string);
    return response.json(song);
  }

  async update(request: Request, response: Response): Promise<Response> {
    const { id } = request.params;
    const { title, artist, tone, bpm, chord_pro, time_signature } = request.body;

    const currentUser = request.user!;
    const updateSongService = new UpdateSongService();
    const song = await updateSongService.execute({
      id,
      title,
      artist,
      tone,
      bpm: bpm !== undefined ? Number(bpm) : undefined,
      youtube_url: request.body.youtube_url,
      spotify_url: request.body.spotify_url,
      chord_pro,
      time_signature,
      organization_id: currentUser?.organization_id
    });

    if (currentUser?.organization_id) {
      const notificationService = new NotificationService();
      notificationService.sendToOrganization(currentUser.organization_id, {
        title: 'Música Atualizada',
        body: `O repertório "${song.title}" sofreu uma alteração (tom, cifra ou andamento).`,
        url: `/dashboard/songs/${song.id}`
      }).catch(err => console.error('Erro ao notificar:', err));
    }

    return response.json(song);
  }

  async delete(request: Request, response: Response): Promise<Response> {
    const { id } = request.params;

    const currentUser = request.user!;
    const deleteSongService = new DeleteSongService();
    await deleteSongService.execute(id, currentUser?.organization_id);

    return response.status(204).send();
  }

  async generatePdf(request: Request, response: Response): Promise<void> {
    const { id } = request.params;
    const { visualTone, capo, tab, token, style, columns, frontendUrl } = request.query;

    try {
      const currentUser = request.user!;
      const showSongService = new ShowSongService();
      let songData: any = null;

      try {
        songData = await showSongService.execute(id, currentUser?.organization_id);
      } catch (err) {
        if (currentUser?.is_super_admin) {
          const query = 'SELECT id, title, artist, tone, bpm, file_url, youtube_url, spotify_url, chord_pro, time_signature, audio_files, sheet_music_files, sections, arrangement_json, created_at FROM songs WHERE id = $1;';
          const res = await pool.query(query, [id]);
          songData = res.rows[0] || null;
        } else {
          throw err;
        }
      }

      // Import here to avoid loading puppeteer if the endpoint is not used
      const { PuppeteerGenerator } = require('../../../shared/utils/PuppeteerGenerator');
      
      // Allowlist estrita de origens permitidas para evitar SSRF e exfiltração de JWT
      const allowedBaseUrls = new Set(
        [
          process.env.FRONTEND_URL,
          'https://tomeordem.vercel.app',
          'http://localhost:5173',
          'http://localhost:4173',
        ]
          .filter(Boolean)
          .map((u) => String(u).replace(/\/+$/, ''))
      );

      let candidateOrigin = '';
      if (frontendUrl) {
        try {
          candidateOrigin = new URL(String(frontendUrl)).origin;
        } catch {
          candidateOrigin = '';
        }
      } else if (request.headers.origin) {
        candidateOrigin = String(request.headers.origin).replace(/\/+$/, '');
      }

      const baseUrl = allowedBaseUrls.has(candidateOrigin)
        ? candidateOrigin
        : (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');

      const printUrl = new URL(`${baseUrl}/print-song/${id}`);
      
      if (visualTone) printUrl.searchParams.set('visualTone', String(visualTone));
      if (capo) printUrl.searchParams.set('capo', String(capo));
      if (tab) printUrl.searchParams.set('tab', String(tab));
      const authToken = (token as string) || request.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (authToken) printUrl.searchParams.set('token', authToken);
      if (style) printUrl.searchParams.set('style', String(style));
      if (columns) printUrl.searchParams.set('columns', String(columns));
      
      const pdfBuffer = await PuppeteerGenerator.generatePdf(
        printUrl.toString(),
        String(style || 'modern'),
        String(columns || '2'),
        songData
      );
      
      response.setHeader('Content-Type', 'application/pdf');
      response.setHeader('Content-Disposition', `attachment; filename="cifra-${id}.pdf"`);
      response.send(pdfBuffer);
    } catch (err: any) {
      console.error('Error generating PDF via Puppeteer:', err);
      response.status(500).json({ error: err?.message || 'Internal server error while generating PDF' });
    }
  }

  async getMinisterTones(request: Request, response: Response): Promise<Response> {
    const { id } = request.params;
    const currentUser = request.user!;
    const { SongsRepository } = await import('../repositories/SongsRepository');
    const repo = new SongsRepository();
    const song = await repo.findById(id, currentUser.organization_id);
    if (!song) {
      return response.status(404).json({ error: 'Música não encontrada.' });
    }
    const tones = await repo.getMinisterTones(id);
    return response.json(tones);
  }

  async saveMinisterTone(request: Request, response: Response): Promise<Response> {
    const { id } = request.params;
    const { user_id, preferred_tone } = request.body;
    const currentUser = request.user!;

    if (!preferred_tone || typeof preferred_tone !== 'string') {
      return response.status(400).json({ error: 'Tom preferido é obrigatório.' });
    }

    const targetUserId = user_id && currentUser.role === 'admin' ? String(user_id) : currentUser.id;
    const { SongsRepository } = await import('../repositories/SongsRepository');
    const repo = new SongsRepository();
    const song = await repo.findById(id, currentUser.organization_id);
    if (!song) {
      return response.status(404).json({ error: 'Música não encontrada.' });
    }

    const saved = await repo.upsertMinisterTone(id, targetUserId, preferred_tone.trim());
    return response.status(200).json(saved);
  }
}