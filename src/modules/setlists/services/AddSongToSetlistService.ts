import { SetlistsRepository } from '../repositories/SetlistsRepository';
import { automationDispatcher } from '../../integrations/services/AutomationDispatcher';

interface Request {
  eventId: string;
  songId: string;
  position: number;
  tone?: string;
  capo?: number;
}

export class AddSongToSetlistService {
  private repository: SetlistsRepository;

  constructor() {
    this.repository = new SetlistsRepository();
  }

  async execute({ eventId, songId, position, tone, capo }: Request) {
    // Se no futuro você quiser colocar uma regra do tipo:
    // "Não permitir que a mesma música seja adicionada duas vezes no mesmo evento"
    // É exatamente neste arquivo que essa lógica vai entrar!
    
    const eventSong = await this.repository.addSong(eventId, songId, position, tone, capo);

    automationDispatcher
      .dispatch({
        event: 'setlist.updated',
        data: {
          event_id: eventId,
          song_id: songId,
          action: 'song_added',
          position,
          tone: tone ?? null,
          capo: capo ?? 0,
        },
      })
      .catch((err) => console.error('[AddSongToSetlistService] Erro ao despachar automação:', err));

    return eventSong;
  }
}