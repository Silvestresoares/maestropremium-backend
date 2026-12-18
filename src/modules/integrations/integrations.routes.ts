import { Router } from 'express';
import { IntegrationsWebhookController } from './controllers/IntegrationsWebhookController';
import { isAuthenticated } from '../../shared/infra/http/middlewares/isAuthenticated';
import { isAdmin } from '../../shared/infra/http/middlewares/isAdmin';

const integrationsRoutes = Router();
const controller = new IntegrationsWebhookController();

// Webhook de entrada chamado pelo n8n / Evolution API (autenticado via x-maestro-secret)
integrationsRoutes.post('/webhooks/n8n', (req, res) => controller.handleN8nWebhook(req, res));

// Consulta de escalas próximas para lembretes automáticos via Cron no n8n
integrationsRoutes.get('/upcoming-schedules', (req, res) => controller.getUpcomingSchedules(req, res));

// Consulta de confirmados com repertório e detalhes do ensaio/culto
integrationsRoutes.get('/confirmed-repertoire-reminders', (req, res) =>
  controller.getConfirmedRepertoireReminders(req, res)
);

// Geração de PDF Cifra Pro e envio direto via Evolution API
integrationsRoutes.post('/send-song-pdf', (req, res) => controller.sendSongPdf(req, res));

// Consulta de assinaturas próximas do vencimento para lembretes via Cron no n8n
integrationsRoutes.get('/expiring-subscriptions', (req, res) => controller.getExpiringSubscriptions(req, res));

// Status da instância Evolution API e configurações para administradores
integrationsRoutes.get('/evolution/status', isAuthenticated, isAdmin, (req, res) =>
  controller.getEvolutionStatus(req, res)
);
integrationsRoutes.post('/evolution/connect', isAuthenticated, isAdmin, (req, res) =>
  controller.connectEvolution(req, res)
);
integrationsRoutes.post('/evolution/disconnect', isAuthenticated, isAdmin, (req, res) =>
  controller.disconnectEvolution(req, res)
);
integrationsRoutes.get('/settings', isAuthenticated, isAdmin, (req, res) =>
  controller.getSettings(req, res)
);
integrationsRoutes.put('/settings', isAuthenticated, isAdmin, (req, res) =>
  controller.updateSettings(req, res)
);
integrationsRoutes.post('/test', isAuthenticated, isAdmin, (req, res) =>
  controller.testAutomation(req, res)
);

export { integrationsRoutes };
