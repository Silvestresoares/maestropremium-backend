import { AddSongToSetlistService } from './AddSongToSetlistService';

const mockAddSong = jest.fn();
const mockDispatch = jest.fn();

jest.mock('../repositories/SetlistsRepository', () => ({
  SetlistsRepository: jest.fn().mockImplementation(() => ({
    addSong: mockAddSong,
  })),
}));

jest.mock('../../integrations/services/AutomationDispatcher', () => ({
  automationDispatcher: {
    dispatch: (...args: unknown[]) => mockDispatch(...args),
  },
}));

describe('AddSongToSetlistService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('deve adicionar música ao setlist e disparar evento setlist.updated', async () => {
    const added = { id: 'es-1', event_id: 'evt-1', song_id: 'sng-1', position: 1, tone: 'G', capo: 0 };
    mockAddSong.mockResolvedValue(added);
    mockDispatch.mockResolvedValue({ dispatched: true });

    const service = new AddSongToSetlistService();
    const result = await service.execute({
      eventId: 'evt-1',
      songId: 'sng-1',
      position: 1,
      tone: 'G',
      capo: 0,
    });

    expect(result).toEqual(added);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'setlist.updated',
        data: expect.objectContaining({
          event_id: 'evt-1',
          song_id: 'sng-1',
          action: 'song_added',
          tone: 'G',
          capo: 0,
        }),
      })
    );
  });
});
