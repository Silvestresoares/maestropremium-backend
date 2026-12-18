import express, { Request, Response } from 'express';
import 'express-async-errors';
import dotenv from 'dotenv';
import cors from 'cors';
import { errorHandler } from './middlewares/errorHandler';
import { usersRoutes } from '../../../modules/users/users.routes';
import { songsRoutes } from '../../../modules/songs/songs.routes';
import { schedulesRoutes } from '../../../modules/schedules/schedules.routes';
import { eventsRoutes } from '../../../modules/events/events.routes';
import { calendarRoutes } from '../../../modules/events/calendar.routes';
import { setlistsRoutes } from '../../../modules/setlists/setlists.routes';
import { sessionsRouter } from '../../../modules/users/sessions.routes';
import { skillsRoutes } from '../../../modules/skills/skills.routes';
import { pushRoutes } from '../../../modules/notifications/push.routes';
import { teamsRoutes } from '../../../modules/teams/teams.routes';
import { billingRoutes } from '../../../modules/billing/billing.routes';
import { adminRoutes } from '../../../modules/admin/admin.routes';
import { integrationsRoutes } from '../../../modules/integrations/integrations.routes';
import { isAuthenticated } from './middlewares/isAuthenticated';
import { requireActiveSubscription } from './middlewares/requireActiveSubscription';


dotenv.config();

import path from 'path';

const app = express();

// Confia no proxy reverso (Nginx) para identificar o IP real do cliente via X-Forwarded-For
app.set('trust proxy', 1);

const allowedOrigins = new Set(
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

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(new Error('Origem não permitida pelo CORS'));
    },
    credentials: true,
  })
);

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use('/files', express.static(path.resolve(__dirname, '..', '..', '..', '..', 'uploads')));

import { auditLogger } from './middlewares/auditLogger';

// Middleware global de auditoria LGPD
app.use(auditLogger);

// Registro de rotas dos módulos (públicas ou que apenas exigem auth)
app.use('/users', usersRoutes);
app.use('/sessions', sessionsRouter);
app.use('/push', pushRoutes);
app.use('/billing', billingRoutes);
app.use('/super-admin', adminRoutes);
app.use('/integrations', integrationsRoutes);

// Rota pública para sincronização de calendário (não exige auth)
app.use('/calendar', calendarRoutes);

// Rotas B2B (exigem assinatura ativa)
app.use('/songs', isAuthenticated, requireActiveSubscription, songsRoutes);
app.use('/schedules', isAuthenticated, requireActiveSubscription, schedulesRoutes);
app.use('/events', isAuthenticated, requireActiveSubscription, eventsRoutes);
app.use('/setlists', isAuthenticated, requireActiveSubscription, setlistsRoutes);
app.use('/teams', isAuthenticated, requireActiveSubscription, teamsRoutes);
app.use('/skills', isAuthenticated, requireActiveSubscription, skillsRoutes);

app.get('/health', (request: Request, response: Response) => {
  return response.json({
    status: 'ok',
    timestamp: new Date(),
    service: 'maestro-backend'
  });
});

app.get('/perfil', isAuthenticated, (request: Request, response: Response) => {
  // Como o middleware isAuthenticated passou, nós já sabemos que o request.user existe.
  // Para evitar criar uma interface só para isso aqui, podemos usar "as any" 
  // só nesta linha de teste para matar a reclamação do TypeScript:
  const userId = request.user?.id;

  return response.json({
    message: "Acesso liberado!",
    userId: userId
  });
});

app.use(errorHandler);

export { app };