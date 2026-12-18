import 'dotenv/config';
import http from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { app } from './src/shared/infra/http/app';
import { pool } from './src/config/database';
const PORT = process.env.PORT || 3333;

const allowedSocketOrigins = new Set(
  [
    process.env.FRONTEND_URL,
    'https://tomeordem.vercel.app',
    'http://localhost:5173',
    'http://localhost:4173',
    ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',').map((o) => o.trim()) : []),
  ]
    .filter(Boolean)
    .map((o) => String(o).replace(/\/+$/, ''))
);

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedSocketOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(new Error('Origem não permitida pelo CORS do Socket.io'));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  }
});

io.use((socket, next) => {
  const rawToken =
    socket.handshake.auth?.token ||
    socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

  if (!rawToken || !process.env.JWT_SECRET) {
    return next(new Error('Não autorizado no Socket.io'));
  }

  try {
    const decoded = jwt.verify(String(rawToken), process.env.JWT_SECRET) as {
      sub?: string;
      id?: string;
      role?: string;
      organization_id?: string;
      is_super_admin?: boolean;
    };
    socket.data.user = {
      id: decoded.sub || decoded.id,
      role: decoded.role,
      organization_id: decoded.organization_id,
      is_super_admin: decoded.is_super_admin,
    };
    return next();
  } catch {
    return next(new Error('Token Socket.io inválido'));
  }
});

io.on('connection', (socket) => {
  console.log(`🔌 [Socket]: Usuário conectado: ${socket.id}`);

  // Entrar na sala do evento (validando pertencimento ao tenant)
  socket.on('join_event', async (eventId) => {
    try {
      const user = socket.data.user;
      if (!user?.is_super_admin) {
        const { rows } = await pool.query(
          'SELECT 1 FROM events WHERE id = $1 AND organization_id = $2 LIMIT 1',
          [eventId, user?.organization_id]
        );
        if (rows.length === 0) {
          socket.emit('sync_error', 'Evento não encontrado ou sem permissão.');
          return;
        }
      }
      socket.join(`event_${eventId}`);
      console.log(`👥 [Socket]: Usuário ${socket.id} entrou no evento ${eventId}`);
      socket.to(`event_${eventId}`).emit('follower_joined');
    } catch (err) {
      console.error('Erro ao validar join_event:', err);
    }
  });

  // Solicitar liderança
  socket.on('request_leadership', ({ eventId, userName }) => {
    // Envia solicitação de liderança para a sala (somente admins devem ver e responder no frontend)
    socket.to(`event_${eventId}`).emit('leadership_requested', {
      requesterId: socket.id,
      userName
    });
  });

  // Cancelar solicitação de liderança
  socket.on('cancel_leadership_request', ({ eventId }) => {
    socket.to(`event_${eventId}`).emit('leadership_request_cancelled', socket.id);
  });

  // Aprovar liderança
  socket.on('approve_leadership', ({ eventId, requesterId }) => {
    // Notifica o requester que ele foi aprovado
    io.to(requesterId).emit('leadership_approved');
    // Notifica a sala inteira quem é o novo líder
    io.to(`event_${eventId}`).emit('new_leader', requesterId);
  });

  // Encerrar liderança
  socket.on('end_leadership', ({ eventId }) => {
    // Notifica a sala inteira que a liderança foi encerrada
    socket.to(`event_${eventId}`).emit('leadership_ended');
  });

  // Eventos de sincronização
  socket.on('sync_change_song', ({ eventId, index }) => {
    socket.to(`event_${eventId}`).emit('sync_song_changed', index);
  });

  socket.on('sync_change_tone', ({ eventId, visualTone, capo }) => {
    socket.to(`event_${eventId}`).emit('sync_tone_changed', { visualTone, capo });
  });

  socket.on('sync_scroll', ({ eventId, scrollRatio }) => {
    socket.to(`event_${eventId}`).emit('sync_scrolled', scrollRatio);
  });

  socket.on('sync_draw_paths', ({ eventId, paths, index }) => {
    socket.to(`event_${eventId}`).emit('sync_draw_paths', { paths, index });
  });

  socket.on('sync_clear_draw', ({ eventId, index }) => {
    socket.to(`event_${eventId}`).emit('sync_clear_draw', index);
  });

  socket.on('disconnect', () => {
    console.log(`🔌 [Socket]: Usuário desconectado: ${socket.id}`);
  });
});

async function startServer() {
  try {
    // Tenta executar uma query simples de teste no banco
    const client = await pool.connect();
    console.log('💾 [Database]: Conexão com o banco de dados validada com sucesso!');
    client.release(); // Libera o cliente de volta para o pool

    // Inicia o servidor HTTP integrado com Socket.io
    server.listen(PORT, () => {
      console.log(`🚀 [Tom & Ordem]: Server running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('❌ [Critical]: Falha ao iniciar o servidor. Não foi possível conectar ao banco de dados.');
    console.error(error);
    process.exit(1); // Encerra a aplicação com código de erro
  }
}

startServer();